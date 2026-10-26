"""Both metadata and content use the same report/tenant authorization."""
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import raiseload
from app.core.database import get_db
from app.core.config import get_settings
from app.core.deps import get_current_user
from app.core.authorization import role_code
from app.models.file import File
from app.models.reports import Report, ReportAttachment, ReportDestination
from app.models.support_organization import SupportOrganization
from app.schemas.common import api_response

router = APIRouter(prefix="/files", tags=["Files"])


async def authorized_file(file_id, user, db):
    file = await db.scalar(select(File).options(raiseload("*")).where(File.id == file_id))
    if not file:
        raise HTTPException(404, "Tep khong ton tai")
    allowed = role_code(user) == "SYSTEM_ADMIN" or file.owner_user_id == user.id
    reports = (await db.scalars(select(Report).options(raiseload("*")).join(ReportAttachment)
        .where(ReportAttachment.file_id == file_id, Report.deleted_at.is_(None)))).all()
    for report in reports:
        if report.reporter_user_id == user.id:
            allowed = True
        if role_code(user) in {"TEACHER", "COUNSELOR", "SCHOOL_ADMIN"} and user.school_id is not None and user.school_id == report.school_id:
            allowed = allowed or bool(await db.scalar(select(ReportDestination.id).where(
                ReportDestination.report_id == report.id,
                ReportDestination.destination_user_id == user.id).limit(1)))
        if role_code(user) == "ORGANIZATION" and user.support_org_id is not None:
            allowed = allowed or bool(await db.scalar(select(ReportDestination.id).join(
                SupportOrganization, SupportOrganization.id == ReportDestination.destination_support_org_id).where(
                ReportDestination.report_id == report.id,
                SupportOrganization.id == user.support_org_id, SupportOrganization.is_active.is_(True)).limit(1)))
    if not allowed:
        raise HTTPException(404, "Tep khong ton tai")
    # Old files were marked anonymous without successful sanitization. Fail closed.
    if not file.is_anonymized or not file.anonymized_path or not file.checksum:
        raise HTTPException(409, "Tep cu can duoc xu ly metadata lai truoc khi tai")
    root = Path(get_settings().STORAGE_DIR).resolve()
    path = Path(file.anonymized_path).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise HTTPException(404, "Tep khong ton tai")
    return file, path


@router.get("/{file_id}")
async def get_file(file_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    file, path = await authorized_file(file_id, current_user, db)
    return FileResponse(path, media_type=file.mime_type or "application/octet-stream",
        filename=f"attachment-{file.id}{path.suffix}",
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})


@router.get("/{file_id}/info")
async def get_file_info(file_id: int, current_user=Depends(get_current_user), db=Depends(get_db)):
    file, path = await authorized_file(file_id, current_user, db)
    return api_response(data={"id": file.id, "original_filename": f"attachment-{file.id}{path.suffix}",
        "mime_type": file.mime_type, "size_bytes": file.size_bytes, "is_anonymized": True})
