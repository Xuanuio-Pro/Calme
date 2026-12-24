"""Authentication with atomic refresh rotation, revocable access and one-use mail tokens."""
import asyncio
import hashlib
import logging
import secrets
from datetime import datetime, timedelta, timezone
from html import escape
from urllib.parse import urlencode
from sqlalchemy import select, update, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload, joinedload
from sqlalchemy.exc import IntegrityError
from app.core.config import get_settings
from app.core.deps import school_is_open
from app.core.security import create_access_token, create_refresh_token, decode_refresh_token, hash_password, verify_password
from app.models.user import User
from app.models.auth import AuthRefreshToken
from app.models.account_action import AccountActionToken
from app.models.role import Role
from app.schemas.auth import RegisterRequest, TokenResponse, UserInfo
from app.services.email_service import get_email_service
from app.services.school_service import find_school_by_invite

settings = get_settings()
logger = logging.getLogger(__name__)


class AuthServiceError(Exception):
    pass


class InvalidCredentialsError(AuthServiceError):
    pass


class UserNotActiveError(AuthServiceError):
    pass


class InvalidTokenError(AuthServiceError):
    pass


class UserExistsError(AuthServiceError):
    pass


class EmailUnavailableError(AuthServiceError):
    pass


def utcnow():
    return datetime.now(timezone.utc)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def user_info(user):
    return UserInfo(id=user.id, full_name=user.full_name, email=user.email,
                    username=user.username, role=user.role.code, school_id=user.school_id,
                    is_email_verified=user.is_email_verified)


