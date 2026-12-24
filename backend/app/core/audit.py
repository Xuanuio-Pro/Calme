"""Record who did what in the portal."""
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.portal import AuditLog
from app.models.user import User

ACTION_LABELS = {
    "report.view": "Mở thư",
    "report.status": "Cập nhật thư",
    "report.severity": "Đổi mức độ thư",
    "report.assign": "Giao thư",
    "export": "Xuất báo cáo",
    "students.import": "Nhập học sinh từ Excel",
    "member.create": "Tạo tài khoản",
    "member.update": "Sửa tài khoản",
    "member.remove": "Đưa khỏi trường",
    "school.create": "Tạo trường",
    "school.update": "Sửa thông tin trường",
    "school.code": "Đổi mã trường",
    "settings.update": "Đổi cấu hình",
    "academic_year.save": "Lưu năm học",
    "academic_year.delete": "Xóa năm học",
    "incident_type.save": "Lưu loại sự việc",
}


def audit(db: AsyncSession, actor: User, action: str, target: str | None = None, detail: str | None = None,
          school_id: int | None = None) -> None:
    """Adds the entry to the session; it is saved by the caller's commit, together with the change itself."""
    if action not in ACTION_LABELS:
        raise ValueError(f"Unknown audit action {action}")
    db.add(AuditLog(actor_user_id=actor.id, school_id=school_id or actor.school_id, action=action,
                    target=target[:200] if target else None, detail=detail))
