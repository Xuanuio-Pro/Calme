"""
Statistics for the portal's dashboards, computed from the source tables.

Privacy rules, applied here so that no endpoint or export can forget them:
- Mood numbers of a group with fewer pupils than `stats.min_group_size` are never returned.
- When hiding one group would let a reader work it out by subtraction, another group is hidden too.
- Letters are counted for a whole school only, never per grade or class.
- Notes, chats and the mood of one pupil are never read.
"""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from fastapi import HTTPException
from sqlalchemy import and_, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload

from app.core.authorization import role_code
from app.core.labels import SEVERITIES, STATUS_LABELS
from app.core.portal_settings import load_settings
from app.models.class_ import Class
from app.models.reports import IncidentType, Report, ReportStatusHistory
from app.models.school import School
from app.models.user import User
from app.services.mood_service import VN_TIMEZONE, get_vietnam_date
from app.services.report_service import report_scope

LEVELS = (100, 80, 60, 40, 20)
MAX_DAYS = 370
UNASSIGNED = "Chưa xếp lớp"


@dataclass(frozen=True)
class Filters:
    school_id: int | None
    grade: str | None
    class_id: int | None
    start: date
    end: date

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def moved(self, start: date, end: date) -> "Filters":
        return Filters(self.school_id, self.grade, self.class_id, start, end)


def make_filters(actor: User, school_id: int | None, grade: str | None, class_id: int | None,
                 start: date | None, end: date | None) -> Filters:
    if role_code(actor) != "SYSTEM_ADMIN":
        if actor.school_id is None:
            raise HTTPException(403, "Tài khoản chưa thuộc trường nào")
        if school_id is not None and school_id != actor.school_id:
            raise HTTPException(403, "Bạn không được xem dữ liệu ngoài trường mình")
        school_id = actor.school_id
    if school_id is None and (grade or class_id):
        raise HTTPException(422, "Hãy chọn trường trước khi lọc theo khối hoặc lớp")
    today = get_vietnam_date()
    end = min(end or today, today)
    start = start or end - timedelta(days=29)
    if start > end:
        raise HTTPException(422, "Ngày bắt đầu phải trước ngày kết thúc")
    if (end - start).days >= MAX_DAYS:
        raise HTTPException(422, f"Chỉ xem được tối đa {MAX_DAYS} ngày một lần")
    return Filters(school_id, grade or None, class_id, start, end)


def too_small(sizes: dict, minimum: int) -> set:
    """Keys to hide: groups below the minimum, plus the next smallest while the hidden ones together
    are still below it (otherwise total minus the visible groups gives the hidden one away)."""
    hidden = {key for key, size in sizes.items() if 0 < size < minimum}
    rest = sorted((key for key, size in sizes.items() if size >= minimum), key=lambda key: sizes[key])
    while hidden and rest and sum(sizes[key] for key in hidden) < minimum:
        hidden.add(rest.pop(0))
    return hidden


