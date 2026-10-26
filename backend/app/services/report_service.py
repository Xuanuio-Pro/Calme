"""
Report Service - Main orchestrator for report operations.
Coordinates Identity Firewall, AI, Routing services.
"""
from datetime import datetime

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import raiseload, joinedload
from app.core.config import get_settings
from app.core.authorization import role_code
from app.models.support_organization import SupportOrganization
from app.models.reports import ReportAttachment, ReportDestination
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.reports import Report
from app.models.user import User
from app.repositories.report_repository import (
    IncidentTypeRepository,
    ReportAttachmentRepository,
    ReportDestinationRepository,
    ReportRepository,
    ReportStatusHistoryRepository,
)
from app.schemas.reports import DestinationInput, ReportCreate
from app.services.identity_firewall_service import IdentityFirewallService
from app.services.report_ai_service import ReportAIService
from app.services.report_routing_service import ReportRoutingService

# Valid status transitions
STATUS_TRANSITIONS = {
    "NEW": ["IN_PROGRESS", "CLOSED"],
    "IN_PROGRESS": ["RESOLVED", "NEW", "CLOSED"],
    "RESOLVED": ["CLOSED", "IN_PROGRESS"],
    "CLOSED": [],  # Terminal state
}


class ReportServiceError(Exception):
    """Base exception for ReportService."""
    pass


class InvalidStatusTransitionError(ReportServiceError):
    """Invalid status transition."""
    pass


class ReportNotFoundError(ReportServiceError):
    """Report not found."""
    pass


class UnauthorizedError(ReportServiceError):
    """User not authorized."""
    pass


