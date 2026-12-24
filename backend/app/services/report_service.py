"""
Report Service - creating reports, who may read them, and how they are handled.

Every reader goes through report_scope(); every status change goes through change_status(),
which also tells the student.
"""
import logging
from datetime import datetime

from fastapi import UploadFile
from sqlalchemy import and_, false, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, raiseload, selectinload

from app.core.audit import audit
from app.core.authorization import role_code
from app.core.config import get_settings
from app.core.labels import SEVERITIES, SEVERITY_LABELS, STATUS_LABELS
from app.models.class_ import Class
from app.models.notification import Notification
from app.models.reports import (
    Report,
    ReportAIAnalysis,
    ReportAttachment,
    ReportDestination,
    ReportStatusHistory,
)
from app.models.role import Role
from app.models.school import School
from app.models.support_organization import SupportOrganization
from app.models.user import StudentProfile, TeacherProfile, User
from app.repositories.report_repository import IncidentTypeRepository, ReportRepository
from app.schemas.reports import DestinationInput, ReportCreate
from app.services.identity_firewall_service import IdentityFirewallService
from app.services.report_ai_service import ReportAIService
from app.services.report_routing_service import ReportRoutingService

logger = logging.getLogger(__name__)

STATUS_TRANSITIONS = {
    "NEW": ["IN_PROGRESS", "CLOSED"],
    "IN_PROGRESS": ["RESOLVED", "NEW", "CLOSED"],
    "RESOLVED": ["CLOSED", "IN_PROGRESS"],
    "CLOSED": [],  # Terminal state
}
STAFF_ROLES = ("TEACHER", "COUNSELOR", "SCHOOL_ADMIN")


class ReportServiceError(Exception):
    """Base exception for ReportService."""


class InvalidStatusTransitionError(ReportServiceError):
    """Invalid status transition."""


class ReportNotFoundError(ReportServiceError):
    """Report not found."""


class UnauthorizedError(ReportServiceError):
    """User not authorized."""


def _has_destination(*conditions):
    return select(ReportDestination.id).where(
        ReportDestination.report_id == Report.id, *conditions).exists()


def report_scope(user: User):
    """SQL condition: the reports this member of staff or organisation may read and handle.

    A report nobody can reach any more (no recipient existed, or the recipient's account is
    gone) falls to the school's admins and to system admins. A report the student sent only to
    an organisation is never shown to the school.
    """
    role = role_code(user)
    unclaimed = and_(
        ~_has_destination(ReportDestination.destination_user_id.is_not(None)),
        ~_has_destination(ReportDestination.destination_type == "SUPPORT_ORG"),
    )
    if role == "SYSTEM_ADMIN":
        scope = unclaimed
    elif role == "ORGANIZATION" and user.support_org_id is not None:
        active = select(SupportOrganization.id).where(
            SupportOrganization.id == user.support_org_id, SupportOrganization.is_active.is_(True)).exists()
        scope = and_(active, _has_destination(ReportDestination.destination_support_org_id == user.support_org_id))
    elif role in STAFF_ROLES and user.school_id is not None:
        scope = _has_destination(ReportDestination.destination_user_id == user.id)
        if role == "SCHOOL_ADMIN":
            scope = or_(scope, unclaimed)
        scope = and_(Report.school_id == user.school_id, scope)
    else:
        scope = false()
    return and_(Report.deleted_at.is_(None), scope)


