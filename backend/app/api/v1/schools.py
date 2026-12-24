"""
Router cho Schools - API endpoints lien quan den truong hoc.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import audit
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.core.authorization import require_admin, require_school, require_user_access, role_code, validate_user_assignment

from app.schemas.common import api_error, api_list_response, api_response
from app.schemas.school import SchoolCreate, SchoolListRead, SchoolRead, SchoolUpdate
from app.services.school_service import SchoolService

router = APIRouter(prefix="/schools", tags=["Schools"])


def get_school_service(db: AsyncSession = Depends(get_db)) -> SchoolService:
    """Dependency injection cho SchoolService."""
    return SchoolService(db)


@router.get("/")
async def list_schools(
    province: str | None = Query(None, description="Loc theo tinh/thanh pho"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    service: SchoolService = Depends(get_school_service),
    actor: User = Depends(get_current_user),
):
    """Lay danh sach truong hoc."""
    if role_code(actor) != "SYSTEM_ADMIN":
        require_school(actor, actor.school_id)
        school = await service.get_school(actor.school_id)
        return api_list_response(data=[SchoolListRead.model_validate(school)] if school else [])
    if province:
        schools = await service.list_schools_by_province(province, skip, limit)
    else:
        schools = await service.list_schools(skip, limit)

    return api_list_response(
        data=[SchoolListRead.model_validate(s) for s in schools],
        message="Lay danh sach truong thanh cong",
    )


@router.get("/{school_id}")
async def get_school(
    school_id: int,
    service: SchoolService = Depends(get_school_service),
    actor: User = Depends(get_current_user),
):
    """Lay thong tin chi tiet truong."""
    require_school(actor, school_id)
    school = await service.get_school(school_id)
    if not school:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error("Trường không tồn tại", 404),
        )
    return api_response(
        data=SchoolRead.model_validate(school),
        message="Lay thong tin truong thanh cong",
    )


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_school(
    data: SchoolCreate,
    service: SchoolService = Depends(get_school_service),
    actor: User = Depends(get_current_user),
):
    """Tao truong moi."""
    if role_code(actor) != "SYSTEM_ADMIN":
        raise HTTPException(403, "Chỉ quản trị hệ thống được tạo trường")
    try:
        audit(service.session, actor, "school.create", data.name)
        school = await service.create_school(data)
        return api_response(
            data=SchoolRead.model_validate(school),
            message="Tao truong thanh cong",
            status_code=201,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.put("/{school_id}")
async def update_school(
    school_id: int,
    data: SchoolUpdate,
    service: SchoolService = Depends(get_school_service),
    actor: User = Depends(get_current_user),
):
    """Cap nhat thong tin truong."""
    require_admin(actor)
    require_school(actor, school_id)
    if role_code(actor) != "SYSTEM_ADMIN" and {"status", "code"} & data.model_fields_set:
        raise HTTPException(403, "Chỉ Admin hệ thống được khóa trường hoặc đổi mã định danh")
    audit(service.session, actor, "school.update", data.name, school_id=school_id,
          detail={"ACTIVE": "Mở khóa trường", "INACTIVE": "Khóa trường"}.get(data.status))
    school = await service.update_school(school_id, data)
    if not school:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error("Trường không tồn tại", 404),
        )
    return api_response(
        data=SchoolRead.model_validate(school),
        message="Cap nhat truong thanh cong",
    )


@router.delete("/{school_id}")
async def delete_school(
    school_id: int,
    service: SchoolService = Depends(get_school_service),
    actor: User = Depends(get_current_user),
):
    """Xoa truong."""
    if role_code(actor) != "SYSTEM_ADMIN":
        raise HTTPException(403, "Chỉ quản trị hệ thống được xóa trường")
    success = await service.delete_school(school_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error("Trường không tồn tại", 404),
        )
    return api_response(data=None, message="Xoa truong thanh cong")
