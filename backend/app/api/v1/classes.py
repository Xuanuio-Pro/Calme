"""
Router cho Classes - API endpoints lien quan den lop hoc.
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from app.core.authorization import require_admin, require_school, require_user_access, role_code, validate_user_assignment

from app.schemas.class_ import ClassCreate, ClassRead, ClassUpdate
from app.schemas.common import api_error, api_list_response, api_response
from app.services.class_service import ClassService

router = APIRouter(prefix="/classes", tags=["Classes"])


def get_class_service(db: AsyncSession = Depends(get_db)) -> ClassService:
    """Dependency injection cho ClassService."""
    return ClassService(db)


@router.get("/")
async def list_classes(
    school_id: int = Query(..., description="ID truong hoc (bat buoc)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """Lay danh sach lop trong truong."""
    require_school(actor, school_id)
    classes = await service.list_classes_by_school(school_id, skip, limit)
    return api_list_response(
        data=[ClassRead.model_validate(c) for c in classes],
        message="Lay danh sach lop thanh cong",
    )


@router.get("/{class_id}")
async def get_class(
    class_id: int,
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """Lay thong tin chi tiet lop."""
    target = await service.get_class(class_id)
    if not target:
        raise HTTPException(404, "Lớp không tồn tại")
    require_school(actor, target.school_id)
    class_obj = await service.get_class(class_id)
    if not class_obj:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error("Lớp không tồn tại", 404),
        )
    return api_response(
        data=ClassRead.model_validate(class_obj),
        message="Lay thong tin lop thanh cong",
    )


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_class(
    data: ClassCreate,
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """Tao lop moi."""
    require_admin(actor)
    require_school(actor, data.school_id)
    try:
        class_obj = await service.create_class(data)
        return api_response(
            data=ClassRead.model_validate(class_obj),
            message="Tao lop thanh cong",
            status_code=201,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.put("/{class_id}")
async def update_class(
    class_id: int,
    data: ClassUpdate,
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """Cap nhat thong tin lop."""
    require_admin(actor)
    target = await service.get_class(class_id)
    if not target:
        raise HTTPException(404, "Lớp không tồn tại")
    require_school(actor, target.school_id)
    try:
        class_obj = await service.update_class(class_id, data)
        if not class_obj:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=api_error("Lớp không tồn tại", 404),
            )
        return api_response(
            data=ClassRead.model_validate(class_obj),
            message="Cap nhat lop thanh cong",
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.put("/{class_id}/homeroom-teacher")
async def assign_homeroom_teacher(
    class_id: int,
    teacher_id: int = Query(..., description="ID giao vien chu nhiem"),
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """
    Gan giao vien chu nhiem cho lop.

    Giao vien phai co role TEACHER hoac COUNSELOR va thuoc cung truong.
    """
    require_admin(actor)
    target = await service.get_class(class_id)
    if not target:
        raise HTTPException(404, "Lớp không tồn tại")
    require_school(actor, target.school_id)
    try:
        class_obj = await service.assign_homeroom_teacher(class_id, teacher_id)
        return api_response(
            data=ClassRead.model_validate(class_obj),
            message="Gan giao vien chu nhiem thanh cong",
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.delete("/{class_id}")
async def delete_class(
    class_id: int,
    service: ClassService = Depends(get_class_service),
    actor: User = Depends(get_current_user),
):
    """Xoa lop."""
    require_admin(actor)
    target = await service.get_class(class_id)
    if not target:
        raise HTTPException(404, "Lớp không tồn tại")
    require_school(actor, target.school_id)
    success = await service.delete_class(class_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error("Lớp không tồn tại", 404),
        )
    return api_response(data=None, message="Xoa lop thanh cong")
