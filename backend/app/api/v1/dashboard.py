"""Dashboards of the portal: a school's manager sees that school, an Admin sees one or all of them."""
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import audit
from app.core.authorization import role_code
from app.core.database import get_db
from app.core.deps import require_roles
from app.models.class_ import Class
from app.models.mood import MoodEntry
from app.models.portal import AcademicYear, Semester
from app.models.role import Role
from app.models.school import School
from app.models.user import StudentProfile, User
from app.schemas.common import api_list_response, api_response
from app.services.export_service import REPORTS, XLSX, build_tables, to_csv, to_xlsx
from app.services.mood_service import VN_TIMEZONE, get_vietnam_date
from app.services.stats_service import Filters, StatsService, make_filters

router = APIRouter(prefix="/dashboard", tags=["Portal - Dashboard"])
Manager = Depends(require_roles("SCHOOL_ADMIN", "SYSTEM_ADMIN"))


async def filters(
    school_id: int | None = Query(None),
    grade: str | None = Query(None, max_length=20),
    class_id: int | None = Query(None, ge=1),
    start: date | None = Query(None, alias="from"),
    end: date | None = Query(None, alias="to"),
    actor: User = Manager,
    db: AsyncSession = Depends(get_db),
) -> Filters:
    result = make_filters(actor, school_id, grade, class_id, start, end)
    if result.school_id is not None and not await db.scalar(select(School.id).where(School.id == result.school_id)):
        raise HTTPException(404, "Trường không tồn tại")
    if class_id and await db.scalar(select(Class.school_id).where(Class.id == class_id)) != result.school_id:
        raise HTTPException(404, "Lớp không tồn tại trong trường này")
    return result


@router.get("/filters")
async def get_filters(school_id: int | None = Query(None), actor: User = Manager, db: AsyncSession = Depends(get_db)):
    """Everything the filter bar can offer to this account."""
    chosen = make_filters(actor, school_id, None, None, None, None).school_id
    stats = StatsService(db)
    is_admin = role_code(actor) == "SYSTEM_ADMIN"
    query = select(School.id, School.name).order_by(School.name, School.id)
    schools = [{"id": r[0], "name": r[1]} for r in await db.execute(
        query if is_admin else query.where(School.id == chosen))]
    school = next((s for s in schools if s["id"] == chosen), None)
    if chosen is not None and school is None:
        raise HTTPException(404, "Trường không tồn tại")
    classes = await stats.classes(chosen) if school else []
    today = get_vietnam_date()
    semesters = await db.execute(select(Semester, AcademicYear.name).join(
        AcademicYear, AcademicYear.id == Semester.academic_year_id).order_by(Semester.starts_on.desc()))
    return api_response(data={
        "school": school,
        **({"schools": schools} if is_admin else {}),
        "grades": list(dict.fromkeys(c["grade"] for c in classes if c["grade"])),
        "classes": classes,
        "semesters": [{"id": s.id, "year": year, "name": s.name, "starts_on": s.starts_on, "ends_on": s.ends_on,
                       "current": s.starts_on <= today <= s.ends_on} for s, year in semesters],
        "min_group_size": await stats.minimum(),
    })


@router.get("/overview")
async def overview(f: Filters = Depends(filters), actor: User = Manager, db: AsyncSession = Depends(get_db)):
    return api_response(data=await StatsService(db).overview(actor, f))


@router.get("/mood/trend")
async def mood_trend(f: Filters = Depends(filters), db: AsyncSession = Depends(get_db)):
    return api_list_response(data=await StatsService(db).trend(f))


@router.get("/mood/breakdown")
async def mood_breakdown(by: Literal["grade", "class", "school"] = Query(...), f: Filters = Depends(filters),
                         actor: User = Manager, db: AsyncSession = Depends(get_db)):
    if by == "school" and role_code(actor) != "SYSTEM_ADMIN":
        raise HTTPException(403, "Chỉ Admin hệ thống được so sánh các trường")
    return api_list_response(data=await StatsService(db).breakdown(f, by))


@router.get("/letters")
async def letters(f: Filters = Depends(filters), actor: User = Manager, db: AsyncSession = Depends(get_db)):
    return api_response(data=await StatsService(db).letters(actor, f))


