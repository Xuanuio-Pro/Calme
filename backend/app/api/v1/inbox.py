"""
Router for Receiver Inbox - View and manage received reports.
"""
from contextlib import contextmanager
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import audit
from app.core.database import get_db
from app.core.deps import require_roles
from app.models.user import User
from app.schemas.common import api_error, api_list_response, api_response
from app.schemas.reports import ReportAssign, ReportReceiverRead, ReportSeverityUpdate, ReportStatusUpdate
from app.services.report_service import (
    ReportNotFoundError,
    ReportService,
    ReportServiceError,
    UnauthorizedError,
)

router = APIRouter(prefix="/inbox/reports", tags=["Reports - Inbox"])
Staff = Depends(require_roles("TEACHER", "COUNSELOR", "SCHOOL_ADMIN", "SYSTEM_ADMIN"))
SchoolAdmin = Depends(require_roles("SCHOOL_ADMIN"))


def get_report_service(db: AsyncSession = Depends(get_db)) -> ReportService:
    """Dependency injection for ReportService."""
    return ReportService(db)


@contextmanager
def report_errors():
    """Service errors as HTTP responses."""
    try:
        yield
    except ReportNotFoundError as e:
        raise HTTPException(404, api_error(str(e), 404))
    except UnauthorizedError as e:
        raise HTTPException(403, api_error(str(e), 403))
    except ReportServiceError as e:
        raise HTTPException(400, api_error(str(e), 400))


@router.get("/")
async def list_inbox_reports(
    status_filter: str | None = Query(None, alias="status"),
    severity_level: str | None = Query(None),
    incident_type_id: int | None = Query(None),
    from_date: datetime | None = Query(None),
    to_date: datetime | None = Query(None),
    q: str | None = Query(None, max_length=100, description="Part of the title, or a letter's number"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Staff,
    service: ReportService = Depends(get_report_service),
):
    """Reports sent or assigned to the current user; `total` counts every page."""
    reports, total = await service.list_receiver_reports(
        receiver=current_user, status=status_filter, severity_level=severity_level,
        incident_type_id=incident_type_id, from_date=from_date, to_date=to_date, q=q, skip=skip, limit=limit)
    return api_list_response(data=[ReportReceiverRead.model_validate(r) for r in reports], total=total)


@router.get("/stats")
async def inbox_stats(current_user: User = Staff, service: ReportService = Depends(get_report_service)):
    """Counts per status, and per severity for open reports."""
    return api_response(data=await service.receiver_stats(current_user))


@router.get("/assignees")
async def list_assignees(current_user: User = SchoolAdmin, service: ReportService = Depends(get_report_service)):
    """Staff of the admin's school who can be given a report."""
    return api_list_response(data=await service.list_assignees(current_user))


@router.get("/{report_id}")
async def get_inbox_report(report_id: int, current_user: User = Staff,
                           service: ReportService = Depends(get_report_service)):
    """One report. The reporter's name is included only when they chose not to be anonymous."""
    with report_errors():
        report = await service.get_receiver_report(report_id, current_user)
        detail = await service.receiver_detail(report)
        audit(service.session, current_user, "report.view", f"Thư #{report_id}", school_id=report.school_id)
        await service.session.commit()
        return api_response(data=detail)


@router.patch("/{report_id}/status")
async def update_report_status(report_id: int, data: ReportStatusUpdate, current_user: User = Staff,
                               service: ReportService = Depends(get_report_service)):
    """Change the status, or add a note by sending the current status again."""
    with report_errors():
        report = await service.change_status(report_id, data.to_status, current_user, data.note, data.share_note)
        return api_response(data=await service.receiver_detail(report), message="Đã cập nhật báo cáo")


@router.patch("/{report_id}/severity")
async def update_report_severity(report_id: int, data: ReportSeverityUpdate, current_user: User = Staff,
                                 service: ReportService = Depends(get_report_service)):
    """Correct the level AI or the keyword rules suggested. The student is not notified."""
    with report_errors():
        report = await service.change_severity(report_id, data.severity_level, current_user, data.note)
        return api_response(data=await service.receiver_detail(report), message="Đã đổi mức độ")


@router.post("/{report_id}/assign")
async def assign_report(report_id: int, data: ReportAssign, current_user: User = SchoolAdmin,
                        service: ReportService = Depends(get_report_service)):
    """Share a report with another member of staff of the same school."""
    with report_errors():
        report = await service.assign(report_id, data.user_id, current_user)
        return api_response(data=await service.receiver_detail(report), message="Đã giao báo cáo")
