"""
Report Routing Service - Route reports to destinations.
The letter itself is read in the app only; emails just say that one is waiting.
"""
import asyncio
import logging

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.labels import SEVERITY_LABELS
from app.core.portal_settings import load_settings
from app.models.notification import Notification
from app.models.reports import Report, ReportDestination
from app.models.role import Role
from app.models.user import User
from app.repositories.notification_repository import NotificationRepository
from app.repositories.report_repository import ReportDestinationRepository
from app.services.email_service import get_email_service
from app.services.report_ai_service import AIAnalysisResult

logger = logging.getLogger(__name__)


class ReportRoutingService:
    """
    Service to route reports to their destinations.
    """

    def __init__(self, session: AsyncSession):
        self.session = session
        self.dest_repo = ReportDestinationRepository(session)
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
                    await self._route_to_email(report, dest)
            except Exception:
                logger.exception("Delivery of report %s failed", report.id)
                await self.dest_repo.update_status(
                    dest.id,
                    status="FAILED",
                    error="Delivery failed; check server/provider configuration",
                )
        await self._email_accounts(report)

    async def _email_accounts(self, report: Report) -> None:
        """Mail the people who just got the letter in the app. A failure does not undo that delivery."""
        if not self.email_service.enabled or not (await load_settings(self.session))["letters.notify_email"]:
            return
        user_ids = [d.destination_user_id for d in report.destinations if d.destination_user_id]
        org_ids = [d.destination_support_org_id for d in report.destinations if d.destination_support_org_id]
        addresses = (await self.session.scalars(select(User.email).where(
            or_(User.id.in_(user_ids), User.support_org_id.in_(org_ids)),
            User.email.is_not(None), User.status == "ACTIVE", User.deleted_at.is_(None)))).all()
        for address in addresses:
            try:
                await asyncio.to_thread(self.email_service.send_letter_notice, address, self._urgent(report))
            except Exception:
                logger.exception("Email notice for report %s failed", report.id)

    @staticmethod
    def _urgent(report: Report) -> bool:
        return report.severity_level in ("HIGH", "EMERGENCY")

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

    async def _route_to_email(self, report: Report, dest: ReportDestination) -> None:
        """Tell the mailbox configured on the server that a letter is waiting."""
        if not dest.destination_email:
            raise ValueError("destination_email is required")
        result = await asyncio.to_thread(
            self.email_service.send_letter_notice, dest.destination_email, self._urgent(report))
        if result and result.get("id"):
            await self.dest_repo.update_status(dest.id, status="SENT")
        else:
            await self.dest_repo.update_status(dest.id, status="PENDING", error="Email service disabled")
