"""Settings an Admin can change while the server runs, with their limits.

Only changed values are stored in system_settings; everything else uses the default here.
Secrets (AI keys, mail key) stay in the server's environment and are never listed.
"""
from dataclasses import asdict, dataclass

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.system_setting import SystemSetting


@dataclass(frozen=True)
class Definition:
    key: str
    label: str
    description: str
    default: int | bool
    min: int | None = None
    max: int | None = None

    @property
    def type(self) -> str:
        return "bool" if isinstance(self.default, bool) else "int"


DEFINITIONS = {d.key: d for d in (
    Definition("stats.min_group_size", "Số học sinh tối thiểu để hiện thống kê",
               "Nhóm ít học sinh hơn mức này bị ẩn số liệu cảm xúc để không đoán ra từng em.", 5, 2, 50),
    Definition("alerts.negative_rise", "Cảnh báo: tiêu cực tăng (điểm phần trăm)",
               "Báo khi tỷ lệ cảm xúc tiêu cực 7 ngày qua tăng ít nhất mức này so với 7 ngày trước đó.", 15, 5, 100),
    Definition("alerts.average_drop", "Cảnh báo: điểm trung bình giảm",
               "Báo khi điểm trung bình giảm 2 tuần liên tiếp và tổng mức giảm đạt ít nhất số này.", 8, 1, 80),
    Definition("alerts.low_participation", "Cảnh báo: tỷ lệ ghi nhận thấp (%)",
               "Báo khi tỷ lệ ghi nhận cảm xúc 7 ngày qua thấp hơn mức này.", 40, 0, 100),
    Definition("alerts.letter_rise", "Cảnh báo: số thư trong 7 ngày",
               "Báo khi số thư 7 ngày qua đạt mức này và gấp đôi mức trung bình 4 tuần trước đó.", 3, 1, 1000),
    Definition("alerts.chat_risk", "Báo khi học sinh có dấu hiệu tự hại lúc chat",
               "Giáo viên quản lý nhận tên và lớp của học sinh, không có nội dung trò chuyện. "
               "Trường chưa có giáo viên quản lý thì Admin nhận.", True),
    Definition("letters.notify_email", "Gửi email khi có thư mới",
               "Email chỉ có thông báo và liên kết đăng nhập, không có nội dung thư. Cần bật email trên máy chủ.", True),
)}


async def load_settings(db: AsyncSession) -> dict[str, int | bool]:
    values = {key: d.default for key, d in DEFINITIONS.items()}
    rows = await db.execute(select(SystemSetting.key, SystemSetting.value).where(SystemSetting.key.in_(DEFINITIONS)))
    for key, raw in rows:
        values[key] = raw == "true" if DEFINITIONS[key].type == "bool" else int(raw)
    return values


def describe(values: dict[str, int | bool]) -> list[dict]:
    return [asdict(d) | {"type": d.type, "value": values[key]} for key, d in DEFINITIONS.items()]


def check_value(key: str, value) -> str:
    """The value as stored text; ValueError explains what is wrong."""
    definition = DEFINITIONS.get(key)
    if definition is None:
        raise ValueError(f"Không có cấu hình {key}")
    if definition.type == "bool":
        if not isinstance(value, bool):
            raise ValueError(f"{definition.label}: chỉ nhận bật hoặc tắt")
        return "true" if value else "false"
    if isinstance(value, bool) or not isinstance(value, int) or not definition.min <= value <= definition.max:
        raise ValueError(f"{definition.label}: cần số nguyên từ {definition.min} đến {definition.max}")
    return str(value)


async def save_settings(db: AsyncSession, values: dict) -> None:
    """Checks everything before writing anything. The caller commits."""
    checked = {key: check_value(key, value) for key, value in values.items()}
    for key, value in checked.items():
        statement = insert(SystemSetting).values(key=key, value=value, description=DEFINITIONS[key].label)
        await db.execute(statement.on_conflict_do_update(index_elements=["key"], set_={"value": value}))
