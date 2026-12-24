"""Live identity and session checks shared by every protected transport."""
from typing import Annotated
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload, joinedload
from app.core.database import get_db
from app.core.security import decode_access_token
from app.models.auth import AuthRefreshToken
from app.models.school import School
from app.models.user import User

security = HTTPBearer(auto_error=False)


def school_is_open():
    """SQL condition on User: not in a school, or in one an Admin has not locked."""
    return or_(User.school_id.is_(None),
               select(School.id).where(School.id == User.school_id, School.status == "ACTIVE").exists())


async def authenticate_token(token: str, db: AsyncSession) -> User:
    payload = decode_access_token(token)
    try:
        uid = int(payload["sub"]) if payload else 0
        sid = payload.get("sid") if payload else None
    except (ValueError, TypeError, KeyError):
        uid, sid = 0, None
    if not uid or not isinstance(sid, str):
        raise HTTPException(401, "Phiên đăng nhập không hợp lệ", headers={"WWW-Authenticate": "Bearer"})
    # One bounded query; no ORM-user cache and no recursive eager-loading graph.
    query = (select(User).join(AuthRefreshToken, AuthRefreshToken.user_id == User.id)
             .options(raiseload("*"), joinedload(User.role))
             .where(User.id == uid, User.status == "ACTIVE", User.deleted_at.is_(None), school_is_open(),
                    AuthRefreshToken.jti == sid, AuthRefreshToken.is_revoked.is_(False),
                    AuthRefreshToken.expires_at > func.now()))
    user = (await db.execute(query)).scalar_one_or_none()
    if user is None:
        raise HTTPException(401, "Phiên đã hết hạn hoặc tài khoản bị khóa",
                            headers={"WWW-Authenticate": "Bearer"})
    return user


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(security)],
    db: AsyncSession = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(401, "Bạn cần đăng nhập", headers={"WWW-Authenticate": "Bearer"})
    return await authenticate_token(credentials.credentials, db)


get_current_active_user = get_current_user


def require_roles(*allowed_roles: str):
    async def check(current_user: Annotated[User, Depends(get_current_user)]) -> User:
        if not current_user.role or current_user.role.code not in allowed_roles:
            raise HTTPException(403, "Bạn không có quyền truy cập")
        return current_user
    return check


CurrentUser = Annotated[User, Depends(get_current_user)]
CurrentActiveUser = CurrentUser
