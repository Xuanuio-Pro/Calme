"""Shared tenant boundaries. A missing school is never a global permission."""
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.role import Role
from app.models.user import User


def role_code(user: User) -> str:
    return user.role.code if user.role else ""


def require_admin(user: User):
    if role_code(user) not in {"SYSTEM_ADMIN", "SCHOOL_ADMIN"}:
        raise HTTPException(403, "Bạn không có quyền quản trị")


def require_school(user: User, school_id: int | None):
    if role_code(user) == "SYSTEM_ADMIN":
        return
    if user.school_id is None or school_id is None or user.school_id != school_id:
        raise HTTPException(403, "Bạn không được xem dữ liệu ngoài trường mình")


def require_user_access(actor: User, target: User, *, write=False):
    if role_code(actor) == "SYSTEM_ADMIN":
        return
    if not write and actor.id == target.id:
        return
    require_admin(actor)
    require_school(actor, target.school_id)
    if role_code(target) not in {"STUDENT", "TEACHER", "COUNSELOR"}:
        raise HTTPException(403, "Chỉ quản trị hệ thống được quản lý tài khoản quản trị")


async def validate_user_assignment(actor: User, data, db: AsyncSession, existing=None):
    require_admin(actor)
    fields = data.model_dump(exclude_unset=True)
    school_id = fields.get("school_id", existing.school_id if existing else None)
    require_school(actor, school_id)
    rid = fields.get("role_id", existing.role_id if existing else None)
    role = await db.get(Role, rid) if rid else None
    if not role:
        raise HTTPException(422, "Vai trò không hợp lệ")
    if role_code(actor) != "SYSTEM_ADMIN":
        if role.code not in {"STUDENT", "TEACHER", "COUNSELOR"} or "support_org_id" in fields:
            raise HTTPException(403, "Bạn không được cấp quyền quản trị hoặc tổ chức")
    org_id = fields.get("support_org_id", existing.support_org_id if existing else None)
    if role.code == "ORGANIZATION":
        from app.models.support_organization import SupportOrganization
        org = await db.get(SupportOrganization, org_id) if org_id else None
        if not org or not org.is_active:
            raise HTTPException(422, "Tài khoản tổ chức cần liên kết với một tổ chức đang hoạt động")
    elif org_id is not None:
        raise HTTPException(422, "Chỉ vai trò tổ chức được liên kết với tổ chức")
    profile = getattr(data, "student_profile", None)
    if profile and profile.class_id:
        from app.models.class_ import Class
        classroom = await db.get(Class, profile.class_id)
        if not classroom or classroom.school_id != school_id:
            raise HTTPException(422, "Lớp học không thuộc trường đã chọn")
