"""
Demo data for the pilot: one Admin, "PTIT School" with grades 1-5, its manager, and pupils in 2A and 3C.

    python seed_ptit_demo.py            create it (refuses when the school is already there)
    python seed_ptit_demo.py --reset    delete the demo school and its accounts first

Passwords are random and printed once; nothing in the repository holds them. Development only.
"""
import argparse
import asyncio
import json
import os
import random
from datetime import date, datetime, timedelta, timezone

import asyncpg
from dotenv import load_dotenv

from app.core.security import hash_password
from app.services.mood_service import get_vietnam_date
from app.services.student_import_service import new_password

load_dotenv()
SCHOOL_CODE = "PTIT-DEMO"
ADMIN = ("admin.calmi", "Admin Calmi")
MANAGER = ("gv.ptit", "Phạm Thu Hà")
CLASSES = [f"{grade}{letter}" for grade in range(1, 6) for letter in "ABC"]
DAYS = 60

# username, name, gender, class, how often they check in, usual mood, change over the last three weeks
PUPILS = [
    ("bao.2a", "Nguyễn Gia Bảo", "Nam", "2A", 0.95, 82, 0),
    ("an.2a", "Trần Khánh An", "Nữ", "2A", 0.92, 74, 6),
    ("minh.3c", "Lê Đức Minh", "Nam", "3C", 0.88, 72, -22),
    ("khoi.3c", "Hoàng Đăng Khôi", "Nam", "3C", 0.80, 78, -8),
    ("linh.3c", "Vũ Khánh Linh", "Nữ", "3C", 0.93, 70, -30),
    ("ngoc.3c", "Đặng Bảo Ngọc", "Nữ", "3C", 0.90, 80, -5),
    ("chi.3c", "Bùi Mai Chi", "Nữ", "3C", 0.85, 66, -18),
]
NOTES = {
    100: ["Hôm nay con được cô khen.", "Con được chơi đá cầu với các bạn."],
    80: ["Con làm bài toán đúng hết.", "Mẹ nấu món con thích."],
    60: ["Một ngày bình thường.", None],
    40: ["Con hơi buồn vì bạn không chơi cùng.", "Con bị điểm kém."],
    20: ["Con giận vì bị trêu.", "Con cãi nhau với bạn."],
}

# sender, days ago, type, title, text, severity, steps: (hours later, new status, note, shared with the pupil)
LETTERS = [
    ("linh.3c", 1, "EXCLUSION", "Các bạn không cho em chơi cùng",
     "Mấy hôm nay giờ ra chơi các bạn trong nhóm không cho em chơi cùng và nói em đi chỗ khác. Em buồn lắm ạ.", "MEDIUM", []),
    ("minh.3c", 0, "PHYSICAL", "Em bị anh lớp trên dọa",
     "Có một anh lớp 5 chặn em ở cổng sau, dọa đánh nếu em không đưa tiền ăn sáng. Em sợ đi về một mình.", "HIGH", []),
    ("chi.3c", 4, "VERBAL", "Bạn hay gọi em bằng biệt danh xấu",
     "Bạn ngồi sau em cứ gọi em bằng biệt danh em không thích, em nói rồi mà bạn vẫn gọi.", "LOW",
     [(3, "IN_PROGRESS", "Cô đã nhận được thư. Cô sẽ nói chuyện với cả lớp trong tuần này nhé.", True)]),
    ("an.2a", 9, "RUMOR", "Các bạn đồn em lấy bút của bạn",
     "Bạn em mất bút rồi các bạn bảo em lấy, nhưng em không lấy ạ.", "MEDIUM",
     [(2, "IN_PROGRESS", None, False), (26, "IN_PROGRESS", "Đã gặp cô chủ nhiệm, chiếc bút nằm trong ngăn bàn.", False),
      (30, "RESOLVED", "Chuyện đã rõ rồi, em không có lỗi gì cả. Cô chủ nhiệm đã nói lại với các bạn.", True)]),
    ("khoi.3c", 17, "CYBERBULLYING", "Bạn đăng ảnh xấu của em lên nhóm",
     "Có bạn chụp lúc em ngủ gật rồi đăng lên nhóm lớp, mọi người cười em.", "HIGH",
     [(1, "IN_PROGRESS", "Cảm ơn em đã kể. Ảnh đã được gỡ khỏi nhóm.", True), (50, "RESOLVED", None, False),
      (120, "CLOSED", "Đã trao đổi với phụ huynh hai bên.", False)]),
    ("minh.3c", 26, "OTHER", "Nhà vệ sinh tầng 2 hay bị khóa",
     "Nhà vệ sinh tầng 2 hay bị khóa giờ ra chơi nên bọn em phải chạy xuống tầng 1 ạ.", "LOW",
     [(20, "IN_PROGRESS", None, False), (44, "RESOLVED", "Bác bảo vệ sẽ mở cửa vào mọi giờ ra chơi.", True)]),
]
STATUS = {"IN_PROGRESS": "Đang xử lý", "RESOLVED": "Đã giải quyết", "CLOSED": "Đã đóng"}


