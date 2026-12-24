"""System-wide administration: numbers, settings, school years, incident types and the audit log."""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.reports import forget_incident_types
from app.core.audit import ACTION_LABELS, audit
from app.core.config import get_settings
from app.core.database import get_db
from app.core.deps import require_roles
from app.core.openai_client import resolve_chat_provider
from app.core.portal_settings import DEFINITIONS, describe, load_settings, save_settings
from app.models.portal import AcademicYear, AuditLog, Semester
from app.models.reports import IncidentType
from app.models.role import Role
from app.models.user import User
from app.schemas.common import api_list_response, api_response
from app.services.stats_service import make_filters

router = APIRouter(prefix="/admin", tags=["Portal - Admin"])
Admin = Depends(require_roles("SYSTEM_ADMIN"))


class SettingsUpdate(BaseModel):
    values: dict[str, bool | int] = Field(..., min_length=1)


class SemesterInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)
    starts_on: date
    ends_on: date


class YearInput(BaseModel):
    name: str = Field(..., min_length=4, max_length=50)
    semesters: list[SemesterInput] = Field(..., min_length=1, max_length=6)

    @model_validator(mode="after")
    def in_order(self):
        self.semesters.sort(key=lambda s: s.starts_on)
        for item in self.semesters:
            if item.ends_on < item.starts_on:
                raise ValueError(f"{item.name}: ngày kết thúc phải sau ngày bắt đầu")
        for earlier, later in zip(self.semesters, self.semesters[1:]):
            if later.starts_on <= earlier.ends_on:
                raise ValueError(f"{earlier.name} và {later.name} bị trùng ngày")
        return self


class TypeCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)


class TypeUpdate(TypeCreate):
    is_active: bool


@router.get("/overview")
async def overview(start: date | None = Query(None, alias="from"), end: date | None = Query(None, alias="to"),
                   actor: User = Admin, db: AsyncSession = Depends(get_db)):
    f = make_filters(actor, None, None, None, start, end)
    row = (await db.execute(text("""
        SELECT (SELECT count(*) FROM schools) AS schools,
               (SELECT count(*) FROM schools WHERE status = 'ACTIVE') AS active_schools,
               count(*) FILTER (WHERE r.code IN ('TEACHER', 'COUNSELOR', 'SCHOOL_ADMIN')) AS teachers,
               count(*) FILTER (WHERE r.code = 'STUDENT') AS students,
               count(*) FILTER (WHERE (u.last_login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN :start AND :end
                   OR EXISTS (SELECT 1 FROM mood_entries m WHERE m.user_id = u.id
                              AND m.mood_date BETWEEN :start AND :end)) AS active_users
        FROM users u JOIN roles r ON r.id = u.role_id WHERE u.deleted_at IS NULL AND u.status = 'ACTIVE'
    """), {"start": f.start, "end": f.end})).mappings().one()
    settings = get_settings()
    provider = resolve_chat_provider()
    model = {"openai": settings.OPENAI_MODEL, "gemini": settings.GEMINI_MODEL, "custom": settings.CUSTOM_AI_MODEL}
    return api_response(data={
        **row,
        "ai": {"configured": provider is not None, "provider": provider, "model": model.get(provider)},
        "email": {"enabled": settings.EMAIL_ENABLED},
    })


# ------------------------------------------------------------------ settings

@router.get("/settings")
async def get_portal_settings(actor: User = Admin, db: AsyncSession = Depends(get_db)):
    return api_list_response(data=describe(await load_settings(db)))


