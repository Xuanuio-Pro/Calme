"""
Chat service: sessions, risk detection, streamed replies and stored history.
"""
import logging

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.chat import ChatSession
from app.models.user import User
from app.core.openai_client import require_chat_provider
from app.repositories.chat_repository import (
    ChatMessageRepository,
    ChatSessionRepository,
)
from app.repositories.mood_repository import MoodRepository
from app.schemas.chat import (
    EndSessionResponse,
    MessageCreateResponse,
    MessageListItem,
    MessageListResponse,
    RecommendedAction,
    RiskLevel,
    RiskType,
    SessionCreateResponse,
    SessionListItem,
    SessionListResponse,
    SessionStatus,
)

from app.services.ai_risk_detector_service import get_ai_risk_detector
from app.services.chat_risk_alert_service import alert_adults
from app.services.chatbot_service_v2 import HISTORY_LIMIT, get_chatbot_service_v2

logger = logging.getLogger(__name__)


class ChatServiceError(Exception):
    """Base exception for chat service errors."""
    pass


class SessionNotFoundError(ChatServiceError):
    """Session not found."""
    pass


class SessionNotOwnedError(ChatServiceError):
    """Session does not belong to the user."""
    pass


class SessionEndedError(ChatServiceError):
    """Session has already ended."""
    pass


