"""
Model Notification - Quan ly thong bao trong ung dung.
Ho tro thong bao cho nguoi dung ve cac su kien trong he thong.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Notification(Base):
    """
    Bang notifications - Luu tru thong bao cho nguoi dung.
    
    Cac loai thong bao:
    - NEW_REPORT: Co bao cao moi
    - REPORT_STATUS: Cap nhat trang thai bao cao
    - CHAT_RISK: Hoc sinh co dau hieu tu hai khi chat (gui giao vien quan ly)
    - DAILY_MESSAGE: Tin nhan tot lanh hang ngay
    - EMOTION_REMINDER: Nhac nho ghi nhat ky cam xuc
    
    Attributes:
        id: Khoa chinh
        user_id: Nguoi nhan thong bao
        type: Loai thong bao
        title: Tieu de
        content: Noi dung
        is_read: Da doc chua
        read_at: Thoi gian doc
        created_at: Thoi gian tao
    """
    __tablename__ = "notifications"
    
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    # The report this notification is about, so the app can open it.
    report_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("reports.id", ondelete="CASCADE"), nullable=True,
    )
    # CHAT_RISK only: the student the alert names. The database has the foreign key (ON DELETE CASCADE);
    # declaring it here too would make the `user` relationship ambiguous.
    subject_user_id: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    type: Mapped[str] = mapped_column(String(50), nullable=False)
    title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    content: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    
    # Relationships
    user: Mapped["User"] = relationship(
        "User",
        back_populates="notifications",
        lazy="selectin",
    )
    
    def __repr__(self) -> str:
        return f"<Notification(id={self.id}, type='{self.type}')>"
