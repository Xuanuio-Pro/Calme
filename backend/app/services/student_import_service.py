"""Create student accounts from an Excel list: check every row first, then create all or none."""
import asyncio
import io
import re
import secrets
import unicodedata
import zipfile

from fastapi import HTTPException
from openpyxl import load_workbook
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.class_ import Class
from app.models.role import Role
from app.models.user import StudentProfile, User

HEADER = ["Họ và tên", "Giới tính", "Lớp", "Tên đăng nhập"]
MAX_ROWS = 500
MAX_BYTES = 2 * 1024 * 1024
MAX_UNPACKED = 30 * 1024 * 1024
GENDERS = {"nam": "Nam", "nữ": "Nữ", "nu": "Nữ", "khác": "Khác", "khac": "Khác"}
USERNAME = re.compile(r"[A-Za-z0-9_.-]{3,50}")
# Without letters and digits that look alike.
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"


def new_password() -> str:
    return "-".join("".join(secrets.choice(ALPHABET) for _ in range(4)) for _ in range(3))


def plain(value: str) -> str:
    """Lower case letters and digits only: 'Đỗ Văn' -> 'dovan'."""
    folded = unicodedata.normalize("NFD", value.lower().replace("đ", "d"))
    return "".join(ch for ch in folded if ch.isascii() and ch.isalnum())


def suggest_username(full_name: str, class_name: str, taken: set[str]) -> str:
    words = [plain(w) for w in full_name.split()]
    base = (words[-1] + "".join(w[:1] for w in words[:-1]) + "." + plain(class_name))[:40] if words else "hocsinh"
    base = base if len(base) >= 3 else base + ".hs"
    name, number = base, 1
    while name in taken:
        number += 1
        name = f"{base}{number}"
    return name


def read_rows(content: bytes) -> list[tuple[int, list[str]]]:
    """(row number in Excel, the four cells as text) for every row that is not empty."""
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "File quá lớn (tối đa 2 MB)")
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            if sum(item.file_size for item in archive.infolist()) > MAX_UNPACKED:
                raise HTTPException(413, "File quá lớn sau khi giải nén")
        sheet = load_workbook(io.BytesIO(content), read_only=True, data_only=True).worksheets[0]
        rows = []
        for number, cells in enumerate(sheet.iter_rows(max_col=len(HEADER), values_only=True), 1):
            values = ["" if v is None else " ".join(str(v).split()) for v in cells]
            values += [""] * (len(HEADER) - len(values))
            if any(values):
                rows.append((number, values))
            if len(rows) > MAX_ROWS + 1:
                raise HTTPException(422, f"Mỗi lần nhập tối đa {MAX_ROWS} học sinh")
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(422, "Không đọc được file. Hãy dùng file Excel .xlsx theo mẫu")
    if not rows or [plain(v) for v in rows[0][1][:3]] != [plain(v) for v in HEADER[:3]]:
        raise HTTPException(422, "Dòng đầu phải có các cột: " + ", ".join(HEADER))
    if len(rows) == 1:
        raise HTTPException(422, "File chưa có học sinh nào")
    return rows[1:]


async def import_students(db: AsyncSession, school_id: int, content: bytes, dry_run: bool) -> dict:
    """The caller commits. Passwords exist only in the returned value."""
    rows = await asyncio.to_thread(read_rows, content)
    classes = {plain(name): (cid, name) for cid, name in
               (await db.execute(select(Class.id, Class.name).where(Class.school_id == school_id))).tuples()}
    taken = {name.lower() for name in await db.scalars(select(User.username).where(User.username.is_not(None)))}
    errors, pupils = [], []
    for number, (full_name, gender, class_name, username) in rows:
        problems = []
        if not 2 <= len(full_name) <= 100:
            problems.append("Họ và tên cần từ 2 đến 100 ký tự")
        if gender and gender.lower() not in GENDERS:
            problems.append("Giới tính chỉ nhận Nam, Nữ hoặc Khác")
        room = classes.get(plain(class_name))
        if room is None:
            problems.append(f"Không có lớp {class_name} trong trường" if class_name else "Chưa điền lớp")
        if username and not USERNAME.fullmatch(username):
            problems.append("Tên đăng nhập chỉ gồm chữ không dấu, số và . _ - (3 đến 50 ký tự)")
        elif username.lower() in taken:
            problems.append(f"Tên đăng nhập {username} đã có người dùng")
        if problems:
            errors.append({"row": number, "message": ". ".join(problems)})
            continue
        username = username or suggest_username(full_name, room[1], taken)
        taken.add(username.lower())
        pupils.append({"full_name": full_name, "gender": GENDERS.get(gender.lower()), "class": room, "username": username})

    result = {"valid": len(pupils), "created": 0, "errors": errors}
    if errors or dry_run:
        return result
    role_id = await db.scalar(select(Role.id).where(Role.code == "STUDENT"))
    passwords = [new_password() for _ in pupils]
    # bcrypt releases the interpreter lock, so threads really run side by side.
    hashes = await asyncio.gather(*(asyncio.to_thread(hash_password, p) for p in passwords))
    users = [User(school_id=school_id, role_id=role_id, full_name=p["full_name"], username=p["username"],
                  password_hash=h, status="ACTIVE") for p, h in zip(pupils, hashes)]
    db.add_all(users)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Có tên đăng nhập vừa được người khác dùng. Hãy thử lại")
    db.add_all([StudentProfile(user_id=u.id, gender=p["gender"], class_id=p["class"][0]) for u, p in zip(users, pupils)])
    await db.flush()
    return result | {"created": len(users), "accounts": [
        {"full_name": p["full_name"], "class_name": p["class"][1], "username": p["username"], "password": password}
        for p, password in zip(pupils, passwords)]}
