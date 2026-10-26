"""
Router for Mood Tracking - Student emotion diary.

OPTIMIZED: In-memory caching for all GET endpoints.
"""
import logging
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import AIUnavailableError, require_openai_configured
from app.core.database import get_db
from app.core.openai_client import quick_chat_completion
from app.core.deps import get_current_user
from app.core.cache import cache
from app.models.user import User
from app.schemas.common import api_list_response, api_response
from app.schemas.mood import (
    MoodEntryCreate,
    MoodEntryRead,
    MoodStatsDay,
    MoodStatsResponse,
    MoodStreakResponse,
)
from app.services.mood_service import MoodService, summarize_week

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/moods", tags=["Moods - Emotion Diary"])

# Cache TTLs
MOOD_CACHE_TTL = 120       # 2 phút cho mood data
AI_SUMMARY_CACHE_TTL = 600  # 10 phút cho AI summary (tốn tiền OpenAI)


def get_mood_service(db: AsyncSession = Depends(get_db)) -> MoodService:
    """Dependency injection for MoodService."""
    return MoodService(db)


@router.post("/")
async def create_mood_entry(
    data: MoodEntryCreate,
    current_user: User = Depends(get_current_user),
    service: MoodService = Depends(get_mood_service),
):
    """
    Create or update mood entry for current user.
    Invalidates cache after write.
    """
    entry = await service.create_or_update_mood(current_user, data)
    
    # Invalidate tất cả mood cache của user này
    cache.delete_pattern(f"moods:{current_user.id}:*")
    
    return api_response(
        data=MoodEntryRead.model_validate(entry).model_dump(),
        message="Ghi nhat ky cam xuc thanh cong",
        status_code=201,
    )


@router.get("/my")
async def get_my_moods(
    from_date: date | None = Query(None, description="From date"),
    to_date: date | None = Query(None, description="To date"),
    limit: int = Query(30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    service: MoodService = Depends(get_mood_service),
):
    """Get mood history for current user. (Cached 2 min)"""
    cache_key = f"moods:{current_user.id}:my:{from_date}:{to_date}:{limit}"
    cached_data = cache.get(cache_key)
    if cached_data is not None:
        return cached_data
    
    entries = await service.get_mood_history(
        current_user,
        from_date=from_date,
        to_date=to_date,
        limit=limit
    )
    
    result = api_list_response(
        data=[MoodEntryRead.model_validate(e).model_dump() for e in entries],
        message="Lay lich su cam xuc thanh cong",
    )
    cache.set(cache_key, result, ttl=MOOD_CACHE_TTL)
    return result


@router.get("/stats")
async def get_mood_stats(
    days: int = Query(7, ge=1, le=30, description="Number of days"),
    current_user: User = Depends(get_current_user),
    service: MoodService = Depends(get_mood_service),
):
    """Get mood statistics for last N days. (Cached 2 min)"""
    cache_key = f"moods:{current_user.id}:stats:{days}"
    cached_data = cache.get(cache_key)
    if cached_data is not None:
        return cached_data
    
    stats_data = await service.get_stats(current_user, days)
    
    response = MoodStatsResponse(
        stats=[MoodStatsDay(**s) for s in stats_data["stats"]],
        average=stats_data["average"]
    )
    
    result = api_response(
        data=response.model_dump(),
        message="Lay thong ke cam xuc thanh cong",
    )
    cache.set(cache_key, result, ttl=MOOD_CACHE_TTL)
    return result


@router.get("/streak")
async def get_mood_streak(
    current_user: User = Depends(get_current_user),
    service: MoodService = Depends(get_mood_service),
):
    """Get consecutive days streak. (Cached 2 min)"""
    cache_key = f"moods:{current_user.id}:streak"
    cached_data = cache.get(cache_key)
    if cached_data is not None:
        return cached_data
    
    streak_data = await service.get_streak(current_user)
    response = MoodStreakResponse(**streak_data)
    
    result = api_response(
        data=response.model_dump(),
        message="Lay chuoi ngay lien tuc thanh cong",
    )
    cache.set(cache_key, result, ttl=MOOD_CACHE_TTL)
    return result


@router.get("/ai-summary")
async def get_ai_mood_summary(
    current_user: User = Depends(get_current_user),
    service: MoodService = Depends(get_mood_service),
    db: AsyncSession = Depends(get_db),
):
    """AI-generated weekly mood summary. (Cached 10 min — tốn OpenAI credit)"""
    cache_key = f"moods:{current_user.id}:ai_summary"
    cached_data = cache.get(cache_key)
    if cached_data is not None:
        return cached_data
    
    stats = await service.get_stats(current_user, days=7)
    streak_count = (await service.get_streak(current_user)).get("count", 0)
    week = summarize_week(stats.get("stats", []))

    if not week["days_tracked"]:
        result = api_response(
            data={
                "summary": "Chào bạn! Calmi chưa có đủ dữ liệu cảm xúc của bạn. Hãy check-in mỗi ngày để Calmi có thể hiểu bạn hơn nhé! 💚",
                "emoji": "neutral",
                "trend": "neutral",
                "days_tracked": 0,
            },
            message="AI summary generated",
        )
        cache.set(cache_key, result, ttl=AI_SUMMARY_CACHE_TTL)
        return result

    prompt = f"""Bạn là Calmi, trợ lý tâm lý cho học sinh. Hãy tạo một đoạn nhận xét ngắn (2-3 câu) về cảm xúc tuần qua của học sinh.

Dữ liệu (học sinh tự chọn một trong: Tức giận, Buồn, Bình thường, Vui vẻ, Tuyệt vời):
- Cảm xúc các ngày đã ghi: {week["mood_text"]}
- Điểm trung bình: {week["average"]:.0f}/100 (20 = Tức giận, 40 = Buồn, 60 = Bình thường, 80 = Vui vẻ, 100 = Tuyệt vời)
- Streak check-in: {streak_count} ngày liên tục

Yêu cầu:
- Thân thiện, động viên, không phán xét
- Dùng emoji phù hợp
- Nếu mood thấp: khuyến khích nhẹ nhàng
- Nếu mood cao: chúc mừng và khuyến khích duy trì
- Viết như đang nói chuyện với học sinh"""

    try:
        require_openai_configured()
        ai_summary = await quick_chat_completion(
            messages=[{"role": "user", "content": prompt}],
            max_tokens=150,
        )
    except AIUnavailableError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "AI_UNAVAILABLE")
    except Exception:
        # Do not show a canned sentence as if the AI had read the student's week
        logger.exception("AI mood summary failed for user %s", current_user.id)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "AI_UNAVAILABLE")

    result = api_response(
        data={
            "summary": ai_summary.strip(),
            "emoji": week["trend"],
            "trend": week["trend"],
            "average": week["average"],
            "days_tracked": week["days_tracked"],
            "streak": streak_count,
        },
        message="AI summary generated",
    )
    cache.set(cache_key, result, ttl=AI_SUMMARY_CACHE_TTL)
    return result
