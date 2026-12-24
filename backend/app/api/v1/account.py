"""
What people do with their own account: profile, joining a school, deleting their data.
"""
import asyncio
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload

from app.core.authorization import role_code
from app.core.cache import cache
from app.core.database import get_db
from app.core.deps import get_current_user, require_roles
from app.core.rate_limit import limiter
from app.core.security import verify_password
from app.models.chat import ChatSession
from app.models.class_ import Class
from app.models.mood import MoodEntry
from app.models.reports import Report
from app.models.school import School
from app.models.support_organization import SupportOrganization
from app.models.user import StudentProfile, TeacherProfile, User
from app.schemas.common import api_response
from app.services.school_service import find_school_by_invite

router = APIRouter(prefix="/me", tags=["My account"])
Student = Depends(require_roles("STUDENT"))
# Accounts that belong to a school without running it.
Member = Depends(require_roles("STUDENT", "TEACHER", "COUNSELOR"))


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=100)
    phone: str | None = Field(None, max_length=20, pattern=r"^[0-9+ ().-]*$")
    date_of_birth: date | None = None
    gender: str | None = Field(None, max_length=20)
    class_id: int | None = None
    guardian_name: str | None = Field(None, max_length=255)
    guardian_phone: str | None = Field(None, max_length=20, pattern=r"^[0-9+ ().-]*$")

    @field_validator("full_name", "phone", "gender", "guardian_name", "guardian_phone")
    @classmethod
    def blank_is_none(cls, value):
        return (value.strip() or None) if value is not None else None


class JoinSchool(BaseModel):
    invite_code: str = Field(..., min_length=4, max_length=32)


class DeleteAccount(BaseModel):
    password: str = Field(..., min_length=1, max_length=72)


async def _profile(db: AsyncSession, user: User) -> dict:
    school = await db.scalar(select(School).options(raiseload("*")).where(School.id == user.school_id)) \
        if user.school_id else None
    org = await db.scalar(select(SupportOrganization.name).where(SupportOrganization.id == user.support_org_id)) \
        if user.support_org_id else None
    student = (await db.execute(
        select(StudentProfile.date_of_birth, StudentProfile.gender, StudentProfile.guardian_name,
               StudentProfile.guardian_phone, Class.id, Class.name)
        .outerjoin(Class, Class.id == StudentProfile.class_id)
        .where(StudentProfile.user_id == user.id))).first()
    position = await db.scalar(select(TeacherProfile.position).where(TeacherProfile.user_id == user.id))
    return {
        "id": user.id,
        "full_name": user.full_name,
        "username": user.username,
        "email": user.email,
        "phone": user.phone,
        "role": role_code(user),
        "is_email_verified": user.is_email_verified,
        "created_at": user.created_at,
        "school": {"id": school.id, "name": school.name} if school else None,
        "class": {"id": student[4], "name": student[5]} if student and student[4] else None,
        "organization": org,
        "position": position,
        "date_of_birth": student[0] if student else None,
        "gender": student[1] if student else None,
        "guardian_name": student[2] if student else None,
        "guardian_phone": student[3] if student else None,
    }


