"""Vietnamese labels for codes that appear in notifications and emails."""

SEVERITY_LABELS = {
    "UNASSESSED": "Chưa đánh giá",
    "LOW": "Thấp",
    "MEDIUM": "Trung bình",
    "HIGH": "Cao",
    "EMERGENCY": "Khẩn cấp",
}
SEVERITIES = tuple(SEVERITY_LABELS)

STATUS_LABELS = {
    "NEW": "Mới tiếp nhận",
    "IN_PROGRESS": "Đang xử lý",
    "RESOLVED": "Đã giải quyết",
    "CLOSED": "Đã đóng",
}
