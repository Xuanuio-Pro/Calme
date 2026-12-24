"""
Email Service - Using Resend API.
Supports embedding images as attachments.
"""
import base64
from html import escape
from pathlib import Path

import resend

from app.core.config import get_settings

settings = get_settings()


class EmailService:
    """
    Service gửi email sử dụng Resend API.
    Hỗ trợ nhúng ảnh inline.
    """

    def __init__(self):
        self.from_email = settings.EMAIL_FROM or "Calmi <onboarding@resend.dev>"
        self.enabled = settings.EMAIL_ENABLED
        self.resend_api_key = settings.RESEND_API_KEY

        if self.resend_api_key:
            resend.api_key = self.resend_api_key

    def send(
        self,
        to: str | list[str],
        subject: str,
        html: str,
        attachments: list[dict] = None,
    ) -> dict | None:
        """
        Gửi email qua Resend.

        Args:
            to: Email người nhận
            subject: Tiêu đề
            html: Nội dung HTML
            attachments: List of {"path": str, "filename": str}
        """
        if not self.enabled:
            print("[EMAIL DISABLED]")
            return None

        if not self.resend_api_key:
            print(f"[EMAIL ERROR] No Resend API key")
            return None

        recipients = to if isinstance(to, list) else [to]

        params = {
            "from": self.from_email,
            "to": recipients,
            "subject": subject,
            "html": html,
        }

        # Add attachments
        if attachments:
            resend_attachments = []
            for att in attachments:
                file_path = att.get("path")
                if file_path and Path(file_path).exists():
                    with open(file_path, "rb") as f:
                        content = base64.b64encode(f.read()).decode()
                    resend_attachments.append({
                        "filename": att.get("filename", "attachment"),
                        "content": content,
                    })
            if resend_attachments:
                params["attachments"] = resend_attachments

        response = resend.Emails.send(params)
        print("[EMAIL SENT] Provider accepted message")
        return {"status": "sent", "id": response.get("id"), "to": recipients}

    def send_letter_notice(self, to: str, urgent: bool) -> dict | None:
        """Say that a letter is waiting. The mail never holds its text, type, sender or pictures:
        mailboxes are forwarded, synced and searched outside Calmi's access control."""
        title = "Có thư cần ưu tiên xử lý" if urgent else "Có thư mới cần tiếp nhận"
        link = escape(settings.PUBLIC_WEB_URL, quote=True)
        return self.send(to=to, subject=f"[Calmi] {title}", html=f"""
            <div style="font-family: Arial, sans-serif; color: #363853; line-height: 1.6; max-width: 520px;">
                <h2 style="color: {'#C41E3A' if urgent else '#5661B3'};">{title}</h2>
                <p>Hòm thư ẩn danh của bạn trên Calmi vừa có thư mới. Hãy đăng nhập để đọc và xử lý.</p>
                <p><a href="{link}" style="background: #5661B3; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Mở Calmi</a></p>
                <p style="font-size: 12px; color: #666;">Email này không chứa nội dung thư để bảo vệ học sinh.</p>
            </div>""")

    def send_risk_notice(self, to: str) -> dict | None:
        """Say that a student needs an adult now. Like the letter notice, it names nobody."""
        link = escape(settings.PUBLIC_WEB_URL, quote=True)
        return self.send(to=to, subject="[Calmi] Có học sinh cần hỗ trợ ngay", html=f"""
            <div style="font-family: Arial, sans-serif; color: #363853; line-height: 1.6; max-width: 520px;">
                <h2 style="color: #C41E3A;">Có học sinh cần hỗ trợ ngay</h2>
                <p>Calmi vừa gửi cho bạn một cảnh báo an toàn. Hãy đăng nhập và mở mục Thông báo để biết đó là em nào.</p>
                <p><a href="{link}" style="background: #C41E3A; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none;">Mở Calmi</a></p>
                <p style="font-size: 12px; color: #666;">Email này không nêu tên để bảo vệ học sinh.</p>
            </div>""")


# Singleton
_email_service: EmailService | None = None


def get_email_service() -> EmailService:
    global _email_service
    if _email_service is None:
        _email_service = EmailService()
    return _email_service
