"""User changes and session revocation commit together."""
import asyncio
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import raiseload, joinedload
from app.core.security import hash_password
from app.models.user import User, StudentProfile, TeacherProfile
from app.models.account_action import AccountActionToken
from app.models.role import Role
from app.models.class_ import Class
from app.repositories.user_repository import UserRepository
from app.schemas.user import UserCreate, UserUpdate
from app.services.auth_service import revoke_user_sessions, utcnow


class UserService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.user_repo = UserRepository(session)

    async def get_user(self, user_id):
        return await self.user_repo.get_by_id_with_profiles(user_id)

    async def create_user_with_profile(self, data: UserCreate):
        values = data.model_dump(exclude={"password", "student_profile", "teacher_profile"})
        if values.get("email"):
            values["email"] = str(values["email"]).lower()
        user = User(**values, password_hash=await asyncio.to_thread(hash_password, data.password))
        try:
            self.session.add(user)
            await self.session.flush()
            role = await self.session.get(Role, data.role_id)
            if role.code == "STUDENT" and data.student_profile:
                self.session.add(StudentProfile(user_id=user.id, **data.student_profile.model_dump()))
            elif role.code in {"TEACHER", "COUNSELOR"} and data.teacher_profile:
                self.session.add(TeacherProfile(user_id=user.id, **data.teacher_profile.model_dump()))
            await self.session.commit()
        except IntegrityError:
            await self.session.rollback()
            raise ValueError("Tên đăng nhập hoặc email đã tồn tại, hoặc dữ liệu liên kết không hợp lệ")
        return await self.get_user(user.id)

    async def update_user(self, user_id: int, data: UserUpdate):
        user = await self.session.scalar(select(User).options(raiseload("*"), joinedload(User.role))
            .where(User.id == user_id, User.deleted_at.is_(None)).with_for_update(of=User)
            .execution_options(populate_existing=True))
        if not user:
            return None
        values = data.model_dump(exclude_unset=True, exclude={"password"})
        if values.get("email"):
            values["email"] = str(values["email"]).lower()
        if "email" in values and values["email"] != user.email:
            values["is_email_verified"] = False
        if data.password:
            values["password_hash"] = await asyncio.to_thread(hash_password, data.password)
        sensitive = {"password_hash", "role_id", "school_id", "support_org_id", "status", "email"}
        if sensitive.intersection(values):
            await revoke_user_sessions(self.session, user_id)
            await self.session.execute(update(AccountActionToken).where(
                AccountActionToken.user_id == user_id, AccountActionToken.used_at.is_(None)
            ).values(used_at=utcnow()))
        # A student's old class must not survive a school reassignment.
        if "school_id" in values and values["school_id"] != user.school_id:
            await self.session.execute(update(StudentProfile).where(StudentProfile.user_id == user_id).values(class_id=None))
        if "school_id" in values or "role_id" in values or values.get("status") in {"INACTIVE", "SUSPENDED"}:
            await self.session.execute(update(Class).where(Class.homeroom_teacher_id == user_id).values(homeroom_teacher_id=None))
        for name, value in values.items():
            setattr(user, name, value)
        try:
            await self.session.commit()
        except IntegrityError:
            await self.session.rollback()
            raise ValueError("Tên đăng nhập hoặc email đã tồn tại, hoặc dữ liệu liên kết không hợp lệ")
        return await self.get_user(user_id)

    async def list_users_by_school(self, school_id, role_id=None, skip=0, limit=100):
        return await self.user_repo.list_by_school_and_role(school_id, role_id, skip, limit)

    async def delete_user(self, user_id):
        user = await self.session.scalar(select(User).options(raiseload("*"))
            .where(User.id == user_id, User.deleted_at.is_(None)).with_for_update())
        if not user:
            return False
        user.deleted_at = utcnow()
        user.status = "DELETED"
        await revoke_user_sessions(self.session, user_id)
        await self.session.execute(update(AccountActionToken).where(
            AccountActionToken.user_id == user_id, AccountActionToken.used_at.is_(None)
        ).values(used_at=utcnow()))
        await self.session.commit()
        return True