class ReportService:
    """
    Main service for report operations.

    Orchestrates:
    - Report creation with attachments and destinations
    - Identity Firewall for file anonymization
    - AI analysis for severity and guidance
    - Routing to destinations
    - Status updates
    """

    def __init__(self, session: AsyncSession):
        self.session = session
        self.report_repo = ReportRepository(session)
        self.incident_type_repo = IncidentTypeRepository(session)
        self.dest_repo = ReportDestinationRepository(session)
        self.attach_repo = ReportAttachmentRepository(session)
        self.history_repo = ReportStatusHistoryRepository(session)
        self.firewall = IdentityFirewallService(session)
        self.ai_service = ReportAIService(session)
        self.routing_service = ReportRoutingService(session)

    async def create_report(
        self,
        data: ReportCreate,
        student: User,
        files: list[UploadFile] | None = None,
        background_tasks = None,
    ) -> tuple[Report, str | None]:
        """
        Create a new report with attachments and destinations.

        Full process:
        1. Validate incident type
        2. Process files through Identity Firewall
        3. Create report record
        4. Create attachments
        5. Create destinations
        6. Run AI analysis (SYNC - to return guidance immediately)
        7. Route to destinations (BACKGROUND - to avoid blocking response)

        Args:
            data: Report creation data
            student: Current student user
            files: Optional list of uploaded files
            background_tasks: Optional background tasks for email routing

        Returns:
            Tuple of (Report, AI guidance)
        """
        # Validate incident type
        incident_type = await self.incident_type_repo.get_by_id(data.incident_type_id)
        if not incident_type:
            raise ReportServiceError("Loai su co khong hop le")

        if not data.destinations:
            from app.models.role import Role
            admins = (await self.session.scalars(select(User.id).join(Role).where(
                User.school_id == student.school_id, User.school_id.is_not(None),
                User.status == "ACTIVE", User.deleted_at.is_(None), Role.code == "SCHOOL_ADMIN"))).all()
            data.destinations = [DestinationInput(destination_type="INTERNAL_USER", destination_user_id=uid) for uid in admins]
            data.destinations += [DestinationInput(destination_type="EMAIL", destination_email=email.strip())
                for email in get_settings().REPORT_RECIPIENT_EMAILS.split(",") if email.strip()]
        await self._validate_destinations(data.destinations, student)
        try:
            file_results = await self.firewall.process_attachments(files or [])
            report = Report(
                school_id=student.school_id, reporter_user_id=student.id,
                is_anonymous=data.is_anonymous, incident_type_id=data.incident_type_id,
                title=data.title, content=data.content, location_text=data.location_text,
                location_lat=data.location_lat, location_lng=data.location_lng,
                status="NEW", severity_level="LOW", submitted_at=datetime.utcnow(),
            )
            self.session.add(report)
            await self.session.flush()
            for file_record, attachment_type in file_results:
                self.session.add(ReportAttachment(report_id=report.id, file_id=file_record.id,
                    attachment_type=attachment_type))
            for dest in data.destinations:
                self.session.add(ReportDestination(report_id=report.id,
                    **dest.model_dump(), delivery_channel="EMAIL" if dest.destination_type == "EMAIL" else "IN_APP",
                    status="PENDING"))
            await self.session.commit()
        except BaseException:
            await self.session.rollback()
            self.firewall.cleanup()
            raise

        # Reload report with relations
        report = await self.report_repo.get_by_id_with_relations(report.id)

        # Run AI analysis SYNC (to return guidance immediately)
        ai_result = await self.ai_service.analyze_and_save(report)

        # Reload to get updated severity
        report = await self.report_repo.get_by_id_with_relations(report.id)

        # Use this request's session only while it is alive. Delivery is recorded per destination.
        await self.routing_service.route_report(report, ai_result)

        return report, ai_result.guidance

    async def _validate_destinations(self, destinations, student):
        allowed_emails = {v.strip().lower() for v in get_settings().REPORT_RECIPIENT_EMAILS.split(",") if v.strip()}
        for dest in destinations:
            if dest.destination_type == "INTERNAL_USER":
                target = await self.session.scalar(select(User).options(raiseload("*"), joinedload(User.role))
                    .where(User.id == dest.destination_user_id, User.status == "ACTIVE", User.deleted_at.is_(None)))
                if not target or role_code(target) not in {"TEACHER", "COUNSELOR", "SCHOOL_ADMIN"} or student.school_id is None or target.school_id != student.school_id:
                    raise UnauthorizedError("Nguoi nhan phai la can bo dang hoat dong trong truong")
            elif dest.destination_type == "SUPPORT_ORG":
                org = await self.session.get(SupportOrganization, dest.destination_support_org_id)
                if not org or not org.is_active:
                    raise ReportServiceError("To chuc tiep nhan khong hop le")
            elif dest.destination_type == "EMAIL":
                if dest.destination_email.lower() not in allowed_emails:
                    raise UnauthorizedError("Email tiep nhan chua duoc quan tri cau hinh")

    async def get_student_report(self, report_id: int, student: User) -> Report:
        """
        Get a report for student view.

        Validates that the student owns this report.
        """
        report = await self.report_repo.get_by_id_with_relations(report_id)

        if not report:
            raise ReportNotFoundError("Bao cao khong ton tai")

        # Check ownership
        if report.reporter_user_id != student.id:
            raise UnauthorizedError("Ban khong co quyen xem bao cao nay")

        return report

    async def list_student_reports(
        self,
        student: User,
        skip: int = 0,
        limit: int = 20,
    ) -> list[Report]:
        """List reports submitted by a student."""
        return await self.report_repo.list_for_student(student.id, skip, limit)

    async def get_receiver_report(self, report_id: int, receiver: User) -> Report:
        """
        Get a report for receiver view.

        Validates that the user is a destination for this report.
        """
        report = await self.report_repo.get_by_id_with_relations(report_id)

        if not report:
            raise ReportNotFoundError("Bao cao khong ton tai")

        # Check if user is a destination
        is_receiver = await self.report_repo.is_receiver(report_id, receiver.id)
        if not is_receiver or receiver.school_id is None or receiver.school_id != report.school_id:
            raise UnauthorizedError("Ban khong co quyen xem bao cao nay")

        return report

    async def list_receiver_reports(
        self,
        receiver: User,
        status: str | None = None,
        severity_level: str | None = None,
        incident_type_id: int | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> list[Report]:
        """List reports where user is a destination."""
        return await self.report_repo.list_for_receiver(
            receiver.id,
            school_id=receiver.school_id,
            status=status,
            severity_level=severity_level,
            incident_type_id=incident_type_id,
            from_date=from_date,
            to_date=to_date,
            skip=skip,
            limit=limit,
        )

    async def update_status(
        self,
        report_id: int,
        to_status: str,
        changed_by: User,
        note: str | None = None,
    ) -> Report:
        """
        Update report status.

        Validates status transition and records history.
        """
        report = await self.report_repo.get_by_id(report_id)

        if not report:
            raise ReportNotFoundError("Bao cao khong ton tai")

        # Check if user is a destination
        is_receiver = await self.report_repo.is_receiver(report_id, changed_by.id)
        if not is_receiver or changed_by.school_id is None or changed_by.school_id != report.school_id:
            raise UnauthorizedError("Ban khong co quyen cap nhat bao cao nay")

        # Validate status transition
        current_status = report.status
        allowed_transitions = STATUS_TRANSITIONS.get(current_status, [])

        if to_status not in allowed_transitions:
            raise InvalidStatusTransitionError(
                f"Khong the chuyen tu '{current_status}' sang '{to_status}'"
            )

        # Update status
        await self.report_repo.update_status(report_id, to_status)

        # Record history
        await self.history_repo.add_entry(
            report_id=report_id,
            from_status=current_status,
            to_status=to_status,
            changed_by_user_id=changed_by.id,
            note=note,
        )

        return await self.report_repo.get_by_id_with_relations(report_id)

    async def list_incident_types(self) -> list:
        """List all active incident types."""
        return await self.incident_type_repo.list_active()