@router.get("/alerts")
async def alerts(school_id: int | None = Query(None), actor: User = Manager, db: AsyncSession = Depends(get_db)):
    chosen = make_filters(actor, school_id, None, None, None, None).school_id
    return api_list_response(data=await StatsService(db).alerts(actor, chosen))


@router.get("/students")
async def students(
    school_id: int | None = Query(None),
    grade: str | None = Query(None, max_length=20),
    class_id: int | None = Query(None, ge=0, description="0 = not in a class yet"),
    start: date | None = Query(None, alias="from"),
    end: date | None = Query(None, alias="to"),
    q: str | None = Query(None, max_length=100),
    skip: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    actor: User = Manager,
    db: AsyncSession = Depends(get_db),
):
    """Pupils and how often they check in. Which mood they chose is never part of this list."""
    f = make_filters(actor, school_id, None, None, start, end)
    checkins = (select(MoodEntry.user_id, func.count().label("days"), func.max(MoodEntry.mood_date).label("last"))
                .where(MoodEntry.mood_date.between(f.start, f.end)).group_by(MoodEntry.user_id).subquery())
    query = (select(User.id, User.full_name, User.username, StudentProfile.gender, Class.id, Class.name, Class.grade,
                    User.status, func.coalesce(checkins.c.days, 0), checkins.c.last)
             .join(Role, Role.id == User.role_id)
             .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
             .outerjoin(Class, Class.id == StudentProfile.class_id)
             .outerjoin(checkins, checkins.c.user_id == User.id)
             .where(Role.code == "STUDENT", User.deleted_at.is_(None)))
    if f.school_id is not None:
        query = query.where(User.school_id == f.school_id)
    if grade:
        query = query.where(Class.grade == grade)
    if class_id is not None:
        query = query.where(Class.id == class_id if class_id else Class.id.is_(None))
    if q and q.strip():
        query = query.where(or_(User.full_name.icontains(q.strip(), autoescape=True),
                                User.username.icontains(q.strip(), autoescape=True)))
    total = await db.scalar(select(func.count()).select_from(query.with_only_columns(User.id).subquery()))
    rows = await db.execute(query.order_by(Class.grade, Class.name, User.full_name, User.id).offset(skip).limit(limit))
    keys = ("id", "full_name", "username", "gender", "class_id", "class_name", "grade", "status",
            "checkin_days", "last_checkin_on")
    return api_list_response(data=[dict(zip(keys, row)) for row in rows], total=total)


@router.get("/export")
async def export(
    report: Literal["overview", "mood", "classes", "letters"] = Query(...),
    file_format: Literal["xlsx", "csv"] = Query("xlsx", alias="format"),
    f: Filters = Depends(filters),
    actor: User = Manager,
    db: AsyncSession = Depends(get_db),
):
    """The same numbers as on screen, for the same filters and the same permissions."""
    school = await db.scalar(select(School.name).where(School.id == f.school_id)) if f.school_id else "Toàn hệ thống"
    room = await db.scalar(select(Class.name).where(Class.id == f.class_id)) if f.class_id else None
    scope = f"Lớp {room}" if room else f"Khối {f.grade}" if f.grade else "Tất cả"
    period = f"{f.start:%d/%m/%Y} - {f.end:%d/%m/%Y}"
    info = [["Loại báo cáo", REPORTS[report]], ["Trường", school], ["Khối/lớp", scope], ["Thời gian", period],
            ["Người xuất", actor.full_name], ["Lúc", f"{datetime.now(VN_TIMEZONE):%H:%M %d/%m/%Y}"],
            ["Lưu ý", "Số liệu tổng hợp, chỉ để định hướng hỗ trợ học sinh, không dùng để chẩn đoán."]]
    tables = await build_tables(StatsService(db), actor, f, report)
    content = to_xlsx(tables, info) if file_format == "xlsx" else to_csv(tables, info)
    audit(db, actor, "export", REPORTS[report], f"{file_format} | {school} | {scope} | {period}", f.school_id)
    await db.commit()
    return Response(content, media_type=XLSX if file_format == "xlsx" else "text/csv; charset=utf-8", headers={
        "Content-Disposition": f'attachment; filename="calmi-{report}-{f.start}-{f.end}.{file_format}"',
        "Cache-Control": "no-store"})
