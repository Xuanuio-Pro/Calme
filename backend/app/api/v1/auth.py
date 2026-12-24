"""
Router cho Auth - API endpoints xac thuc nguoi dung.
"""
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.rate_limit import client_ip, limiter
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
    VerifyEmailRequest,
)
from app.schemas.common import api_error, api_response
from app.services.auth_service import (
    AuthService,
    EmailUnavailableError,
    InvalidCredentialsError,
    InvalidTokenError,
    UserExistsError,
    UserNotActiveError,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def get_auth_service(db: AsyncSession = Depends(get_db)) -> AuthService:
    """Dependency injection cho AuthService."""
    return AuthService(db)


def get_client_info(request: Request) -> tuple[str | None, str | None]:
    """Lay thong tin client tu request."""
    user_agent = request.headers.get("user-agent")

    # Trust the ASGI server's configured proxy policy, never arbitrary forwarded headers.
    ip_address = request.client.host if request.client else None

    return user_agent, ip_address


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(
    data: RegisterRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
):
    """
    Dang ky tai khoan student moi.

    - **username**: Ten dang nhap (3-50 ky tu)
    - **email**: Email
    - **password**: Mat khau (toi thieu 6 ky tu)
    - **full_name**: Ho va ten
    - **phone**: So dien thoai (tuy chon)
    - **school_id**: ID truong hoc (tuy chon)

    Sau dang ky se tu dong dang nhap va tra ve tokens.
    """
    user_agent, ip_address = get_client_info(request)
    # Generous: a whole class may register from one school network.
    limiter.hit(f"register:{client_ip(request)}", 100, 3600)

    try:
        token_response = await service.register_student(
            data=data,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        return api_response(
            data=token_response.model_dump(),
            message="Đăng ký thành công",
            status_code=201,
        )
    except UserExistsError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.post("/login")
async def login(
    data: LoginRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
):
    """
    Dang nhap nguoi dung.

    - **identifier**: Username hoac email
    - **password**: Mat khau

    Tra ve access token (JWT) va refresh token.
    """
    user_agent, ip_address = get_client_info(request)
    # Only failures count, so a shared school network is not locked out by normal use.
    attempts = f"login:{client_ip(request)}:{data.identifier.strip().lower()}"
    limiter.check(attempts, 10, 900)

    try:
        token_response = await service.login(
            identifier=data.identifier,
            password=data.password,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        return api_response(
            data=token_response.model_dump(),
            message="Đăng nhập thành công",
        )
    except InvalidCredentialsError as e:
        limiter.add(attempts, 900)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=api_error(str(e), 401),
        )
    except UserNotActiveError as e:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=api_error(str(e), 403),
        )


@router.get("/me")
async def get_current_user_info(
    current_user: User = Depends(get_current_user),
):
    """
    Lay thong tin user hien tai.

    Yeu cau dang nhap (access token).
    Tra ve thong tin day du cua user.
    """
    from app.schemas.auth import UserInfo

    user_info = UserInfo(
        id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        username=current_user.username,
        role=current_user.role.code if current_user.role else "UNKNOWN",
        school_id=current_user.school_id,
        is_email_verified=current_user.is_email_verified,
    )

    return api_response(
        data=user_info.model_dump(),
        message="Lay thong tin user thanh cong",
    )


@router.post("/refresh")
async def refresh_token(
    data: RefreshRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
):
    """
    Lam moi access token.

    Su dung refresh token de lay access token moi.
    Refresh token cu se bi revoke va tra ve token moi.
    """
    user_agent, ip_address = get_client_info(request)

    try:
        token_response = await service.refresh_token(
            refresh_token=data.refresh_token,
            user_agent=user_agent,
            ip_address=ip_address,
        )
        return api_response(
            data=token_response.model_dump(),
            message="Token da duoc lam moi",
        )
    except InvalidTokenError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=api_error(str(e), 401),
        )


@router.post("/logout")
async def logout(
    data: LogoutRequest,
    service: AuthService = Depends(get_auth_service),
):
    """
    Dang xuat nguoi dung.

    - **refresh_token**: Token can revoke
    - **logout_all**: True de dang xuat tat ca thiet bi
    """
    success = await service.logout(
        refresh_token=data.refresh_token,
        logout_all=data.logout_all,
    )

    if not success:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error("Không thể đăng xuất. Phiên không hợp lệ.", 400),
        )

    message = "Da dang xuat thanh cong"
    if data.logout_all:
        message = "Da dang xuat khoi tat ca thiet bi"

    return api_response(data=None, message=message)


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    service: AuthService = Depends(get_auth_service),
):
    """
    Doi mat khau.

    Yeu cau dang nhap (access token).
    """
    try:
        await service.change_password(
            user=current_user,
            current_password=data.current_password,
            new_password=data.new_password,
            logout_other_devices=data.logout_other_devices,
        )

        return api_response(data=None, message="Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại trên mọi thiết bị.")

    except InvalidCredentialsError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.post("/forgot-password")
async def forgot_password(
    data: ForgotPasswordRequest,
    request: Request,
    service: AuthService = Depends(get_auth_service),
):
    """
    Yeu cau reset mat khau.

    Gui email chua link reset mat khau.
    Khong tiet lo email co ton tai hay khong (bao mat).
    """
    limiter.hit(f"mail:{client_ip(request)}", 20, 3600)
    try:
        await service.forgot_password(data.email)
    except EmailUnavailableError as exc:
        raise HTTPException(503, str(exc))

    # Luon tra ve cung message (bao mat)
    return api_response(
        data=None,
        message="Nếu email tồn tại, chúng tôi sẽ gửi hướng dẫn đặt lại mật khẩu.",
    )


@router.post("/reset-password")
async def reset_password(
    data: ResetPasswordRequest,
    service: AuthService = Depends(get_auth_service),
):
    """
    Reset mat khau bang token.

    Token duoc gui qua email tu /forgot-password.
    """
    try:
        await service.reset_password(
            token=data.token,
            new_password=data.new_password,
        )
        return api_response(
            data=None,
            message="Mật khẩu đã được cập nhật.",
        )

    except InvalidTokenError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.post("/resend-verification")
async def resend_verification(data: ForgotPasswordRequest, request: Request,
                              service: AuthService = Depends(get_auth_service)):
    limiter.hit(f"mail:{client_ip(request)}", 20, 3600)
    try:
        await service.request_account_email(data.email, "verify")
    except EmailUnavailableError as exc:
        raise HTTPException(503, str(exc))
    return api_response(data=None, message="Nếu tài khoản cần xác thực, hướng dẫn sẽ được gửi qua email.")


@router.post("/verify-email")
async def verify_email(data: VerifyEmailRequest, service: AuthService = Depends(get_auth_service)):
    try:
        await service.verify_email(data.token)
    except InvalidTokenError as exc:
        raise HTTPException(400, str(exc))
    return api_response(data=None, message="Email đã được xác thực.")
