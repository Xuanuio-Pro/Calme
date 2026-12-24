"""
Voice chat: short-lived keys for the OpenAI Realtime API (WebRTC).

The browser asks for a key here, then exchanges SDP with OpenAI directly, so audio never
passes through this server and the real API key never leaves it. The whole session (voice,
instructions, turn detection) is fixed when the key is created.
"""
import hashlib
import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException

from app.core.config import AIUnavailableError, get_settings, require_openai_configured
from app.core.deps import require_roles
from app.core.rate_limit import limiter
from app.models.user import User

router = APIRouter(prefix="/voice-chat", tags=["Voice Chat"])
settings = get_settings()
logger = logging.getLogger(__name__)

CLIENT_SECRETS_URL = "https://api.openai.com/v1/realtime/client_secrets"

INSTRUCTIONS = """# Vai trò
Bạn là Calmi, người bạn AI lắng nghe học sinh Việt Nam (12-18 tuổi).

# Cách nói chuyện
- LUÔN nói tiếng Việt, xưng "mình", gọi học sinh là "bạn"
- Ấm áp, tôn trọng, không phán xét; mỗi lượt 2-3 câu, một ý chính
- Ngôn ngữ đơn giản, không dùng thuật ngữ y khoa, không chẩn đoán bệnh
- Xác nhận đã hiểu cảm xúc trước khi gợi ý, đặt câu hỏi mở
- Nếu nghe không rõ, hãy nhờ bạn ấy nói lại, đừng đoán

# An toàn
Nếu có dấu hiệu nguy hiểm (tự tử, tự hại, bạo lực, xâm hại):
- Khuyên bạn ấy tìm ngay một người lớn đáng tin và dùng nút SOS trong ứng dụng
- Đưa số 111 (Tổng đài quốc gia bảo vệ trẻ em, miễn phí 24/7); nếu nguy hiểm tức thì: 113 hoặc 115
- Không hỏi chi tiết về cách tự làm đau, không hứa giữ bí mật, không kết thúc đột ngột"""


def session_config() -> dict:
    return {
        "type": "realtime",
        "model": settings.OPENAI_REALTIME_MODEL,
        "output_modalities": ["audio"],
        "instructions": INSTRUCTIONS,
        "audio": {
            "input": {
                "transcription": {"model": settings.OPENAI_TRANSCRIBE_MODEL, "languages": ["vi"]},
                "turn_detection": {"type": "semantic_vad"},
            },
            "output": {"voice": "marin"},
        },
    }


@router.post("/rtc/session", summary="Create a short-lived key for a WebRTC voice session")
async def create_rtc_session(current_user: User = Depends(require_roles("STUDENT"))):
    try:
        require_openai_configured()
    except AIUnavailableError:
        raise HTTPException(503, "AI_UNAVAILABLE")
    limiter.hit(f"voice:{current_user.id}", 10, 3600)

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                CLIENT_SECRETS_URL,
                json={"expires_after": {"anchor": "created_at", "seconds": 60}, "session": session_config()},
                headers={
                    "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
                    # An opaque id, so OpenAI can act on one abusive user without knowing who it is.
                    "OpenAI-Safety-Identifier": hashlib.sha256(
                        f"{settings.SECRET_KEY}:{current_user.id}".encode()).hexdigest(),
                },
            )
        data = response.json() if response.status_code in (200, 201) else None
        token = data.get("value") if isinstance(data, dict) else None
    except Exception:
        logger.error("Realtime key request failed")
        raise HTTPException(503, "AI_UNAVAILABLE") from None
    if not isinstance(token, str) or not token.strip():
        logger.error("Realtime key refused: HTTP %s", response.status_code)
        raise HTTPException(503, "AI_UNAVAILABLE")
    return {"ephemeral_token": token, "model": settings.OPENAI_REALTIME_MODEL}