async def revoke_user_sessions(db, user_id):
    await db.execute(update(AuthRefreshToken).where(AuthRefreshToken.user_id == user_id)
                     .values(is_revoked=True, revoked_at=utcnow()))


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session

    def user_query(self):
        return select(User).options(raiseload("*"), joinedload(User.role))

    async def register_student(self, data: RegisterRequest, user_agent=None, ip_address=None):
        # Public signup must not self-assign membership of a school.
        if data.school_id is not None:
            raise UserExistsError("Vui lòng dùng mã trường do nhà trường cung cấp")
        school = None
        if data.invite_code and data.invite_code.strip():
            school = await find_school_by_invite(self.session, data.invite_code)
            if school is None:
                raise UserExistsError("Mã trường không đúng. Bạn có thể để trống và tham gia trường sau.")
        role = (await self.session.execute(select(Role).where(Role.code == "STUDENT"))).scalar_one()
        user = User(username=data.username, email=str(data.email).lower(),
                    full_name=data.full_name, phone=data.phone, role_id=role.id,
                    school_id=school.id if school else None,
                    password_hash=await asyncio.to_thread(hash_password, data.password), status="ACTIVE")
        self.session.add(user)
        try:
            await self.session.commit()
        except IntegrityError:
            await self.session.rollback()
            raise UserExistsError("Tên đăng nhập, email hoặc số điện thoại đã được sử dụng")
        user = (await self.session.execute(self.user_query().where(User.id == user.id))).scalar_one()
        if settings.EMAIL_ENABLED:
            await self.request_account_email(user.email, "verify")
        if settings.REQUIRE_EMAIL_VERIFICATION:
            return TokenResponse(access_token="", refresh_token="", expires_in=0,
                                 user=user_info(user), email_verification_required=True)
        return await self._issue_session(user, user_agent, ip_address)

    async def _issue_session(self, user, user_agent=None, ip_address=None):
        refresh, sid, expires = create_refresh_token()
        self.session.add(AuthRefreshToken(user_id=user.id, jti=sid, expires_at=expires,
                                         user_agent=(user_agent or "")[:500] or None,
                                         ip_address=ip_address, is_revoked=False))
        access = create_access_token({"sub": str(user.id), "sid": sid})
        info = user_info(user)
        await self.session.commit()
        return TokenResponse(access_token=access, refresh_token=refresh,
                             expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60, user=info)

    async def login(self, identifier, password, user_agent=None, ip_address=None):
        user = (await self.session.execute(self.user_query().where(
            (User.username == identifier) | (func.lower(User.email) == identifier.lower()),
            User.deleted_at.is_(None)).with_for_update(of=User))).scalar_one_or_none()
        if not user or not user.password_hash or not await asyncio.to_thread(verify_password, password, user.password_hash):
            raise InvalidCredentialsError("Sai tên đăng nhập hoặc mật khẩu")
        if user.status != "ACTIVE":
            raise UserNotActiveError("Tài khoản đã bị khóa")
        if not await self.session.scalar(select(User.id).where(User.id == user.id, school_is_open())):
            raise UserNotActiveError("Trường của bạn đang tạm ngừng sử dụng Calmi")
        if settings.REQUIRE_EMAIL_VERIFICATION and not user.is_email_verified:
            raise UserNotActiveError("Vui lòng xác thực email trước khi đăng nhập")
        user.last_login_at = utcnow()
        return await self._issue_session(user, user_agent, ip_address)

    async def refresh_token(self, refresh_token, user_agent=None, ip_address=None):
        payload = decode_refresh_token(refresh_token)
        sid = payload.get("jti") if payload else None
        if not isinstance(sid, str):
            raise InvalidTokenError("Refresh token khong hop le")
        uid = (await self.session.execute(select(AuthRefreshToken.user_id).where(
            AuthRefreshToken.jti == sid))).scalar_one_or_none()
        if uid is None:
            raise InvalidTokenError("Refresh token khong hop le")
        # All sensitive mutations lock the user before changing session rows.
        user = (await self.session.execute(self.user_query().where(
            User.id == uid, User.status == "ACTIVE", User.deleted_at.is_(None), school_is_open()
        ).with_for_update(of=User))).scalar_one_or_none()
        if not user or (settings.REQUIRE_EMAIL_VERIFICATION and not user.is_email_verified):
            raise InvalidTokenError("Tai khoan khong the lam moi phien")
        consumed = (await self.session.execute(update(AuthRefreshToken).where(
            AuthRefreshToken.jti == sid, AuthRefreshToken.is_revoked.is_(False),
            AuthRefreshToken.expires_at > func.now()
        ).values(is_revoked=True, revoked_at=utcnow()).returning(AuthRefreshToken.id))).scalar_one_or_none()
        if consumed is None:
            raise InvalidTokenError("Refresh token da het han hoac da su dung")
        return await self._issue_session(user, user_agent, ip_address)

    async def logout(self, refresh_token, logout_all=False):
        payload = decode_refresh_token(refresh_token)
        sid = payload.get("jti") if payload else None
        if not isinstance(sid, str):
            return False
        uid = (await self.session.execute(select(AuthRefreshToken.user_id).where(
            AuthRefreshToken.jti == sid, AuthRefreshToken.is_revoked.is_(False),
            AuthRefreshToken.expires_at > func.now()))).scalar_one_or_none()
        if uid is None:
            return False
        await self.session.execute(select(User.id).where(User.id == uid).with_for_update())
        active = await self.session.scalar(select(AuthRefreshToken.id).where(
            AuthRefreshToken.jti == sid, AuthRefreshToken.is_revoked.is_(False), AuthRefreshToken.expires_at > func.now()))
        if active is None:
            return False
        condition = AuthRefreshToken.user_id == uid if logout_all else AuthRefreshToken.jti == sid
        await self.session.execute(update(AuthRefreshToken).where(condition).values(is_revoked=True, revoked_at=utcnow()))
        await self.session.commit()
        return True

    async def change_password(self, user, current_password, new_password, logout_other_devices=True):
        locked = (await self.session.execute(self.user_query().where(User.id == user.id)
                  .with_for_update(of=User).execution_options(populate_existing=True))).scalar_one()
        if not locked.password_hash or not await asyncio.to_thread(verify_password, current_password, locked.password_hash):
            raise InvalidCredentialsError("Mật khẩu hiện tại không đúng")
        locked.password_hash = await asyncio.to_thread(hash_password, new_password)
        # Every password change invalidates all sessions, including the current one.
        await revoke_user_sessions(self.session, locked.id)
        await self.session.execute(update(AccountActionToken).where(AccountActionToken.user_id == locked.id)
                                   .values(used_at=utcnow()))
        await self.session.commit()
        return True

    async def request_account_email(self, email, purpose):
        if not settings.EMAIL_ENABLED or not settings.RESEND_API_KEY:
            raise EmailUnavailableError("Máy chủ chưa cấu hình gửi email. Hãy nhờ quản trị trường đặt lại mật khẩu.")
        user = (await self.session.execute(self.user_query().where(
            func.lower(User.email) == email.lower(), User.status == "ACTIVE", User.deleted_at.is_(None)
        ).with_for_update(of=User))).scalar_one_or_none()
        if not user or (purpose == "verify" and user.is_email_verified):
            return
        recent = (await self.session.execute(select(AccountActionToken.id).where(
            AccountActionToken.user_id == user.id, AccountActionToken.purpose == purpose,
            AccountActionToken.created_at > utcnow() - timedelta(seconds=settings.AUTH_EMAIL_COOLDOWN_SECONDS)
        ).limit(1))).scalar_one_or_none()
        if recent:
            return
        await self.session.execute(update(AccountActionToken).where(
            AccountActionToken.user_id == user.id, AccountActionToken.purpose == purpose
        ).values(used_at=utcnow()))
        raw = secrets.token_urlsafe(32)
        hours = settings.PASSWORD_RESET_EXPIRE_HOURS if purpose == "reset" else settings.EMAIL_VERIFY_EXPIRE_HOURS
        record = AccountActionToken(user_id=user.id, email=user.email, purpose=purpose,
                                    token_hash=token_digest(raw), expires_at=utcnow() + timedelta(hours=hours))
        self.session.add(record)
        await self.session.commit()
        # Fragment is not sent to the web server in access logs.
        link = settings.PUBLIC_WEB_URL.rstrip("/") + "/#" + urlencode({"auth": purpose, "token": raw})
        subject = "Đặt lại mật khẩu Calmi" if purpose == "reset" else "Xác thực email Calmi"
        html = f'<p>{subject}</p><p><a href="{escape(link, quote=True)}">Tiếp tục</a></p><p>Liên kết hết hạn sau {hours} giờ. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>'
        try:
            result = await asyncio.to_thread(get_email_service().send, user.email, subject, html)
            if not result or not result.get("id"):
                raise RuntimeError("Email delivery not accepted")
        except Exception:
            # Do not log raw token, URL, recipient or provider error bodies.
            logger.error("Account email delivery failed; check provider configuration")
            await self.session.execute(update(AccountActionToken).where(
                AccountActionToken.id == record.id).values(used_at=utcnow()))
            await self.session.commit()

    async def forgot_password(self, email):
        await self.request_account_email(email, "reset")

    async def consume_account_token(self, token, purpose, new_password=None):
        digest = token_digest(token)
        uid = (await self.session.execute(select(AccountActionToken.user_id).where(
            AccountActionToken.token_hash == digest, AccountActionToken.purpose == purpose))).scalar_one_or_none()
        if uid is None:
            raise InvalidTokenError("Lien ket khong hop le hoac da het han")
        user = (await self.session.execute(self.user_query().where(
            User.id == uid, User.status == "ACTIVE", User.deleted_at.is_(None)
        ).with_for_update(of=User))).scalar_one_or_none()
        if not user:
            raise InvalidTokenError("Lien ket khong hop le hoac da het han")
        record = (await self.session.execute(select(AccountActionToken).where(
            AccountActionToken.token_hash == digest, AccountActionToken.purpose == purpose,
            AccountActionToken.used_at.is_(None), AccountActionToken.expires_at > func.now(),
            AccountActionToken.email == user.email
        ).with_for_update())).scalar_one_or_none()
        if not record:
            raise InvalidTokenError("Lien ket khong hop le hoac da het han")
        record.used_at = utcnow()
        if purpose == "reset":
            user.password_hash = await asyncio.to_thread(hash_password, new_password)
            await revoke_user_sessions(self.session, uid)
            await self.session.execute(update(AccountActionToken).where(
                AccountActionToken.user_id == uid, AccountActionToken.purpose == "reset"
            ).values(used_at=utcnow()))
        else:
            user.is_email_verified = True
        await self.session.commit()
        return True

    async def reset_password(self, token, new_password):
        return await self.consume_account_token(token, "reset", new_password)

    async def verify_email(self, token):
        return await self.consume_account_token(token, "verify")