@router.put("/settings")
async def update_portal_settings(data: SettingsUpdate, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    before = await load_settings(db)
    try:
        await save_settings(db, data.values)
    except ValueError as error:
        raise HTTPException(422, str(error))
    changes = [f"{DEFINITIONS[key].label}: {before[key]} → {value}" for key, value in data.values.items()
               if before[key] != value]
    if changes:
        audit(db, actor, "settings.update", detail="; ".join(changes))
    await db.commit()
    return api_list_response(data=describe(await load_settings(db)), message="Đã lưu cấu hình")


# ------------------------------------------------------------------ school years

def _year(year: AcademicYear) -> dict:
    return {"id": year.id, "name": year.name, "semesters": [
        {"id": s.id, "name": s.name, "starts_on": s.starts_on, "ends_on": s.ends_on} for s in year.semesters]}


async def _save_year(db: AsyncSession, actor: User, year: AcademicYear, data: YearInput) -> dict:
    year.name = data.name.strip()
    year.semesters = [Semester(**item.model_dump()) for item in data.semesters]
    audit(db, actor, "academic_year.save", year.name)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(400, "Năm học này đã có")
    return _year(year)


async def _find_year(db: AsyncSession, year_id: int) -> AcademicYear:
    year = await db.get(AcademicYear, year_id)
    if year is None:
        raise HTTPException(404, "Năm học không tồn tại")
    return year


@router.get("/academic-years")
async def list_years(actor: User = Admin, db: AsyncSession = Depends(get_db)):
    years = await db.scalars(select(AcademicYear).order_by(AcademicYear.name.desc()))
    return api_list_response(data=[_year(y) for y in years])


@router.post("/academic-years", status_code=201)
async def create_year(data: YearInput, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    year = AcademicYear(semesters=[])
    db.add(year)
    return api_response(data=await _save_year(db, actor, year, data), message="Đã tạo năm học", status_code=201)


@router.put("/academic-years/{year_id}")
async def update_year(year_id: int, data: YearInput, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    year = await _find_year(db, year_id)
    return api_response(data=await _save_year(db, actor, year, data), message="Đã lưu năm học")


@router.delete("/academic-years/{year_id}")
async def delete_year(year_id: int, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    year = await _find_year(db, year_id)
    audit(db, actor, "academic_year.delete", year.name)
    await db.delete(year)
    await db.commit()
    return api_response(message="Đã xóa năm học")


# ------------------------------------------------------------------ incident types

def _type(item: IncidentType) -> dict:
    return {"id": item.id, "code": item.code, "name": item.name, "is_active": item.is_active}


@router.get("/incident-types")
async def list_types(actor: User = Admin, db: AsyncSession = Depends(get_db)):
    types = await db.scalars(select(IncidentType).order_by(IncidentType.is_active.desc(), IncidentType.id))
    return api_list_response(data=[_type(t) for t in types])


@router.post("/incident-types", status_code=201)
async def create_type(data: TypeCreate, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    # The code only has to be unique and stable; people see the name.
    number = await db.scalar(select(func.coalesce(func.max(IncidentType.id), 0))) + 1
    item = IncidentType(code=f"CUSTOM_{number}", name=data.name.strip(), is_active=True)
    db.add(item)
    audit(db, actor, "incident_type.save", item.name, "Thêm mới")
    await db.commit()
    forget_incident_types()
    return api_response(data=_type(item), message="Đã thêm loại sự việc", status_code=201)


@router.put("/incident-types/{type_id}")
async def update_type(type_id: int, data: TypeUpdate, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    item = await db.get(IncidentType, type_id)
    if item is None:
        raise HTTPException(404, "Loại sự việc không tồn tại")
    if not data.is_active and item.is_active and await db.scalar(
            select(func.count(IncidentType.id)).where(IncidentType.is_active.is_(True))) == 1:
        raise HTTPException(400, "Cần giữ ít nhất một loại sự việc để học sinh gửi thư")
    item.name, item.is_active = data.name.strip(), data.is_active
    audit(db, actor, "incident_type.save", item.name, "Đang dùng" if item.is_active else "Ngừng dùng")
    await db.commit()
    forget_incident_types()
    return api_response(data=_type(item), message="Đã lưu loại sự việc")


# ------------------------------------------------------------------ audit log

@router.get("/audit-logs")
async def list_audit(action: str | None = Query(None, max_length=50), skip: int = Query(0, ge=0),
                     limit: int = Query(50, ge=1, le=100), actor: User = Admin, db: AsyncSession = Depends(get_db)):
    conditions = [AuditLog.action == action] if action else []
    total = await db.scalar(select(func.count(AuditLog.id)).where(*conditions))
    rows = await db.execute(
        select(AuditLog.id, AuditLog.at, AuditLog.action, AuditLog.target, AuditLog.detail, User.full_name, Role.code)
        .outerjoin(User, User.id == AuditLog.actor_user_id).outerjoin(Role, Role.id == User.role_id)
        .where(*conditions).order_by(AuditLog.id.desc()).offset(skip).limit(limit))
    return api_list_response(total=total, data=[
        {"id": r[0], "at": r[1], "action": r[2], "label": ACTION_LABELS.get(r[2], r[2]), "target": r[3],
         "detail": r[4], "actor": r[5], "role": r[6]} for r in rows])
