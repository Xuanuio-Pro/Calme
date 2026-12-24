"""
Router for Student Reports - Submit and view anonymous reports.
"""
import json
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import require_roles
from app.core.rate_limit import limiter
from app.models.user import User
from app.schemas.common import api_error, api_list_response, api_response
from app.schemas.reports import (
    IncidentTypeRead,
    ReportCreate,
    ReportCreateResponse,
    ReportStudentDetail,
    ReportStudentRead,
    StudentHistoryItem,
)
from app.services.report_service import (
    ReportNotFoundError,
    ReportService,
    ReportServiceError,
    UnauthorizedError,
)

router = APIRouter(prefix="/reports", tags=["Reports - Student"])


def get_report_service(db: AsyncSession = Depends(get_db)) -> ReportService:
    """Dependency injection for ReportService."""
    return ReportService(db)


# Cache for incident types (static data, rarely changes)
_incident_types_cache = None
_incident_types_cache_time = None


def forget_incident_types() -> None:
    """Call after an Admin changes the list."""
    global _incident_types_cache
    _incident_types_cache = None


@router.get("/incident-types")
async def list_incident_types(
    service: ReportService = Depends(get_report_service),
):
    """
    List all available incident types.

    Public endpoint for form population.

    OPTIMIZED: Cached for 1 hour (static data).
    """
    global _incident_types_cache, _incident_types_cache_time

    from datetime import datetime, timedelta

    # Check cache (1 hour TTL)
    if _incident_types_cache and _incident_types_cache_time:
        if datetime.utcnow() - _incident_types_cache_time < timedelta(hours=1):
            return _incident_types_cache

    # Fetch from DB
    types = await service.list_incident_types()
    response = api_list_response(
        data=[IncidentTypeRead.model_validate(t) for t in types],
        message="Lay danh sach loai su co thanh cong",
    )

    # Update cache
    _incident_types_cache = response
    _incident_types_cache_time = datetime.utcnow()

    return response


@router.post("/")
async def create_report(
    content: Annotated[str, Form(...)],
    incident_type_id: Annotated[int, Form(...)],
    title: Annotated[str | None, Form()] = None,
    location_text: Annotated[str | None, Form()] = None,
    location_lat: Annotated[float | None, Form()] = None,
    location_lng: Annotated[float | None, Form()] = None,
    destinations_json: Annotated[str | None, Form()] = None,
    include_school: Annotated[bool, Form()] = False,
    is_anonymous: Annotated[bool, Form()] = True,
    files: list[UploadFile] = File(default=[]),
    current_user: User = Depends(require_roles("STUDENT")),
    service: ReportService = Depends(get_report_service),
):
    """
    Submit a new report, anonymous unless the student decides otherwise.

    Requires STUDENT role.

    - Attachments are processed through Identity Firewall
    - AI severity analysis is performed
    - Report is routed to specified destinations

    Returns AI guidance for the student.
    """
    limiter.hit(f"report:{current_user.id}", 10, 3600)
    destinations = []
    if destinations_json:
        try:
            destinations_data = json.loads(destinations_json)
            from app.schemas.reports import DestinationInput
            destinations = [DestinationInput(**d) for d in destinations_data]
        except (json.JSONDecodeError, ValueError, TypeError):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=api_error("Danh sách người nhận không hợp lệ", 400),
            )

    # Build report data
    from pydantic import ValidationError
    try:
        report_data = ReportCreate(
            content=content,
            incident_type_id=incident_type_id,
            title=title,
            location_text=location_text,
            location_lat=location_lat,
            location_lng=location_lng,
            destinations=destinations,
            include_school=include_school,
            is_anonymous=is_anonymous,
        )

    except ValidationError:
        raise HTTPException(422, "Dữ liệu báo cáo không hợp lệ")

    try:
        report, ai_guidance = await service.create_report(
            data=report_data,
            student=current_user,
            files=files if files else None,
        )

        statuses = [destination.status for destination in report.destinations]
        delivery = "NO_RECIPIENT" if not statuses else "SENT" if all(s == "SENT" for s in statuses) else "PARTIAL" if any(s == "SENT" for s in statuses) else "FAILED" if all(s == "FAILED" for s in statuses) else "PENDING"
        return api_response(
            data=ReportCreateResponse(
                id=report.id,
                status=report.status,
                delivery_status=delivery,
                severity_level=report.severity_level,
                ai_guidance=ai_guidance,  # AI guidance returned immediately
            ).model_dump(),
            message="Báo cáo đã được gửi",
            status_code=201,
        )

    except ReportServiceError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=api_error(str(e), 400),
        )


@router.get("/my")
async def list_my_reports(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_roles("STUDENT")),
    service: ReportService = Depends(get_report_service),
):
    """List reports submitted by current student, each with the newest shared reply."""
    reports = await service.list_student_reports(current_user, skip, limit)
    history = await service.shared_history([r.id for r in reports])
    items = []
    for report in reports:
        item = ReportStudentRead.model_validate(report)
        reply = next((h for h in reversed(history[report.id]) if h["note"]), None)
        if reply:
            item.latest_reply, item.latest_reply_at = reply["note"], reply["changed_at"]
        items.append(item)
    return api_list_response(data=items)


@router.get("/recipients")
async def list_recipients(
    current_user: User = Depends(require_roles("STUDENT")),
    service: ReportService = Depends(get_report_service),
):
    """Who the student can send a report to: their school, its staff and support organisations."""
    return api_response(data=await service.list_recipients(current_user))


@router.get("/{report_id}")
async def get_my_report(
    report_id: int,
    current_user: User = Depends(require_roles("STUDENT")),
    service: ReportService = Depends(get_report_service),
):
    """
    Get detail of a specific report.

    Student can only view their own reports.
    """
    try:
        report = await service.get_student_report(report_id, current_user)
        detail = ReportStudentDetail.model_validate(report)
        detail.recipients = [d["name"] for d in await service.destination_labels(report)]
        detail.history = [StudentHistoryItem(**h) for h in (await service.shared_history([report_id]))[report_id]]
        return api_response(data=detail)

    except ReportNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=api_error(str(e), 404),
        )
    except UnauthorizedError as e:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=api_error(str(e), 403),
        )