def mood_on(rng: random.Random, usual: int, change: int, days_ago: int) -> int:
    value = usual + change * max(0, 21 - days_ago) / 21 + rng.gauss(0, 14)
    return min(100, max(20, round(value / 20) * 20))


async def seed(db: asyncpg.Connection, reset: bool) -> list[dict]:
    school = await db.fetchval("SELECT id FROM schools WHERE code=$1", SCHOOL_CODE)
    if school and not reset:
        raise SystemExit("Đã có dữ liệu demo. Thêm --reset để xóa trường demo cùng tài khoản của nó và tạo lại.")
    if school:
        await db.execute("DELETE FROM reports WHERE school_id=$1", school)
        await db.execute("DELETE FROM users WHERE school_id=$1", school)
        await db.execute("DELETE FROM schools WHERE id=$1", school)
    await db.execute("DELETE FROM users WHERE username=$1", ADMIN[0])

    roles = {r["code"]: r["id"] for r in await db.fetch("SELECT id, code FROM roles")}
    types = {r["code"]: r for r in await db.fetch("SELECT id, code, name FROM incident_types")}
    school = await db.fetchval(
        "INSERT INTO schools(name, code, province, address) VALUES('PTIT School', $1, 'Hà Nội', 'Dữ liệu demo') RETURNING id",
        SCHOOL_CODE)
    accounts, ids = [], {}

    async def account(username, name, role, label, school_id=None):
        password = new_password()
        ids[username] = await db.fetchval(
            "INSERT INTO users(username, full_name, password_hash, role_id, school_id, status) VALUES($1,$2,$3,$4,$5,'ACTIVE') RETURNING id",
            username, name, await asyncio.to_thread(hash_password, password), roles[role], school_id)
        accounts.append({"role": label, "name": name, "username": username, "password": password})

    await account(*ADMIN, "SYSTEM_ADMIN", "Admin hệ thống")
    await account(*MANAGER, "SCHOOL_ADMIN", "Giáo viên quản lý PTIT School", school)
    rooms = {name: await db.fetchval("INSERT INTO classes(school_id, name, grade) VALUES($1,$2,$3) RETURNING id",
                                     school, name, name[0]) for name in CLASSES}

    today = get_vietnam_date()
    rng = random.Random(2026)
    for username, name, gender, room, rate, usual, change in PUPILS:
        await account(username, name, "STUDENT", f"Học sinh {room} ({gender})", school)
        await db.execute("INSERT INTO student_profiles(user_id, gender, class_id, date_of_birth) VALUES($1,$2,$3,$4)",
                         ids[username], gender, rooms[room], date(today.year - int(room[0]) - 5, rng.randint(1, 12), rng.randint(1, 28)))
        entries = []
        for back in range(DAYS):
            if rng.random() < rate:
                mood = mood_on(rng, usual, change, back)
                entries.append((ids[username], mood, rng.choice(NOTES[mood]), today - timedelta(days=back)))
        await db.executemany("INSERT INTO mood_entries(user_id, mood_value, note, mood_date) VALUES($1,$2,$3,$4)", entries)

    now = datetime.now(timezone.utc)
    for sender, days, code, title, content, severity, steps in LETTERS:
        sent = now - timedelta(days=days, hours=2)
        report = await db.fetchval(
            "INSERT INTO reports(school_id, reporter_user_id, is_anonymous, incident_type_id, title, content, severity_level,"
            " status, submitted_at, created_at, updated_at) VALUES($1,$2,true,$3,$4,$5,$6,'NEW',$7,$7,$7) RETURNING id",
            school, ids[sender], types[code]["id"], title, content, severity, sent)
        await db.execute(
            "INSERT INTO report_ai_analyses(report_id, model_name, severity_level, risk_type, guidance, raw_result, created_at)"
            " VALUES($1,'demo',$2,$3,$4,$5,$6)", report, severity, code, "Cảm ơn em đã kể. Nếu thấy không an toàn, em hãy tìm ngay một người lớn em tin tưởng.",
            json.dumps({"response": {"receiver_guidance": "Gặp riêng để lắng nghe trước, chưa kết luận ai đúng ai sai. Báo giáo viên chủ nhiệm cùng theo dõi trong tuần."}}, ensure_ascii=False), sent)
        await db.execute(
            "INSERT INTO report_destinations(report_id, destination_type, destination_user_id, delivery_channel, status, sent_at)"
            " VALUES($1,'INTERNAL_USER',$2,'IN_APP','SENT',$3)", report, ids[MANAGER[0]], sent)
        await db.execute(
            "INSERT INTO notifications(user_id, report_id, type, title, content, is_read, created_at)"
            " VALUES($1,$2,'REPORT_RECEIVED',$3,'Bạn có một báo cáo mới cần xử lý.',$4,$5)",
            ids[MANAGER[0]], report, f"Báo cáo mới: {types[code]['name']}", bool(steps), sent)
        status = "NEW"
        for hours, target, note, shared in steps:
            at = sent + timedelta(hours=hours)
            await db.execute(
                "INSERT INTO report_status_history(report_id, from_status, to_status, changed_by_user_id, note, visible_to_reporter, changed_at)"
                " VALUES($1,$2,$3,$4,$5,$6,$7)", report, status, target, ids[MANAGER[0]], note, shared, at)
            if target != status or shared:
                await db.execute(
                    "INSERT INTO notifications(user_id, report_id, type, title, content, created_at) VALUES($1,$2,'REPORT_STATUS',$3,$4,$5)",
                    ids[sender], report, f"Thư của bạn: {STATUS[target]}",
                    f"Thư số {report} vừa được cập nhật." + (f"\n\nLời nhắn: {note}" if shared else ""), at)
            status = target
        await db.execute("UPDATE reports SET status=$2, updated_at=$3 WHERE id=$1", report, status,
                         sent + timedelta(hours=steps[-1][0]) if steps else sent)

    start = today.year if today.month >= 8 else today.year - 1
    year = await db.fetchval("INSERT INTO academic_years(name) VALUES($1) ON CONFLICT DO NOTHING RETURNING id", f"{start}-{start + 1}")
    if year:
        await db.executemany("INSERT INTO semesters(academic_year_id, name, starts_on, ends_on) VALUES($1,$2,$3,$4)", [
            (year, "Học kỳ 1", date(start, 9, 5), date(start + 1, 1, 15)),
            (year, "Học kỳ 2", date(start + 1, 1, 18), date(start + 1, 5, 31))])
    # 2A has two pupils: with the normal limit of 5 its numbers would be hidden. For the demo only.
    await db.execute("INSERT INTO system_settings(key, value, description) VALUES('stats.min_group_size','2','Mức dùng cho demo')"
                     " ON CONFLICT(key) DO UPDATE SET value='2'")
    return accounts


async def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()
    if os.environ.get("ENVIRONMENT", "development").lower() == "production":
        raise SystemExit("Dữ liệu demo bị tắt ở môi trường production")
    db = await asyncpg.connect(os.environ["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://"))
    try:
        async with db.transaction():
            accounts = await seed(db, args.reset)
    finally:
        await db.close()
    print("TÀI KHOẢN DEMO CALMI\n")
    for a in accounts:
        print(f"{a['role']}\n  Họ tên:    {a['name']}\n  Tài khoản: {a['username']}\n  Mật khẩu:  {a['password']}\n")


if __name__ == "__main__":
    asyncio.run(main())
