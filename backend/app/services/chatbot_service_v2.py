"""
Chatbot replies through the shared AsyncOpenAI client.

Context sent to the model: the latest messages in full plus a short summary of older ones,
which is stored in chat_sessions.conversation_summary.
"""
import logging
from dataclasses import dataclass
from typing import AsyncGenerator

from app.core.openai_client import (
    chat_params,
    describe_ai_error,
    get_async_openai_client,
    quick_chat_completion,
)
from app.models.chat import ChatMessage, ChatSession
from app.services.ai_risk_detector_service import RiskDetectionResult, actions_for_risk
from app.services.mood_service import mood_label

logger = logging.getLogger(__name__)

# Messages kept verbatim in the prompt.
RECENT_MESSAGES_LIMIT = 6
# Fetch this many so there is something older than the recent window to summarise.
HISTORY_LIMIT = 16
# Start summarising once a conversation is longer than this.
SUMMARY_THRESHOLD = 10


@dataclass
class ChatbotResponse:
    """Response from chatbot service."""
    ai_message: str
    recommended_actions: list[str]
    conversation_summary: str | None = None


class ChatbotUnavailableError(RuntimeError):
    """The provider failed and there is no safe fixed answer to show instead."""


SYSTEM_PROMPT = """Bạn là Calmi - người bạn AI lắng nghe học sinh Việt Nam.

NGUYÊN TẮC:
• Đồng cảm, không phán xét
• Trả lời ngắn gọn 2-3 câu
• Ngôn ngữ nhẹ nhàng, thân thiện, xưng "mình", gọi học sinh là "bạn"
• Không chẩn đoán bệnh, không kê thuốc, không hứa giữ bí mật khi bạn đang gặp nguy hiểm

KHI RỦI RO CAO: khuyên bạn tìm ngay một người lớn đáng tin, bấm nút SOS trong ứng dụng, gọi 111 (Tổng đài quốc gia bảo vệ trẻ em, miễn phí 24/7) hoặc 115/113 nếu đang nguy hiểm tức thì. Không hỏi chi tiết về cách tự làm đau."""


class ChatbotServiceV2:
    def _build_messages(
        self,
        user_message: str,
        history: list[ChatMessage],
        risk_result: RiskDetectionResult,
        mood_history: list[dict] | None = None,
        conversation_summary: str | None = None,
    ) -> list[dict]:
        system = SYSTEM_PROMPT
        if mood_history:
            moods = ", ".join(mood_label(entry.get("mood_value", 60)) for entry in mood_history[:3])
            system += f"\n\nCẢM XÚC GẦN ĐÂY: {moods}"
        if risk_result.risk_level in ("HIGH", "CRITICAL"):
            system += (f"\n\n⚠️ Tin nhắn có dấu hiệu {risk_result.risk_type} mức {risk_result.risk_level}. "
                       "Hãy làm theo phần KHI RỦI RO CAO.")
        if conversation_summary:
            system += f"\n\nTÓM TẮT PHẦN TRƯỚC: {conversation_summary}"
        messages = [{"role": "system", "content": system}]
        for msg in (history or [])[-RECENT_MESSAGES_LIMIT:]:
            messages.append({"role": "user" if msg.sender_type == "USER" else "assistant", "content": msg.content})
        messages.append({"role": "user", "content": user_message})
        return messages

    def _actions(self, risk: RiskDetectionResult) -> list[str]:
        return risk.recommended_actions or actions_for_risk(risk.risk_level, risk.risk_type)

    async def stream_reply(
        self,
        session: ChatSession,
        user_message: str,
        history: list[ChatMessage],
        risk_result: RiskDetectionResult,
        mood_history: list[dict] | None = None,
    ) -> AsyncGenerator[dict, None]:
        """Yield {"type": "token"} chunks, then one {"type": "done"} with the full text."""
        text = ""
        try:
            stream = await get_async_openai_client().chat.completions.create(
                messages=self._build_messages(user_message, history, risk_result, mood_history,
                                              session.conversation_summary),
                stream=True,
                **chat_params(400, 0.7),
            )
            async for chunk in stream:
                if chunk.choices and chunk.choices[0].delta.content:
                    text += chunk.choices[0].delta.content
                    yield {"type": "token", "content": chunk.choices[0].delta.content}
            if not text.strip():
                raise RuntimeError("Empty completion")
        except Exception as exc:
            logger.error("Chat completion failed: %s", describe_ai_error(exc))
            if text.strip():
                pass  # keep what the student has already read
            else:
                text = self._safety_reply(risk_result.risk_level)
                if text is None:
                    raise ChatbotUnavailableError("Chat completion failed") from None
                yield {"type": "token", "content": text}
        yield {
            "type": "done",
            "content": {
                "full_text": text.strip(),
                "actions": self._actions(risk_result),
                "summary": await self.summarize(history, session.conversation_summary),
            },
        }

    async def generate_reply(
        self,
        session: ChatSession,
        user_message: str,
        history: list[ChatMessage],
        risk_result: RiskDetectionResult,
        mood_history: list[dict] | None = None,
    ) -> ChatbotResponse:
        """Whole answer at once."""
        done = None
        async for chunk in self.stream_reply(session, user_message, history, risk_result, mood_history):
            if chunk["type"] == "done":
                done = chunk["content"]
        return ChatbotResponse(done["full_text"], done["actions"], done["summary"])

    @staticmethod
    def _safety_reply(risk_level: str) -> str | None:
        """Only a student at risk gets a fixed text; otherwise the app says the chat is down."""
        if risk_level in ("CRITICAL", "HIGH"):
            return ("Mình rất lo cho bạn, và bạn không phải chịu đựng một mình. "
                    "Hãy gọi 111 (miễn phí, 24/7) hoặc nói ngay với một người lớn bạn tin tưởng. "
                    "Nếu đang nguy hiểm, hãy gọi 113 hoặc 115.")
        return None

    async def summarize(self, history: list[ChatMessage], existing: str | None = None) -> str | None:
        """Summary of everything older than the recent window, or the existing one."""
        if len(history or []) <= SUMMARY_THRESHOLD:
            return existing
        older = history[:-RECENT_MESSAGES_LIMIT]
        text = "\n".join(f"{'Học sinh' if m.sender_type == 'USER' else 'Calmi'}: {m.content}" for m in older)
        previous = f"Tóm tắt trước đó: {existing}\n\n" if existing else ""
        try:
            summary = await quick_chat_completion(
                messages=[
                    {"role": "system", "content": "Tóm tắt cuộc trò chuyện sau thành 1-2 câu ngắn gọn. "
                                                  "Giữ lại cảm xúc và vấn đề chính của học sinh."},
                    {"role": "user", "content": f"{previous}Cuộc trò chuyện:\n{text}"},
                ],
                max_tokens=150,
                temperature=0.3,
            )
            return summary.strip() or existing
        except Exception as exc:
            logger.error("Conversation summary failed: %s", describe_ai_error(exc))
            return existing


_chatbot_service_v2 = ChatbotServiceV2()


def get_chatbot_service_v2() -> ChatbotServiceV2:
    return _chatbot_service_v2
