"""
Report Routing Service - Route reports to destinations.
Handles in-app notifications and email sending with AI analysis and attachments.
"""
import asyncio
import logging

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.labels import SEVERITY_LABELS
from app.models.notification import Notification
from app.models.reports import Report, ReportDestination
from app.models.role import Role
from app.models.user import User
from app.repositories.notification_repository import NotificationRepository
from app.repositories.report_repository import (
    ReportAttachmentRepository,
    ReportDestinationRepository,
)
from app.services.email_service import get_email_service
from app.services.report_ai_service import AIAnalysisResult

logger = logging.getLogger(__name__)


class ReportRoutingService:
    """
    Service to route reports to their destinations.
    Includes AI analysis and attachments in emails.
    """

    def __init__(self, session: AsyncSession):
        self.session = session
        self.dest_repo = ReportDestinationRepository(session)
        self.attach_repo = ReportAttachmentRepository(session)
        self.notif_repo = NotificationRepository(session)
        self.email_service = get_email_service()

    async def route_report(
        self,
        report: Report,
        ai_result: AIAnalysisResult | None = None,
    ) -> None:
        """Route a report to all its destinations."""
        if not report.destinations:
            await self._alert_system_admins(report)
        for dest in report.destinations:
            try:
                if dest.destination_type == "INTERNAL_USER":
                    await self._route_to_internal_user(report, dest, ai_result)
                elif dest.destination_type == "SUPPORT_ORG":
                    await self._route_to_support_org(report, dest)
                elif dest.destination_type == "EMAIL":
                    await self._route_to_email(report, dest, ai_result)
            except Exception:
                logger.exception("Delivery of report %s failed", report.id)
                await self.dest_repo.update_status(
                    dest.id,
                    status="FAILED",
                    error="Delivery failed; check server/provider configuration",
                )

    async def _route_to_internal_user(
        self,
        report: Report,
        dest: ReportDestination,
        ai_result: AIAnalysisResult | None = None,
    ) -> None:
        """Route to internal user via in-app notification."""
        if not dest.destination_user_id:
            raise ValueError("destination_user_id is required")

        level = SEVERITY_LABELS.get(report.severity_level, report.severity_level)
        content = f"Bạn có một báo cáo mới cần xử lý. Mức độ: {level}."
        if ai_result and ai_result.receiver_guidance:
            content += f"\n\n🤖 Hướng dẫn: {ai_result.receiver_guidance}"

        await self.notif_repo.create({
            "user_id": dest.destination_user_id,
            "report_id": report.id,
            "type": "REPORT_RECEIVED",
            "title": f"Báo cáo mới: {report.incident_type.name if report.incident_type else 'Báo cáo'}",
            "content": content,
            "is_read": False,
        })

        await self.dest_repo.update_status(dest.id, status="SENT")

    async def _route_to_support_org(
        self,
        report: Report,
        dest: ReportDestination,
    ) -> None:
        """Notify every active account of the organisation."""
        members = (await self.session.scalars(select(User.id).where(
            User.support_org_id == dest.destination_support_org_id,
            User.status == "ACTIVE", User.deleted_at.is_(None)))).all()
        if not members:
            # Nobody can open it yet; the report waits in the organisation's list.
            await self.dest_repo.update_status(dest.id, status="PENDING", error="Organisation has no active account")
            return
        level = SEVERITY_LABELS.get(report.severity_level, report.severity_level)
        self.session.add_all([Notification(
            user_id=uid, report_id=report.id, type="REPORT_RECEIVED", is_read=False,
            title=f"Báo cáo mới: {report.incident_type.name if report.incident_type else 'Báo cáo'}",
            content=f"Tổ chức của bạn có một báo cáo mới cần xử lý. Mức độ: {level}.") for uid in members])
        await self.dest_repo.update_status(dest.id, status="SENT")

    async def _alert_system_admins(self, report: Report) -> None:
        """A report without any recipient must still reach a person."""
        admins = (await self.session.scalars(select(User.id).join(Role).where(
            Role.code == "SYSTEM_ADMIN", User.status == "ACTIVE", User.deleted_at.is_(None)))).all()
        self.session.add_all([Notification(
            user_id=uid, report_id=report.id, type="REPORT_RECEIVED", is_read=False,
            title="Báo cáo chưa có người nhận",
            content="Một học sinh gửi báo cáo nhưng chưa có trường hoặc tổ chức nào tiếp nhận.") for uid in admins])
        await self.session.commit()

    async def _route_to_email(
        self,
        report: Report,
        dest: ReportDestination,
        ai_result: AIAnalysisResult | None = None,
    ) -> None:
        """Route to external email with attachments."""
        if not dest.destination_email:
            raise ValueError("destination_email is required")

        incident_type_name = report.incident_type.name if report.incident_type else "Báo cáo"
        content_preview = report.content[:500] if report.content else ""

        risk_type = ai_result.risk_type if ai_result else "OTHER"
        receiver_guidance = ai_result.receiver_guidance if ai_result else "Vui lòng xem xét."

        # Get attachments
        email_attachments = []
        attachments = await self.attach_repo.list_by_report(report.id)
        for i, att in enumerate(attachments):
            if att.file:
                file_path = att.file.anonymized_path or att.file.storage_path
                email_attachments.append({
                    "path": file_path,
                    "filename": att.file.original_filename or f"attachment_{i}",
                    "mime_type": att.file.mime_type or "application/octet-stream",
                    "cid": f"att_{att.file.id}",
                })

        try:
            result = await asyncio.to_thread(self.email_service.send_report_notification,
                to=dest.destination_email,
                report_id=report.id,
                incident_type=incident_type_name,
                severity=report.severity_level,
                risk_type=risk_type,
                content_preview=content_preview,
                receiver_guidance=receiver_guidance,
                attachments=email_attachments if email_attachments else None,
            )

            if result and result.get("id"):
                await self.dest_repo.update_status(dest.id, status="SENT")
            else:
                await self.dest_repo.update_status(
                    dest.id,
                    status="PENDING",
                    error="Email service disabled",
                )
        except Exception as e:
            await self.dest_repo.update_status(
                dest.id,
                status="FAILED",
                error="Delivery failed; check server/provider configuration",
            )
            raise