class ChatServiceV2:
    """Chat sessions of one student."""

    def __init__(self, session: AsyncSession):
        self.db = session
        self.session_repo = ChatSessionRepository(session)
        self.message_repo = ChatMessageRepository(session)
        self.mood_repo = MoodRepository(session)

    # AI clients are resolved on first use so session/history endpoints work without AI config.
    @property
    def risk_detector(self):
        require_chat_provider()
        return get_ai_risk_detector()

    @property
    def chatbot(self):
        require_chat_provider()
        return get_chatbot_service_v2()

    async def create_session(self, user: User) -> SessionCreateResponse:
        """Create a new chat session for the user."""
        chat_session = await self.session_repo.create_session(
            user_id=user.id,
            school_id=user.school_id,
        )

        return SessionCreateResponse(
            session_id=chat_session.id,
            started_at=chat_session.started_at,
            status=SessionStatus.ACTIVE,
        )

    async def list_sessions(
        self,
        user: User,
        limit: int = 20,
        offset: int = 0,
    ) -> SessionListResponse:
        """List all sessions for the user."""
        sessions = await self.session_repo.list_sessions(user.id, limit, offset)
        total = await self.session_repo.count_sessions(user.id)

        items = [
            SessionListItem(
                id=s.id,
                started_at=s.started_at,
                ended_at=s.ended_at,
                status=SessionStatus(s.status),
                last_risk_level=RiskLevel(s.last_risk_level) if s.last_risk_level else None,
            )
            for s in sessions
        ]

        return SessionListResponse(sessions=items, total=total)

    async def _prepare(self, session_id: int, user: User, content: str):
        """Validate the session and collect what the model needs, before any output is sent."""
        chat_session = await self.session_repo.get_session_by_id(session_id)
        if not chat_session:
            raise SessionNotFoundError(f"Session {session_id} not found")
        if chat_session.user_id != user.id:
            raise SessionNotOwnedError("Session does not belong to this user")
        if chat_session.status == "ENDED":
            raise SessionEndedError("Cannot send message to ended session")
        risk = await self.risk_detector.analyze_async(
            text=content,
            conversation_summary=chat_session.conversation_summary,
            last_risk_level=chat_session.last_risk_level,
            last_risk_type=chat_session.last_risk_type,
        )
        # Before the reply: a student who closes the app halfway, or a failing model, must not stop the alert.
        await alert_adults(user.id, user.full_name, user.school_id, risk)
        # Sequential: one AsyncSession cannot run concurrent queries.
        history = await self.message_repo.get_recent_messages(session_id, limit=HISTORY_LIMIT)
        moods = await self.mood_repo.get_last_n_days(user.id, 3)
        mood_history = [{"mood_date": str(m.mood_date), "mood_value": m.mood_value} for m in moods] or None
        return chat_session, risk, history, mood_history

    async def _save_exchange(self, session_id, user, content, risk, reply, actions, summary):
        """Store both messages and the session's latest risk state."""
        user_message = await self.message_repo.create_message(
            session_id=session_id,
            sender_type="USER",
            sender_user_id=user.id,
            content=content,
            risk_level=risk.risk_level,
            risk_type=risk.risk_type,
            is_sensitive=risk.is_sensitive,
            signals={"matched": risk.signals} if risk.signals else None,
        )
        ai_message = await self.message_repo.create_message(
            session_id=session_id,
            sender_type="AI",
            sender_user_id=None,
            content=reply,
            risk_level=risk.risk_level,
            risk_type=risk.risk_type,
            is_sensitive=risk.is_sensitive,
        )
        await self.session_repo.update_session_risk(
            session_id=session_id,
            last_risk_level=risk.risk_level,
            last_risk_type=risk.risk_type,
            last_escalation_action=actions[0] if actions else None,
        )
        if summary:
            await self.db.execute(update(ChatSession).where(ChatSession.id == session_id)
                                  .values(conversation_summary=summary))
        await self.db.commit()
        return user_message.id, ai_message.id

    async def send_message_stream(self, session_id: int, user: User, content: str):
        """Yield typing/token chunks while the reply is written, then store it and yield "done"."""
        chat_session, risk, history, mood_history = await self._prepare(session_id, user, content)
        yield {"type": "typing", "content": {"status": "thinking"}}
        done = None
        async for chunk in self.chatbot.stream_reply(chat_session, content, history, risk, mood_history):
            if chunk["type"] == "done":
                done = chunk["content"]
            else:
                yield chunk
        user_message_id, ai_message_id = await self._save_exchange(
            session_id, user, content, risk, done["full_text"], done["actions"], done["summary"])
        yield {
            "type": "done",
            "content": {
                "user_message_id": user_message_id,
                "ai_message_id": ai_message_id,
                "risk_level": risk.risk_level,
                "risk_type": risk.risk_type,
                "recommended_actions": done["actions"],
            },
        }

    async def send_message(self, session_id: int, user: User, content: str) -> MessageCreateResponse:
        """Non-streaming variant."""
        chat_session, risk, history, mood_history = await self._prepare(session_id, user, content)
        reply = await self.chatbot.generate_reply(chat_session, content, history, risk, mood_history)
        user_message_id, ai_message_id = await self._save_exchange(
            session_id, user, content, risk, reply.ai_message, reply.recommended_actions,
            reply.conversation_summary)
        return MessageCreateResponse(
            user_message_id=user_message_id,
            ai_message_id=ai_message_id,
            ai_message=reply.ai_message,
            risk_level=RiskLevel(risk.risk_level),
            risk_type=RiskType(risk.risk_type),
            recommended_actions=[RecommendedAction(a) for a in reply.recommended_actions],
        )

    async def list_messages(
        self,
        session_id: int,
        user: User,
        limit: int = 50,
        offset: int = 0,
    ) -> MessageListResponse:
        """List messages in a session."""
        chat_session = await self.session_repo.get_session_by_id(session_id)

        if not chat_session:
            raise SessionNotFoundError(f"Session {session_id} not found")

        if chat_session.user_id != user.id:
            raise SessionNotOwnedError("Session does not belong to this user")

        messages = await self.message_repo.list_messages(session_id, limit, offset)
        total = await self.message_repo.count_messages(session_id)

        items = [
            MessageListItem(
                id=m.id,
                sender_type=m.sender_type,
                content=m.content,
                risk_level=RiskLevel(m.risk_level) if m.risk_level else None,
                risk_type=RiskType(m.risk_type) if m.risk_type in RiskType.__members__ else None,
                created_at=m.created_at,
            )
            for m in messages
        ]

        return MessageListResponse(messages=items, total=total)

    async def end_session(
        self,
        session_id: int,
        user: User,
    ) -> EndSessionResponse:
        """End a chat session."""
        chat_session = await self.session_repo.get_session_by_id(session_id)

        if not chat_session:
            raise SessionNotFoundError(f"Session {session_id} not found")

        if chat_session.user_id != user.id:
            raise SessionNotOwnedError("Session does not belong to this user")

        if chat_session.status == "ENDED":
            raise SessionEndedError("Session is already ended")

        updated_session = await self.session_repo.end_session(session_id)

        return EndSessionResponse(
            session_id=updated_session.id,
            status=SessionStatus.ENDED,
            ended_at=updated_session.ended_at,
        )