class ReportService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.report_repo = ReportRepository(session)
        self.incident_type_repo = IncidentTypeRepository(session)
        self.firewall = IdentityFirewallService(session)
        self.ai_service = ReportAIService(session)
        self.routing_service = ReportRoutingService(session)

    # ------------------------------------------------------------------ creating

    async def _school_admin_ids(self, school_id: int | None) -> list[int]:
        if school_id is None:
            return []
        return list((await self.session.scalars(select(User.id).join(Role).where(
            User.school_id == school_id, User.status == "ACTIVE", User.deleted_at.is_(None),
            Role.code == "SCHOOL_ADMIN"))).all())

    async def _school_destinations(self, student: User) -> list[DestinationInput]:
        """The school's admins plus the mailbox configured on the server."""
        result = [DestinationInput(destination_type="INTERNAL_USER", destination_user_id=uid)
                  for uid in await self._school_admin_ids(student.school_id)]
        return result + [DestinationInput(destination_type="EMAIL", destination_email=email.strip())
                         for email in get_settings().REPORT_RECIPIENT_EMAILS.split(",") if email.strip()]

    async def list_recipients(self, student: User) -> dict:
        """People and organisations the student can choose, for the letter screen."""
        school = None
        staff = []
        if student.school_id is not None:
            school = await self.session.scalar(select(School).options(raiseload("*"))
                                               .where(School.id == student.school_id))
            rows = await self.session.execute(
                select(User.id, User.full_name, Role.code, TeacherProfile.position)
                .join(Role).outerjoin(TeacherProfile, TeacherProfile.user_id == User.id)
                .where(User.school_id == student.school_id, User.status == "ACTIVE",
                       User.deleted_at.is_(None), Role.code.in_(("TEACHER", "COUNSELOR")))
                .order_by(Role.code, User.full_name))
            staff = [{"id": r[0], "full_name": r[1], "role": r[2], "position": r[3]} for r in rows]
        orgs = (await self.session.scalars(select(SupportOrganization).options(raiseload("*"))
                .where(SupportOrganization.is_active.is_(True)).order_by(SupportOrganization.name))).all()
        return {
            "school": {"id": school.id, "name": school.name} if school else None,
            # Whether "the school" would reach anybody at all.
            "school_available": bool(await self._school_destinations(student)),
            "staff": staff,
            "organizations": [{"id": o.id, "name": o.name, "type": o.type, "description": o.description}
                              for o in orgs],
        }

    async def create_report(
        self,
        data: ReportCreate,
        student: User,
        files: list[UploadFile] | None = None,
    ) -> tuple[Report, str | None]:
        """Store a report with its files, assess it and deliver it. Returns (report, guidance)."""
        incident_type = await self.incident_type_repo.get_by_id(data.incident_type_id)
        if not incident_type or not incident_type.is_active:
            raise ReportServiceError("Loại sự việc không hợp lệ")

        destinations = list(data.destinations)
        if data.include_school or not destinations:
            destinations += await self._school_destinations(student)
        destinations = list({(d.destination_type, d.destination_user_id, d.destination_support_org_id,
                              d.destination_email): d for d in destinations}.values())
        await self._validate_destinations(destinations, student)
        try:
            file_results = await self.firewall.process_attachments(files or [])
            report = Report(
                school_id=student.school_id, reporter_user_id=student.id,
                is_anonymous=data.is_anonymous, incident_type_id=data.incident_type_id,
                title=data.title, content=data.content, location_text=data.location_text,
                location_lat=data.location_lat, location_lng=data.location_lng,
                status="NEW", severity_level="UNASSESSED", submitted_at=datetime.utcnow(),
            )
            self.session.add(report)
            await self.session.flush()
            for file_record, attachment_type in file_results:
                self.session.add(ReportAttachment(report_id=report.id, file_id=file_record.id,
                    attachment_type=attachment_type))
            for dest in destinations:
                self.session.add(ReportDestination(report_id=report.id,
                    **dest.model_dump(), delivery_channel="EMAIL" if dest.destination_type == "EMAIL" else "IN_APP",
                    status="PENDING"))
            await self.session.commit()
        except BaseException:
            await self.session.rollback()
            self.firewall.cleanup()
            raise

        # The report is safe from here on; a failure below must not look like "not sent".
        report_id = report.id
        report = await self.report_repo.get_by_id_with_relations(report_id)
        ai_result = await self.ai_service.analyze_and_save(report)
        report = await self.report_repo.get_by_id_with_relations(report_id)
        await self.routing_service.route_report(report, ai_result)
        report = await self.report_repo.get_by_id_with_relations(report_id)
        return report, ai_result.guidance

    async def _validate_destinations(self, destinations, student):
        allowed_emails = {v.strip().lower() for v in get_settings().REPORT_RECIPIENT_EMAILS.split(",") if v.strip()}
        for dest in destinations:
            if dest.destination_type == "INTERNAL_USER":
                target = await self.session.scalar(select(User).options(raiseload("*"), joinedload(User.role))
                    .where(User.id == dest.destination_user_id, User.status == "ACTIVE", User.deleted_at.is_(None)))
                if not target or role_code(target) not in STAFF_ROLES or student.school_id is None or target.school_id != student.school_id:
                    raise UnauthorizedError("Người nhận phải là thầy cô đang hoạt động trong trường của bạn")
            elif dest.destination_type == "SUPPORT_ORG":
                org = await self.session.get(SupportOrganization, dest.destination_support_org_id)
                if not org or not org.is_active:
                    raise ReportServiceError("Tổ chức tiếp nhận không hợp lệ")
            elif dest.destination_type == "EMAIL":
                if dest.destination_email.lower() not in allowed_emails:
                    raise UnauthorizedError("Email tiếp nhận chưa được quản trị viên cấu hình")

    # ------------------------------------------------------------------ student view

    async def get_student_report(self, report_id: int, student: User) -> Report:
        report = await self.report_repo.get_by_id_with_relations(report_id)
        if not report:
            raise ReportNotFoundError("Báo cáo không tồn tại")
        if report.reporter_user_id != student.id:
            raise UnauthorizedError("Bạn không có quyền xem báo cáo này")
        return report

    async def list_student_reports(self, student: User, skip: int = 0, limit: int = 20) -> list[Report]:
        return await self.report_repo.list_for_student(student.id, skip, limit)

    async def shared_history(self, report_ids: list[int]) -> dict[int, list[dict]]:
        """Status changes per report as the student may see them: unshared notes are removed."""
        result = {rid: [] for rid in report_ids}
        if report_ids:
            rows = await self.session.scalars(select(ReportStatusHistory).options(raiseload("*"))
                .where(ReportStatusHistory.report_id.in_(report_ids))
                .order_by(ReportStatusHistory.changed_at, ReportStatusHistory.id))
            for row in rows:
                # An internal note without a status change is not the student's business.
                if row.from_status == row.to_status and not row.visible_to_reporter:
                    continue
                result[row.report_id].append({
                    "from_status": row.from_status, "to_status": row.to_status,
                    "note": row.note if row.visible_to_reporter else None,
                    "changed_at": row.changed_at})
        return result

    async def destination_labels(self, report: Report) -> list[dict]:
        """Who a report went to, in words, for the student and for the people handling it."""
        user_ids = [d.destination_user_id for d in report.destinations if d.destination_user_id]
        org_ids = [d.destination_support_org_id for d in report.destinations if d.destination_support_org_id]
        users = {r[0]: r for r in await self.session.execute(
            select(User.id, User.full_name, Role.code).join(Role).where(User.id.in_(user_ids)))} if user_ids else {}
        orgs = {r[0]: r[1] for r in await self.session.execute(
            select(SupportOrganization.id, SupportOrganization.name)
            .where(SupportOrganization.id.in_(org_ids)))} if org_ids else {}
        labels = []
        for dest in report.destinations:
            if dest.destination_user_id in users:
                _, name, role = users[dest.destination_user_id]
                labels.append({"type": role, "name": name, "user_id": dest.destination_user_id, "status": dest.status})
            elif dest.destination_support_org_id in orgs:
                labels.append({"type": "ORGANIZATION", "name": orgs[dest.destination_support_org_id],
                               "user_id": None, "status": dest.status})
            elif dest.destination_type == "EMAIL":
                labels.append({"type": "EMAIL", "name": "Hộp thư tiếp nhận", "user_id": None, "status": dest.status})
        return labels

    # ------------------------------------------------------------------ receiver view

    async def get_receiver_report(self, report_id: int, receiver: User) -> Report:
        report = await self.report_repo.get_by_id_with_relations(report_id)
        if not report:
            raise ReportNotFoundError("Báo cáo không tồn tại")
        if not await self.session.scalar(select(Report.id).where(Report.id == report_id, report_scope(receiver))):
            raise UnauthorizedError("Bạn không có quyền xem báo cáo này")
        return report

    async def list_receiver_reports(
        self,
        receiver: User,
        status: str | None = None,
        severity_level: str | None = None,
        incident_type_id: int | None = None,
        from_date: datetime | None = None,
        to_date: datetime | None = None,
        q: str | None = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[Report], int]:
        """One page of the reports in this receiver's scope, newest first, and the total."""
        conditions = [report_scope(receiver)]
        if status:
            conditions.append(Report.status == status)
        if severity_level:
            conditions.append(Report.severity_level == severity_level)
        if incident_type_id:
            conditions.append(Report.incident_type_id == incident_type_id)
        if from_date:
            conditions.append(Report.submitted_at >= from_date)
        if to_date:
            conditions.append(Report.submitted_at <= to_date)
        if q and q.strip():
            needle = q.strip()
            number = needle.lstrip("#")
            matches = Report.title.icontains(needle, autoescape=True)
            if number.isascii() and number.isdigit() and len(number) < 19:
                matches = or_(matches, Report.id == int(number))
            conditions.append(matches)
        total = await self.session.scalar(select(func.count(Report.id)).where(*conditions))
        reports = await self.session.scalars(
            select(Report).options(raiseload("*"), selectinload(Report.incident_type))
            .where(*conditions).order_by(Report.submitted_at.desc(), Report.id.desc()).offset(skip).limit(limit))
        return list(reports.all()), total or 0

    async def receiver_stats(self, receiver: User) -> dict:
        scope = report_scope(receiver)
        by_status = {code: 0 for code in STATUS_TRANSITIONS}
        by_status.update((await self.session.execute(
            select(Report.status, func.count(Report.id)).where(scope).group_by(Report.status))).tuples().all())
        by_severity = {code: 0 for code in SEVERITIES}
        # Only open reports: a closed emergency needs no attention.
        by_severity.update((await self.session.execute(
            select(Report.severity_level, func.count(Report.id))
            .where(scope, Report.status.in_(("NEW", "IN_PROGRESS")))
            .group_by(Report.severity_level))).tuples().all())
        activity = await self.session.scalars(
            select(ReportStatusHistory).options(raiseload("*"))
            .join(Report, Report.id == ReportStatusHistory.report_id).where(scope)
            .order_by(ReportStatusHistory.changed_at.desc()).limit(5))
        return {
            "total_reports": sum(by_status.values()),
            "new_reports": by_status["NEW"],
            "in_progress_reports": by_status["IN_PROGRESS"],
            "resolved_reports": by_status["RESOLVED"],
            "closed_reports": by_status["CLOSED"],
            "by_severity": {code.lower(): count for code, count in by_severity.items()},
            "recent_activity": [{"report_id": a.report_id, "from_status": a.from_status, "to_status": a.to_status,
                                 "changed_at": a.changed_at.isoformat()} for a in activity],
        }

    async def receiver_detail(self, report: Report) -> dict:
        """Everything a handler sees. The reporter's name appears only if they chose to show it."""
        reporter = None
        if not report.is_anonymous and report.reporter_user_id:
            row = (await self.session.execute(
                select(User.full_name, Class.name)
                .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
                .outerjoin(Class, Class.id == StudentProfile.class_id)
                .where(User.id == report.reporter_user_id))).first()
            if row:
                reporter = {"full_name": row[0], "class_name": row[1]}
        history = (await self.session.execute(
            select(ReportStatusHistory, User.full_name)
            .options(raiseload("*"))
            .outerjoin(User, User.id == ReportStatusHistory.changed_by_user_id)
            .where(ReportStatusHistory.report_id == report.id)
            .order_by(ReportStatusHistory.changed_at.desc(), ReportStatusHistory.id.desc()))).all()
        analysis = await self.session.scalar(
            select(ReportAIAnalysis).options(raiseload("*")).where(ReportAIAnalysis.report_id == report.id)
            .order_by(ReportAIAnalysis.created_at.desc()).limit(1))
        guidance = ((analysis.raw_result or {}).get("response") or {}).get("receiver_guidance") if analysis else None
        return {
            "id": report.id,
            "incident_type": {"id": report.incident_type.id, "code": report.incident_type.code,
                              "name": report.incident_type.name},
            "title": report.title,
            "content": report.content,
            "location_text": report.location_text,
            "status": report.status,
            "severity_level": report.severity_level,
            "receiver_guidance": guidance,
            "submitted_at": report.submitted_at,
            "school_id": report.school_id,
            "is_anonymous": report.is_anonymous,
            "reporter": reporter,
            "attachments": [{"id": a.id, "attachment_type": a.attachment_type, "file_id": a.file_id}
                            for a in report.attachments],
            "destinations": await self.destination_labels(report),
            "allowed_statuses": STATUS_TRANSITIONS.get(report.status, []),
            "status_history": [{
                "from_status": h.from_status, "to_status": h.to_status, "note": h.note,
                "shared": h.visible_to_reporter, "changed_by": name, "changed_at": h.changed_at,
            } for h, name in history],
        }

    # ------------------------------------------------------------------ handling

    async def change_status(self, report_id: int, to_status: str, actor: User,
                            note: str | None = None, share_note: bool = False) -> Report:
        """Move a report along, or add a note when `to_status` is the current status."""
        await self.get_receiver_report(report_id, actor)
        report = await self.session.scalar(select(Report).options(raiseload("*")).where(Report.id == report_id)
            .with_for_update().execution_options(populate_existing=True))
        note = (note or "").strip() or None
        current = report.status
        if to_status == current:
            if not note:
                raise InvalidStatusTransitionError("Hãy nhập nội dung ghi chú hoặc chọn trạng thái mới")
        elif to_status not in STATUS_TRANSITIONS.get(current, []):
            raise InvalidStatusTransitionError(
                f"Không thể chuyển từ \"{STATUS_LABELS.get(current, current)}\" "
                f"sang \"{STATUS_LABELS.get(to_status, to_status)}\"")
        share_note = bool(share_note and note)
        report.status = to_status
        report.updated_at = datetime.utcnow()
        self.session.add(ReportStatusHistory(
            report_id=report_id, from_status=current, to_status=to_status,
            changed_by_user_id=actor.id, note=note, visible_to_reporter=share_note))
        if report.reporter_user_id and (to_status != current or share_note):
            if to_status != current:
                title = f"Thư của bạn: {STATUS_LABELS[to_status]}"
                text = f"Thư số {report_id} vừa chuyển sang trạng thái \"{STATUS_LABELS[to_status]}\"."
            else:
                title = "Thư của bạn có phản hồi mới"
                text = f"Người tiếp nhận vừa phản hồi thư số {report_id}."
            if share_note:
                text += f"\n\nLời nhắn: {note}"
            self.session.add(Notification(user_id=report.reporter_user_id, report_id=report_id,
                                          type="REPORT_STATUS", title=title, content=text, is_read=False))
        audit(self.session, actor, "report.status", f"Thư #{report_id}", school_id=report.school_id,
              detail=f"{STATUS_LABELS.get(current, current)} → {STATUS_LABELS[to_status]}" if to_status != current
              else "Phản hồi học sinh" if share_note else "Ghi chú nội bộ")
        await self.session.commit()
        return await self.report_repo.get_by_id_with_relations(report_id)

    async def change_severity(self, report_id: int, severity: str, actor: User, note: str | None = None) -> Report:
        """Replace the suggested level; the change stays in the letter's internal history."""
        await self.get_receiver_report(report_id, actor)
        report = await self.session.scalar(select(Report).options(raiseload("*")).where(Report.id == report_id)
            .with_for_update().execution_options(populate_existing=True))
        if report.severity_level == severity:
            raise ReportServiceError("Thư đang ở mức độ này")
        change = f"{SEVERITY_LABELS.get(report.severity_level, report.severity_level)} → {SEVERITY_LABELS[severity]}"
        report.severity_level = severity
        report.updated_at = datetime.utcnow()
        note = (note or "").strip()
        self.session.add(ReportStatusHistory(
            report_id=report_id, from_status=report.status, to_status=report.status, changed_by_user_id=actor.id,
            note=f"Đổi mức độ: {change}" + (f". {note}" if note else ""), visible_to_reporter=False))
        audit(self.session, actor, "report.severity", f"Thư #{report_id}", change, report.school_id)
        await self.session.commit()
        return await self.report_repo.get_by_id_with_relations(report_id)

    async def list_assignees(self, admin: User) -> list[dict]:
        rows = await self.session.execute(
            select(User.id, User.full_name, Role.code).join(Role)
            .where(User.school_id == admin.school_id, User.school_id.is_not(None), User.status == "ACTIVE",
                   User.deleted_at.is_(None), Role.code.in_(STAFF_ROLES), User.id != admin.id)
            .order_by(User.full_name))
        return [{"id": r[0], "full_name": r[1], "role": r[2]} for r in rows]

    async def assign(self, report_id: int, user_id: int, admin: User) -> Report:
        """Let another member of staff handle the report too."""
        report = await self.get_receiver_report(report_id, admin)
        if user_id not in {a["id"] for a in await self.list_assignees(admin)}:
            raise ReportServiceError("Người được giao phải là thầy cô đang hoạt động trong trường")
        already = {d.destination_user_id for d in report.destinations}
        if user_id in already:
            raise ReportServiceError("Người này đã được giao báo cáo")
        # An unclaimed report would leave the admin's own inbox once somebody has it.
        for uid in {user_id, admin.id} - already:
            self.session.add(ReportDestination(
                report_id=report_id, destination_type="INTERNAL_USER", destination_user_id=uid,
                delivery_channel="IN_APP", status="SENT", sent_at=datetime.utcnow()))
        self.session.add(Notification(user_id=user_id, report_id=report_id, type="REPORT_RECEIVED",
            title="Bạn được giao một báo cáo", is_read=False,
            content=f"Nhà trường nhờ bạn cùng xử lý báo cáo số {report_id}."))
        audit(self.session, admin, "report.assign", f"Thư #{report_id}", school_id=report.school_id)
        await self.session.commit()
        self.session.expire_all()
        return await self.report_repo.get_by_id_with_relations(report_id)

    async def list_incident_types(self) -> list:
        return await self.incident_type_repo.list_active()