@router.get("/profile")
async def get_profile(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return api_response(data=await _profile(db, user))


@router.put("/profile")
async def update_profile(data: ProfileUpdate, user: User = Depends(get_current_user),
                         db: AsyncSession = Depends(get_db)):
    values = data.model_dump(exclude_unset=True)
    if "full_name" in values and not values["full_name"]:
        raise HTTPException(422, "Họ tên không được để trống")
    account = {key: values.pop(key) for key in ("full_name", "phone") if key in values}
    if values and role_code(user) != "STUDENT":
        raise HTTPException(422, "Chỉ học sinh có các thông tin này")
    if values.get("date_of_birth") and not date(1900, 1, 1) <= values["date_of_birth"] <= date.today():
        raise HTTPException(422, "Ngày sinh không hợp lệ")
    if values.get("class_id") is not None:
        school_id = await db.scalar(select(Class.school_id).where(Class.id == values["class_id"]))
        if school_id is None or school_id != user.school_id:
            raise HTTPException(422, "Lớp học không thuộc trường của bạn")
    try:
        for key, value in account.items():
            setattr(user, key, value)
        if values:
            profile = await db.scalar(select(StudentProfile).options(raiseload("*"))
                                      .where(StudentProfile.user_id == user.id))
            if profile is None:
                profile = StudentProfile(user_id=user.id)
                db.add(profile)
            for key, value in values.items():
                setattr(profile, key, value)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(400, "Số điện thoại đã được tài khoản khác sử dụng")
    await db.refresh(user, ["full_name", "phone"])
    return api_response(data=await _profile(db, user), message="Đã cập nhật hồ sơ")


@router.post("/school")
async def join_school(data: JoinSchool, user: User = Member, db: AsyncSession = Depends(get_db)):
    limiter.hit(f"join:{user.id}", 10, 3600)
    if user.school_id is not None:
        raise HTTPException(400, "Bạn đã thuộc một trường. Hãy rời trường hiện tại trước.")
    school = await find_school_by_invite(db, data.invite_code)
    if school is None:
        raise HTTPException(404, "Mã trường không đúng hoặc đã được thay đổi")
    user.school_id = school.id
    await db.commit()
    return api_response(data=await _profile(db, user), message=f"Bạn đã tham gia {school.name}")


@router.delete("/school")
async def leave_school(user: User = Member, db: AsyncSession = Depends(get_db)):
    if user.school_id is None:
        raise HTTPException(400, "Bạn chưa thuộc trường nào")
    user.school_id = None
    await db.execute(update(StudentProfile).where(StudentProfile.user_id == user.id).values(class_id=None))
    await db.execute(update(Class).where(Class.homeroom_teacher_id == user.id).values(homeroom_teacher_id=None))
    await db.commit()
    return api_response(data=await _profile(db, user), message="Bạn đã rời trường")


@router.get("/data-summary")
async def data_summary(user: User = Student, db: AsyncSession = Depends(get_db)):
    """What is stored about the student, for the privacy page."""
    async def count(model, column):
        return await db.scalar(select(func.count()).select_from(model).where(column == user.id)) or 0
    return api_response(data={
        "chat_sessions": await count(ChatSession, ChatSession.user_id),
        "moods": await count(MoodEntry, MoodEntry.user_id),
        "reports": await count(Report, Report.reporter_user_id),
    })


@router.delete("/chat-history")
async def delete_chat_history(user: User = Student, db: AsyncSession = Depends(get_db)):
    result = await db.execute(delete(ChatSession).where(ChatSession.user_id == user.id))
    await db.commit()
    return api_response(data={"deleted": result.rowcount}, message="Đã xóa lịch sử trò chuyện")


@router.delete("/moods")
async def delete_moods(user: User = Student, db: AsyncSession = Depends(get_db)):
    result = await db.execute(delete(MoodEntry).where(MoodEntry.user_id == user.id))
    await db.commit()
    cache.delete_pattern(f"moods:{user.id}:*")
    return api_response(data={"deleted": result.rowcount}, message="Đã xóa nhật ký cảm xúc")


@router.post("/delete")
async def delete_account(data: DeleteAccount, user: User = Member, db: AsyncSession = Depends(get_db)):
    """Erase the account and everything tied to it. Reports stay, without the reporter."""
    key = f"delete:{user.id}"
    limiter.check(key, 5, 900)
    if not user.password_hash or not await asyncio.to_thread(verify_password, data.password, user.password_hash):
        limiter.add(key, 900)
        raise HTTPException(400, "Mật khẩu không đúng")
    user_id = user.id
    await db.execute(update(Report).where(Report.reporter_user_id == user_id).values(is_anonymous=True))
    # Database foreign keys remove chats, moods, progress, notifications and sessions.
    await db.execute(delete(User).where(User.id == user_id))
    await db.commit()
    for prefix in ("moods", "edu:daily", "quiz"):
        cache.delete_pattern(f"{prefix}:{user_id}*")
    return api_response(message="Tài khoản đã được xóa")
