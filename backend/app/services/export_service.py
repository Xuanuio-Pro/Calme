"""Excel and CSV files for the portal. Only the aggregated numbers of StatsService go in."""
import csv
import io
from dataclasses import dataclass

from openpyxl import Workbook
from openpyxl.chart import LineChart, Reference
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from app.core.labels import SEVERITY_LABELS, STATUS_LABELS
from app.models.user import User
from app.services.stats_service import LEVELS, Filters, StatsService

LEVEL_LABELS = {100: "Rất vui", 80: "Vui", 60: "Bình thường", 40: "Buồn", 20: "Tức giận"}
REPORTS = {
    "overview": "Báo cáo tổng quan",
    "mood": "Báo cáo cảm xúc",
    "classes": "Báo cáo theo khối và lớp",
    "letters": "Báo cáo thư ẩn danh",
}
HIDDEN = "Ẩn (nhóm quá ít học sinh)"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@dataclass
class Table:
    title: str
    header: list[str]
    rows: list[list]
    chart_column: int | None = None  # draws this column over the first one


def safe(value):
    """Text starting like a formula would run when the file is opened, so it gets a leading quote."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


async def build_tables(stats: StatsService, actor: User, f: Filters, report: str) -> list[Table]:
    tables = []
    if report == "overview":
        data = await stats.overview(actor, f)
        mood = data["mood"] or {}

        def shown(key):
            return HIDDEN if data["hidden"] else mood.get(key)

        tables.append(Table("Tổng quan", ["Chỉ số", "Giá trị"], [
            ["Tổng học sinh", data["students"]],
            ["Học sinh hoạt động", data["active_students"]],
            ["Tỷ lệ ghi nhận cảm xúc (%)", data["checkin_rate"]],
            ["Điểm cảm xúc trung bình (20-100)", shown("average")],
            ["Điểm trung bình kỳ trước", HIDDEN if data["hidden"] else data["previous_average"]],
            ["Cảm xúc tích cực (%)", shown("positive_rate")],
            ["Cảm xúc trung tính (%)", shown("neutral_rate")],
            ["Cảm xúc tiêu cực (%)", shown("negative_rate")],
            ["Thư mới (toàn trường)", data["letters"]["new"]],
            ["Thư đang xử lý (toàn trường)", data["letters"]["in_progress"]],
            ["Thư cần ưu tiên (toàn trường)", data["letters"]["urgent"]],
        ]))
    if report in ("overview", "mood"):
        tables.append(Table(
            "Cảm xúc theo ngày", ["Ngày", "Điểm trung bình", "Lượt ghi nhận", *LEVEL_LABELS.values(), "Ghi chú"],
            [[d["date"], d["average"], d["entries"], *[(d["counts"] or {}).get(str(level)) for level in LEVELS],
              HIDDEN if d["hidden"] else None] for d in await stats.trend(f)], chart_column=2))
    if report in ("overview", "classes"):
        groups = [("Theo trường", "school")] if f.school_id is None else [("Theo khối", "grade"), ("Theo lớp", "class")]
        for title, by in groups:
            tables.append(Table(
                title, ["Nhóm", "Học sinh", "Tỷ lệ ghi nhận (%)", "Điểm trung bình", "Tích cực (%)",
                        "Trung tính (%)", "Tiêu cực (%)", "Ghi chú"],
                [[g["label"], g["students"], g["checkin_rate"], g["average"], g["positive_rate"], g["neutral_rate"],
                  g["negative_rate"], HIDDEN if g["hidden"] else None] for g in await stats.breakdown(f, by)]))
    if report in ("overview", "letters"):
        data = await stats.letters(actor, f)
        tables.append(Table("Thư theo loại sự việc", ["Loại sự việc", "Số thư"],
                            [[t["name"], t["count"]] for t in data["by_type"]]))
        tables.append(Table("Xử lý thư", ["Chỉ số", "Giá trị"], [
            ["Tổng số thư trong kỳ", data["total"]],
            *[[f"Trạng thái: {label}", data["by_status"][code]] for code, label in STATUS_LABELS.items()],
            *[[f"Mức độ: {label}", data["by_severity"][code]] for code, label in SEVERITY_LABELS.items()],
            ["Tỷ lệ hoàn thành (%)", data["completion_rate"]],
            ["Thời gian phản hồi đầu tiên trung bình (giờ)", data["average_first_response_hours"]],
            ["Thời gian giải quyết trung bình (giờ)", data["average_resolution_hours"]],
        ]))
    return tables


def to_csv(tables: list[Table], info: list[list]) -> bytes:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerows([[safe(v) for v in row] for row in info])
    for table in tables:
        writer.writerow([])
        writer.writerow([table.title])
        writer.writerow(table.header)
        writer.writerows([[safe("" if v is None else v) for v in row] for row in table.rows])
    # The byte order mark makes Excel read Vietnamese letters correctly.
    return out.getvalue().encode("utf-8-sig")


def _fill_sheet(sheet, header: list[str], rows: list[list]) -> None:
    sheet.append(header)
    for row in rows:
        sheet.append([safe(v) for v in row])
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", start_color="5661B3")
        cell.alignment = Alignment(wrap_text=True, vertical="center")
    sheet.freeze_panes = "A2"
    for index, title in enumerate(header, 1):
        longest = max([len(str(title))] + [len(str(row[index - 1] or "")) for row in rows])
        sheet.column_dimensions[get_column_letter(index)].width = min(48, max(12, longest + 2))


def _to_bytes(book: Workbook) -> bytes:
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def to_xlsx(tables: list[Table], info: list[list]) -> bytes:
    book = Workbook()
    _fill_sheet(book.active, ["Báo cáo Calmi", ""], info)
    book.active.title = "Thông tin"
    for table in tables:
        sheet = book.create_sheet(table.title)
        _fill_sheet(sheet, table.header, table.rows)
        if table.chart_column and len(table.rows) > 1:
            for (cell,) in sheet.iter_rows(min_row=2, max_col=1):
                cell.number_format = "dd/mm/yyyy"
            chart = LineChart()
            chart.title, chart.height, chart.width = table.header[table.chart_column - 1], 8, 20
            chart.y_axis.scaling.min, chart.y_axis.scaling.max = 0, 100
            chart.x_axis.number_format, chart.x_axis.delete, chart.y_axis.delete = "dd/mm", False, False
            last = len(table.rows) + 1
            chart.add_data(Reference(sheet, min_col=table.chart_column, min_row=1, max_row=last), titles_from_data=True)
            chart.set_categories(Reference(sheet, min_col=1, min_row=2, max_row=last))
            chart.legend = None
            sheet.add_chart(chart, f"{get_column_letter(len(table.header) + 2)}2")
    return _to_bytes(book)


def simple_xlsx(title: str, header: list[str], rows: list[list]) -> bytes:
    book = Workbook()
    book.active.title = title
    _fill_sheet(book.active, header, rows)
    return _to_bytes(book)