def percent(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


def mood_summary(counts: dict[int, int], total: int | None = None) -> dict:
    """Average, share per kind and counts per level; `total` is the exact sum of values if known."""
    entries = sum(counts.values())
    total = sum(level * n for level, n in counts.items()) if total is None else total
    return {
        "average": round(total / entries, 1) if entries else None,
        "entries": entries,
        "counts": {str(level): counts.get(level, 0) for level in LEVELS},
        "positive_rate": percent(counts.get(100, 0) + counts.get(80, 0), entries),
        "neutral_rate": percent(counts.get(60, 0), entries),
        "negative_rate": percent(counts.get(40, 0) + counts.get(20, 0), entries),
    }


NO_MOOD = {"average": None, "entries": None, "counts": None,
           "positive_rate": None, "neutral_rate": None, "negative_rate": None}

# Active pupils with their class. Deleted and locked accounts do not count.
PUPILS = """
    SELECT u.id, u.school_id, c.id AS class_id, c.name AS class_name, c.grade, u.last_login_at
    FROM users u
    JOIN roles r ON r.id = u.role_id AND r.code = 'STUDENT'
    LEFT JOIN student_profiles p ON p.user_id = u.id
    LEFT JOIN classes c ON c.id = p.class_id AND c.school_id = u.school_id
    WHERE u.deleted_at IS NULL AND u.status = 'ACTIVE' AND u.school_id IS NOT NULL
      AND (CAST(:school_id AS bigint) IS NULL OR u.school_id = :school_id)
      AND (CAST(:grade AS text) IS NULL OR c.grade = :grade)
      AND (CAST(:class_id AS bigint) IS NULL OR c.id = :class_id)
"""
# Values between two levels (old data) count as the nearest one.
LEVEL = "LEAST(100, GREATEST(20, (ROUND(m.mood_value / 20.0) * 20)::int))"


class StatsService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self._minimum: int | None = None

    async def minimum(self) -> int:
        if self._minimum is None:
            self._minimum = (await load_settings(self.session))["stats.min_group_size"]
        return self._minimum

    async def _rows(self, sql: str, f: Filters, **extra):
        return (await self.session.execute(text(sql), {
            "school_id": f.school_id, "grade": f.grade, "class_id": f.class_id,
            "start": f.start, "end": f.end, **extra})).mappings().all()

    # ------------------------------------------------------------------ who may be shown

    async def _hidden_groups(self, school_id: int) -> tuple[set, set]:
        """(grades, class ids) of this school whose mood numbers stay hidden, from the class sizes."""
        minimum = await self.minimum()
        everyone = Filters(school_id, None, None, date.min, date.min)
        rows = await self._rows(f"SELECT class_id, grade, count(*) AS n FROM ({PUPILS}) s GROUP BY 1, 2", everyone)
        grades: dict = defaultdict(int)
        classes: dict = defaultdict(dict)
        for row in rows:
            grades[row["grade"]] += row["n"]
            classes[row["grade"]][row["class_id"]] = row["n"]
        hidden_grades = too_small(grades, minimum)
        hidden_classes = set()
        for grade, sizes in classes.items():
            # A visible class inside a hidden grade would give the grade away.
            hidden_classes |= set(sizes) if grade in hidden_grades else too_small(sizes, minimum)
        return hidden_grades, hidden_classes

    async def _is_hidden(self, f: Filters, pupils: int) -> bool:
        if 0 < pupils < await self.minimum():
            return True
        if f.school_id is None or not (f.grade or f.class_id):
            return False
        grades, classes = await self._hidden_groups(f.school_id)
        return f.class_id in classes if f.class_id else f.grade in grades

    # ------------------------------------------------------------------ mood

    async def _mood(self, f: Filters) -> tuple[dict, int]:
        """(summary, number of pupils who recorded something)."""
        rows = await self._rows(f"""
            SELECT {LEVEL} AS level, count(*) AS n, sum(m.mood_value) AS total
            FROM mood_entries m JOIN ({PUPILS}) s ON s.id = m.user_id
            WHERE m.mood_date BETWEEN :start AND :end GROUP BY 1""", f)
        contributors = (await self._rows(f"""
            SELECT count(DISTINCT m.user_id) AS n FROM mood_entries m JOIN ({PUPILS}) s ON s.id = m.user_id
            WHERE m.mood_date BETWEEN :start AND :end""", f))[0]["n"]
        return mood_summary({r["level"]: r["n"] for r in rows}, sum(r["total"] for r in rows)), contributors

    async def overview(self, actor: User, f: Filters) -> dict:
        """Headline numbers. "Active" never looks at letters: that would show who writes them."""
        counts = (await self._rows(f"""
            SELECT count(*) AS pupils, count(*) FILTER (WHERE
                   (s.last_login_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN :start AND :end
                OR EXISTS (SELECT 1 FROM mood_entries m WHERE m.user_id = s.id AND m.mood_date BETWEEN :start AND :end)
                OR EXISTS (SELECT 1 FROM quiz_attempts q WHERE q.user_id = s.id
                           AND (q.attempted_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN :start AND :end)) AS active
            FROM ({PUPILS}) s""", f))[0]
        pupils = counts["pupils"]
        mood, contributors = await self._mood(f)
        minimum = await self.minimum()
        hidden = await self._is_hidden(f, pupils) or 0 < contributors < minimum
        before = f.moved(f.start - timedelta(days=f.days), f.start - timedelta(days=1))
        previous, previous_contributors = await self._mood(before)
        return {
            "period": {"from": f.start, "to": f.end, "days": f.days},
            "students": pupils,
            "active_students": counts["active"],
            "checkin_rate": percent(mood["entries"], pupils * f.days),
            "hidden": hidden,
            "mood": None if hidden or not contributors else mood | {"contributors": contributors},
            "previous_average": None if hidden or previous_contributors < minimum else previous["average"],
            "letters": await self._open_letters(actor, f.school_id),
        }

    async def trend(self, f: Filters) -> list[dict]:
        rows = await self._rows(f"""
            SELECT m.mood_date AS day, {LEVEL} AS level, count(*) AS n, sum(m.mood_value) AS total
            FROM mood_entries m JOIN ({PUPILS}) s ON s.id = m.user_id
            WHERE m.mood_date BETWEEN :start AND :end GROUP BY 1, 2""", f)
        counts, totals = defaultdict(dict), defaultdict(int)
        for row in rows:
            counts[row["day"]][row["level"]] = row["n"]
            totals[row["day"]] += row["total"]
        pupils = (await self._rows(f"SELECT count(*) AS n FROM ({PUPILS}) s", f))[0]["n"]
        everything = await self._is_hidden(f, pupils)
        # One entry per pupil and day, so entries are also the number of pupils.
        hidden = too_small({day: sum(c.values()) for day, c in counts.items()}, await self.minimum())
        result = []
        for offset in range(f.days):
            day = f.start + timedelta(days=offset)
            if day in counts and (everything or day in hidden):
                result.append({"date": day, "average": None, "entries": None, "counts": None, "hidden": True})
                continue
            summary = mood_summary(counts.get(day, {}), totals.get(day, 0))
            result.append({"date": day, "average": summary["average"], "entries": summary["entries"],
                           "counts": summary["counts"], "hidden": False})
        return result

    async def breakdown(self, f: Filters, by: str) -> list[dict]:
        """Compare grades or classes of one school, or schools with each other."""
        if by != "school" and f.school_id is None:
            raise HTTPException(422, "Hãy chọn trường để so sánh khối hoặc lớp")
        column = {"grade": "grade", "class": "class_id", "school": "school_id"}[by]
        sizes = {r["key"]: r["n"] for r in await self._rows(
            f"SELECT {column} AS key, count(*) AS n FROM ({PUPILS}) s GROUP BY 1", f)}
        rows = await self._rows(f"""
            SELECT s.{column} AS key, {LEVEL} AS level, count(*) AS n, sum(m.mood_value) AS total
            FROM mood_entries m JOIN ({PUPILS}) s ON s.id = m.user_id
            WHERE m.mood_date BETWEEN :start AND :end GROUP BY 1, 2""", f)
        contributors = {r["key"]: r["n"] for r in await self._rows(f"""
            SELECT s.{column} AS key, count(DISTINCT m.user_id) AS n
            FROM mood_entries m JOIN ({PUPILS}) s ON s.id = m.user_id
            WHERE m.mood_date BETWEEN :start AND :end GROUP BY 1""", f)}
        counts, totals = defaultdict(dict), defaultdict(int)
        for row in rows:
            counts[row["key"]][row["level"]] = row["n"]
            totals[row["key"]] += row["total"]

        minimum = await self.minimum()
        hidden = too_small(contributors, minimum)
        if by == "school":
            hidden |= too_small(sizes, minimum)
            query = select(School.id, School.name).order_by(School.name, School.id)
            if f.school_id is not None:
                query = query.where(School.id == f.school_id)
            groups = [(row[0], row[1], None) for row in await self.session.execute(query)]
        else:
            hidden_grades, hidden_classes = await self._hidden_groups(f.school_id)
            hidden |= hidden_grades if by == "grade" else hidden_classes
            classes = await self.classes(f.school_id)
            classes = [c for c in classes if (f.grade is None or c["grade"] == f.grade)
                       and (f.class_id is None or c["id"] == f.class_id)]
            if by == "class":
                groups = [(c["id"], c["name"], c["grade"]) for c in classes]
            else:
                groups = [(g, f"Khối {g}", g) for g in dict.fromkeys(c["grade"] for c in classes if c["grade"])]
            if sizes.get(None):
                groups.append((None, UNASSIGNED if by == "class" else "Chưa rõ khối", None))

        result = []
        for key, label, grade in groups:
            summary = NO_MOOD if key in hidden else mood_summary(counts.get(key, {}), totals.get(key, 0))
            result.append({"key": str(key) if key is not None else "0", "label": label, "grade": grade,
                           "students": sizes.get(key, 0), "hidden": key in hidden,
                           "checkin_rate": percent(sum(counts.get(key, {}).values()), sizes.get(key, 0) * f.days),
                           **summary})
        return result

    async def classes(self, school_id: int) -> list[dict]:
        rows = await self.session.execute(select(Class.id, Class.name, Class.grade).where(Class.school_id == school_id))
        sizes = {r["class_id"]: r["n"] for r in await self._rows(
            f"SELECT class_id, count(*) AS n FROM ({PUPILS}) s GROUP BY 1",
            Filters(school_id, None, None, date.min, date.min))}
        items = [{"id": r[0], "name": r[1], "grade": r[2], "students": sizes.get(r[0], 0)} for r in rows]
        # "2" before "10".
        return sorted(items, key=lambda c: (len(c["grade"] or "~~~~"), c["grade"] or "", c["name"]))

    # ------------------------------------------------------------------ letters

    def _letter_scope(self, actor: User, school_id: int | None):
        """An Admin counts every letter; a school counts only those it may read, so that a letter sent
        to an outside organisation does not show up in the school's numbers."""
        if role_code(actor) != "SYSTEM_ADMIN":
            return report_scope(actor)
        return and_(Report.deleted_at.is_(None), *([Report.school_id == school_id] if school_id else []))

    async def _open_letters(self, actor: User, school_id: int | None) -> dict:
        row = (await self.session.execute(select(
            func.count(Report.id).filter(Report.status == "NEW"),
            func.count(Report.id).filter(Report.status == "IN_PROGRESS"),
            func.count(Report.id).filter(Report.status.in_(("NEW", "IN_PROGRESS")),
                                         Report.severity_level.in_(("HIGH", "EMERGENCY"))),
        ).where(self._letter_scope(actor, school_id)))).one()
        return {"new": row[0], "in_progress": row[1], "urgent": row[2]}

    async def letters(self, actor: User, f: Filters) -> dict:
        opened = datetime.combine(f.start, time.min, VN_TIMEZONE)
        closed = datetime.combine(f.end + timedelta(days=1), time.min, VN_TIMEZONE)
        scope = and_(self._letter_scope(actor, f.school_id), Report.submitted_at >= opened, Report.submitted_at < closed)

        async def counted(column, codes):
            found = dict((await self.session.execute(
                select(column, func.count(Report.id)).where(scope).group_by(column))).tuples().all())
            return {code: found.get(code, 0) for code in codes}

        by_status = await counted(Report.status, STATUS_LABELS)
        types = await self.session.execute(
            select(IncidentType.code, IncidentType.name, func.count(Report.id))
            .join(Report, Report.incident_type_id == IncidentType.id).where(scope)
            .group_by(IncidentType.id).order_by(func.count(Report.id).desc(), IncidentType.name))

        async def average_hours(*reached):
            first = (select(ReportStatusHistory.report_id, func.min(ReportStatusHistory.changed_at).label("at"))
                     .where(*reached).group_by(ReportStatusHistory.report_id).subquery())
            seconds = await self.session.scalar(select(func.avg(func.extract("epoch", first.c.at - Report.submitted_at)))
                                                .select_from(first).join(Report, Report.id == first.c.report_id).where(scope))
            return round(float(seconds) / 3600, 1) if seconds is not None else None

        total = sum(by_status.values())
        return {
            "total": total,
            "by_type": [{"code": code, "name": name, "count": count} for code, name, count in types],
            "by_severity": await counted(Report.severity_level, SEVERITIES),
            "by_status": by_status,
            "completion_rate": percent(by_status["RESOLVED"] + by_status["CLOSED"], total),
            "average_first_response_hours": await average_hours(),
            "average_resolution_hours": await average_hours(ReportStatusHistory.to_status.in_(("RESOLVED", "CLOSED"))),
        }

    # ------------------------------------------------------------------ warnings

    async def alerts(self, actor: User, school_id: int | None) -> list[dict]:
        """Changes worth a look, from the last three weeks. Guidance for support, not a diagnosis."""
        limits = await load_settings(self.session)
        query = select(School).options(raiseload("*")).where(School.status == "ACTIVE").order_by(School.name)
        if school_id is not None:
            query = query.where(School.id == school_id)
        result = []
        for school in (await self.session.scalars(query)).all():
            result += await self._mood_alerts(school, limits, with_classes=school_id is not None)
            result += await self._letter_alerts(actor, school, limits)
        return sorted(result, key=lambda alert: alert["level"] != "high")

    async def _mood_alerts(self, school: School, limits: dict, with_classes: bool) -> list[dict]:
        today = get_vietnam_date()
        whole = Filters(school.id, None, None, today, today)
        # Newest week first.
        weeks = [whole.moved(today - timedelta(days=7 * i + 6), today - timedelta(days=7 * i)) for i in range(3)]
        groups = [(school.name, [(await self.breakdown(week, "school"))[0] for week in weeks])]
        if with_classes:
            tables = [{row["key"]: row for row in await self.breakdown(week, "class")} for week in weeks]
            groups += [(f"lớp {row['label']}", [table[key] for table in tables if key in table])
                       for key, row in tables[0].items() if key != "0"]
        result = []

        def add(kind, level, scope, title, detail):
            result.append({"type": kind, "level": level, "scope": scope, "title": title, "detail": detail})

        for name, rows in groups:
            if len(rows) < 3 or not rows[0]["students"]:
                continue
            now, before, earlier = rows
            if now["checkin_rate"] < limits["alerts.low_participation"]:
                add("LOW_PARTICIPATION", "medium", name, f"Ít ghi nhận cảm xúc: {name}",
                    f"Tỷ lệ ghi nhận 7 ngày qua là {now['checkin_rate']}%, dưới mức {limits['alerts.low_participation']}%.")
            if now["average"] is None or before["average"] is None:
                continue  # hidden, or nothing recorded
            rise = round(now["negative_rate"] - before["negative_rate"], 1)
            if rise >= limits["alerts.negative_rise"]:
                add("NEGATIVE_RISE", "high", name, f"Cảm xúc tiêu cực tăng: {name}",
                    f"Tỷ lệ tiêu cực tăng từ {before['negative_rate']}% lên {now['negative_rate']}% so với tuần trước.")
            if earlier["average"] is not None and earlier["average"] > before["average"] > now["average"] \
                    and earlier["average"] - now["average"] >= limits["alerts.average_drop"]:
                add("AVERAGE_DROP", "high", name, f"Điểm cảm xúc giảm liên tiếp: {name}",
                    f"Điểm trung bình ba tuần gần nhất: {earlier['average']}, {before['average']}, {now['average']}.")
        return result

    async def _letter_alerts(self, actor: User, school: School, limits: dict) -> list[dict]:
        now = datetime.now(VN_TIMEZONE)
        week = now - timedelta(days=7)
        recent, older = (await self.session.execute(select(
            func.count(Report.id).filter(Report.submitted_at >= week),
            func.count(Report.id).filter(Report.submitted_at < week),
        ).where(self._letter_scope(actor, school.id), Report.submitted_at >= now - timedelta(days=35)))).one()
        if recent < limits["alerts.letter_rise"] or recent < 2 * older / 4:
            return []
        return [{"type": "LETTER_RISE", "level": "medium", "scope": school.name,
                 "title": f"Số thư phản ánh tăng: {school.name}",
                 "detail": f"Có {recent} thư trong 7 ngày qua, trung bình 4 tuần trước là {older / 4:.1f} thư mỗi tuần."}]
