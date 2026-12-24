"""
News: everyone reads published articles; administrators and counsellors write them.

System admins write for every school, school staff only for their own.
"""
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.authorization import role_code
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.models.news import NewsArticle
from app.models.user import User
from app.schemas.common import api_list_response, api_response

router = APIRouter(prefix="/news", tags=["News"])
Editor = Depends(require_roles("SYSTEM_ADMIN", "SCHOOL_ADMIN", "COUNSELOR"))
Category = Literal["GENERAL", "SAFETY", "BULLYING", "WELLBEING", "ONLINE_SAFETY", "SCHOOL"]


class NewsInput(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    summary: str = Field("", max_length=500)
    content: str = Field(..., min_length=10, max_length=20000, description="Plain text")
    category: Category = "GENERAL"
    emoji: str = Field("📰", min_length=1, max_length=16)
    source: str | None = Field(None, max_length=255)
    status: Literal["DRAFT", "PUBLISHED"] = "DRAFT"

    @field_validator("title", "summary", "content", "emoji", mode="before")
    @classmethod
    def strip(cls, value):
        return value.strip() if isinstance(value, str) else value


def _item(article: NewsArticle, *, full: bool = False) -> dict:
    data = {key: getattr(article, key) for key in (
        "id", "title", "summary", "category", "emoji", "source", "status", "published_at", "updated_at", "school_id")}
    if full:
        data["content"] = article.content
    return data


def _readable(user: User):
    school = NewsArticle.school_id.is_(None)
    if user.school_id is not None:
        school = or_(school, NewsArticle.school_id == user.school_id)
    return and_(NewsArticle.status == "PUBLISHED", school)


def _editable(user: User):
    if role_code(user) == "SYSTEM_ADMIN":
        return NewsArticle.school_id.is_(None)
    if role_code(user) in {"SCHOOL_ADMIN", "COUNSELOR"} and user.school_id is not None:
        return NewsArticle.school_id == user.school_id
    return NewsArticle.id.is_(None)


async def _page(db: AsyncSession, condition, order, skip: int, limit: int) -> dict:
    total = await db.scalar(select(func.count(NewsArticle.id)).where(condition))
    rows = await db.scalars(select(NewsArticle).where(condition).order_by(*order).offset(skip).limit(limit))
    return api_list_response(data=[_item(a) for a in rows], total=total)


@router.get("/")
async def list_news(category: Category | None = None, q: str | None = Query(None, max_length=100),
                    skip: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=50),
                    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    condition = _readable(user)
    if category:
        condition = and_(condition, NewsArticle.category == category)
    if q and q.strip():
        needle = q.strip()
        condition = and_(condition, or_(*(column.icontains(needle, autoescape=True)
                                          for column in (NewsArticle.title, NewsArticle.summary, NewsArticle.content))))
    return await _page(db, condition, (NewsArticle.published_at.desc(), NewsArticle.id.desc()), skip, limit)


@router.get("/manage")
async def list_managed(skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
                       user: User = Editor, db: AsyncSession = Depends(get_db)):
    """Drafts and published articles the current user may edit."""
    return await _page(db, _editable(user), (NewsArticle.updated_at.desc(), NewsArticle.id.desc()), skip, limit)


async def _editable_article(article_id: int, user: User, db: AsyncSession) -> NewsArticle:
    article = await db.scalar(select(NewsArticle).where(NewsArticle.id == article_id, _editable(user)))
    if not article:
        raise HTTPException(404, "Bài viết không tồn tại")
    return article


@router.get("/{article_id}")
async def get_news(article_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    article = await db.scalar(select(NewsArticle).where(
        NewsArticle.id == article_id, or_(_readable(user), _editable(user))))
    if not article:
        raise HTTPException(404, "Bài viết không tồn tại")
    return api_response(data=_item(article, full=True))


@router.post("/", status_code=201)
async def create_news(data: NewsInput, user: User = Editor, db: AsyncSession = Depends(get_db)):
    if role_code(user) != "SYSTEM_ADMIN" and user.school_id is None:
        raise HTTPException(403, "Bạn cần thuộc một trường để đăng bài")
    article = NewsArticle(**data.model_dump(), author_user_id=user.id,
                          school_id=None if role_code(user) == "SYSTEM_ADMIN" else user.school_id,
                          published_at=datetime.now(timezone.utc) if data.status == "PUBLISHED" else None)
    db.add(article)
    await db.commit()
    await db.refresh(article)
    return api_response(data=_item(article, full=True), message="Đã lưu bài viết", status_code=201)


@router.put("/{article_id}")
async def update_news(article_id: int, data: NewsInput, user: User = Editor, db: AsyncSession = Depends(get_db)):
    article = await _editable_article(article_id, user, db)
    for key, value in data.model_dump().items():
        setattr(article, key, value)
    if data.status == "PUBLISHED" and article.published_at is None:
        article.published_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(article)
    return api_response(data=_item(article, full=True), message="Đã lưu bài viết")


@router.delete("/{article_id}")
async def delete_news(article_id: int, user: User = Editor, db: AsyncSession = Depends(get_db)):
    await db.delete(await _editable_article(article_id, user, db))
    await db.commit()
    return api_response(message="Đã xóa bài viết")
