"""
Tell an adult when a chat message shows signs of self-harm.

The alert names the student and nothing else: no message text, no conversation link.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import async_session_maker
from app.core.portal_settings import load_settings
from app.models.class_ import Class
from app.models.notification import Notification
from app.models.role import Role
from app.models.user import StudentProfile, User
from app.services.ai_risk_detector_service import RiskDetectionResult
from app.services.email_service import get_email_service

logger = logging.getLogger(__name__)

ALERT_TYPE = "CHAT_RISK"
TITLES = {"HIGH": "Học sinh cần được quan tâm", "CRITICAL": "Khẩn cấp: học sinh cần hỗ trợ ngay"}
# One conversation usually has several such messages. A later one, or a more serious one, alerts again.
QUIET_PERIOD = timedelta(hours=6)
_mails: set[asyncio.Task] = set()


def needs_adult(risk: RiskDetectionResult) -> bool:
    # A critical "EMOTIONAL" message is a wish to die that the model filed under feelings.
    return (risk.risk_level in TITLES and risk.risk_type == "SELF_HARM") \
        or (risk.risk_level == "CRITICAL" and risk.risk_type == "EMOTIONAL")


async def alert_adults(student_id: int, full_name: str | None, school_id: int | None,
                       risk: RiskDetectionResult) -> None:
    """Uses its own database session and never raises: the student must get an answer whatever happens here."""
    if not needs_adult(risk):
        return
    try:
        async with async_session_maker() as db:
            addresses = await _store_alert(db, student_id, full_name, school_id, risk.risk_level)
    except Exception:
        logger.exception("Self-harm alert could not be stored")
        return
    if addresses and get_email_service().enabled:
        # Not awaited: the mail provider must not delay the reply.
        task = asyncio.create_task(_mail(addresses))
        _mails.add(task)
        task.add_done_callback(_mails.discard)


async def _store_alert(db: AsyncSession, student_id: int, full_name: str | None, school_id: int | None,
                       level: str) -> list[str]:
    """Returns the mail addresses of the people alerted now."""
    if not (await load_settings(db))["alerts.chat_risk"]:
        return []
    same_or_worse = [TITLES["CRITICAL"]] if level == "CRITICAL" else list(TITLES.values())
    if await db.scalar(select(Notification.id).where(
            Notification.type == ALERT_TYPE, Notification.subject_user_id == student_id,
            Notification.title.in_(same_or_worse),
            Notification.created_at > datetime.now(timezone.utc) - QUIET_PERIOD).limit(1)):
        return []
    people = await _recipients(db, school_id)
    if not people:
        logger.error("Self-harm alert has nobody to go to: no active manager or system admin")
        return []
    class_name = await db.scalar(select(Class.name).join(StudentProfile, StudentProfile.class_id == Class.id)
                                 .where(StudentProfile.user_id == student_id))
    who = (full_name or "Một học sinh") + (f" (lớp {class_name})" if class_name else "")
    content = (
        # Also sent when a student worries about a friend, so it must not say that the student is the one at risk.
        f"{who} vừa nhắc đến chuyện tự làm đau bản thân hoặc không muốn sống khi trò chuyện với Calmi AI. "
        "Em có thể đang nói về chính mình hoặc về một người bạn.\n\n"
        "Hãy gặp riêng em càng sớm càng tốt, lắng nghe và không trách mắng. Báo cho gia đình; gọi 111 để được "
        "tư vấn, hoặc 115 nếu em đang nguy hiểm.\n\n"
        "Nội dung trò chuyện không được chia sẻ. Đây là nhận định của AI và có thể nhầm.")
    db.add_all([Notification(user_id=uid, subject_user_id=student_id, type=ALERT_TYPE, title=TITLES[level],
                             content=content, is_read=False) for uid, _ in people])
    await db.commit()
    return [email for _, email in people if email]


async def _recipients(db: AsyncSession, school_id: int | None) -> list[tuple[int, str | None]]:
    """The school's managers, or the system admins when the student has none."""
    def active(role: str):
        return select(User.id, User.email).join(Role).where(
            Role.code == role, User.status == "ACTIVE", User.deleted_at.is_(None))
    if school_id:
        managers = (await db.execute(active("SCHOOL_ADMIN").where(User.school_id == school_id))).all()
        if managers:
            return [tuple(m) for m in managers]
    return [tuple(a) for a in (await db.execute(active("SYSTEM_ADMIN"))).all()]


async def _mail(addresses: list[str]) -> None:
    for address in addresses:
        try:
            await asyncio.to_thread(get_email_service().send_risk_notice, address)
        except Exception:
            logger.exception("Email for a self-harm alert failed")
