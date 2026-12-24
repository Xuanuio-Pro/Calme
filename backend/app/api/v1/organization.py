"""
Organization Router - reports sent to a support organisation, for its accounts.
Access rules and status changes are the same code as the school inbox (ReportService).
"""
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_roles
from app.models.support_organization import SupportOrganization
from app.models.user import User
from app.schemas.common import api_list_response, api_response
from app.services.report_service import ReportNotFoundError, ReportService, ReportServiceError, UnauthorizedError

router = APIRouter(prefix="/organization", tags=["Organization"])


class ReportListItem(BaseModel):
    id: int
    incident_type_id: int
    incident_type_name: str | None = None
    title: str | None
    content_preview: str
    severity_level: str
    status: str
    submitted_at: datetime
    location_text: str | None = None


class StatusUpdateRequest(BaseModel):
    status: Literal["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"]
    note: str | None = Field(None, max_length=1000)
    share_note: bool = False


async def organization_member(
    user: Annotated[User, Depends(require_roles("ORGANIZATION"))],
    db: AsyncSession = Depends(get_db),
) -> User:
    """An account linked to an organisation that is still active."""
    active = user.support_org_id is not None and await db.scalar(select(SupportOrganization.id).where(
        SupportOrganization.id == user.support_org_id, SupportOrganization.is_active.is_(True)))
    if not active:
        raise HTTPException(403, "Tài khoản chưa được liên kết với tổ chức đang hoạt động")
    return user


OrganizationUser = Annotated[User, Depends(organization_member)]


async def _detail(service: ReportService, report_id: int, user: User) -> dict:
    try:
        report = await service.get_receiver_report(report_id, user)
    except (ReportNotFoundError, UnauthorizedError):
        # Do not reveal which report ids exist.
        raise HTTPException(404, "Không tìm thấy báo cáo")
    detail = await service.receiver_detail(report)
    return detail | {
        "incident_type_id": report.incident_type_id,
        "incident_type_name": report.incident_type.name,
        "created_at": report.created_at,
    }


@router.get("/reports")
async def list_reports(
    current_user: OrganizationUser,
    db: AsyncSession = Depends(get_db),
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    """List reports assigned to this organization."""
    reports, total = await ReportService(db).list_receiver_reports(
        current_user, status=status_filter, severity_level=severity, skip=offset, limit=limit)
    items = [ReportListItem(
        id=r.id,
        incident_type_id=r.incident_type_id,
        incident_type_name=r.incident_type.name if r.incident_type else None,
        title=r.title,
        content_preview=r.content[:100] + "..." if len(r.content) > 100 else r.content,
        severity_level=r.severity_level,
        status=r.status,
        submitted_at=r.submitted_at,
        location_text=r.location_text,
    ).model_dump() for r in reports]
    return api_list_response(data=items, total=total, message="Danh sách báo cáo")


@router.get("/reports/{report_id}")
async def get_report_detail(report_id: int, current_user: OrganizationUser, db: AsyncSession = Depends(get_db)):
    """Get detailed information about a specific report."""
    return api_response(data=await _detail(ReportService(db), report_id, current_user), message="Chi tiết báo cáo")


@router.put("/reports/{report_id}/status")
async def update_report_status(
    report_id: int,
    request: StatusUpdateRequest,
    current_user: OrganizationUser,
    db: AsyncSession = Depends(get_db),
):
    """Change the status, or add a note by sending the current status again."""
    service = ReportService(db)
    old_status = (await _detail(service, report_id, current_user))["status"]
    try:
        await service.change_status(report_id, request.status, current_user, request.note, request.share_note)
    except ReportServiceError as e:
        raise HTTPException(400, str(e))
    return api_response(
        data=await _detail(service, report_id, current_user)
        | {"report_id": report_id, "old_status": old_status, "new_status": request.status},
        message="Đã cập nhật báo cáo")


@router.get("/stats")
async def get_organization_stats(current_user: OrganizationUser, db: AsyncSession = Depends(get_db)):
    """Get dashboard statistics for the organization."""
    return api_response(data=await ReportService(db).receiver_stats(current_user), message="Thống kê tổ chức")
