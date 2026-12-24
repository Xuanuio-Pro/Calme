"""
Administration screens: members of a school, invite codes, schools and support organisations.

SCHOOL_ADMIN always works on their own school; SYSTEM_ADMIN picks one or sees everything.
"""
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload

from app.core.audit import audit
from app.core.authorization import require_school, require_user_access, role_code, validate_user_assignment
from app.core.database import get_db
from app.core.deps import require_roles
from app.models.class_ import Class
from app.models.role import Role
from app.models.school import School
from app.models.support_organization import SupportOrganization
from app.models.user import StudentProfile, TeacherProfile, User
from app.schemas.common import api_list_response, api_response
from app.schemas.password import NewPassword
from app.schemas.user import StudentProfileCreate, TeacherProfileCreate, UserCreate, UserUpdate
from app.services.export_service import XLSX, simple_xlsx
from app.services.student_import_service import HEADER, MAX_BYTES, import_students
from app.services.user_service import UserService

router = APIRouter(prefix="/manage", tags=["Administration"])
Admin = Depends(require_roles("SCHOOL_ADMIN", "SYSTEM_ADMIN"))
SystemAdmin = Depends(require_roles("SYSTEM_ADMIN"))
RoleCode = Literal["STUDENT", "TEACHER", "COUNSELOR", "SCHOOL_ADMIN", "SYSTEM_ADMIN", "ORGANIZATION"]
Gender = Literal["Nam", "Nữ", "Khác"]


class MemberCreate(BaseModel):
    role: RoleCode
    full_name: str = Field(..., min_length=2, max_length=100)
    username: str = Field(..., min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: EmailStr | None = None
    password: NewPassword
    school_id: int | None = None
    support_org_id: int | None = None
    class_id: int | None = None
    gender: Gender | None = None
    position: str | None = Field(None, max_length=100)


class MemberUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=100)
    status: Literal["ACTIVE", "SUSPENDED"] | None = None
    role: RoleCode | None = None
    password: NewPassword | None = None
    class_id: int | None = None
    gender: Gender | None = None
    position: str | None = Field(None, max_length=100)


class OrganizationInput(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    type: Literal["HOTLINE", "NGO", "GOV", "CHILD_PROTECTION"] = "NGO"
    description: str | None = Field(None, max_length=1000)
    phone: str | None = Field(None, max_length=50)
    email: EmailStr | None = None
    is_active: bool = True


async def _school(actor: User, db: AsyncSession, school_id: int | None) -> School:
    school_id = actor.school_id if role_code(actor) == "SCHOOL_ADMIN" and school_id is None else school_id
    require_school(actor, school_id)
    school = await db.scalar(select(School).options(raiseload("*")).where(School.id == school_id))
    if not school:
        raise HTTPException(404, "Trường không tồn tại")
    return school


async def _role_id(db: AsyncSession, code: str) -> int:
    return await db.scalar(select(Role.id).where(Role.code == code))


async def _member_counts(db: AsyncSession, *conditions) -> dict[tuple[int, str], int]:
    rows = await db.execute(select(User.school_id, Role.code, func.count(User.id)).join(Role)
        .where(User.deleted_at.is_(None), User.status == "ACTIVE", *conditions).group_by(User.school_id, Role.code))
    return {(r[0], r[1]): r[2] for r in rows}


def _school_data(school: School, counts: dict) -> dict:
    return {
        "id": school.id, "name": school.name, "code": school.code, "address": school.address,
        "province": school.province, "phone": school.phone, "email": school.email, "status": school.status,
        "invite_code": school.invite_code,
        "members": {code: counts.get((school.id, code), 0)
                    for code in ("STUDENT", "TEACHER", "COUNSELOR", "SCHOOL_ADMIN")},
    }


# ------------------------------------------------------------------ schools

@router.get("/school")
async def get_school(school_id: int | None = Query(None), actor: User = Admin, db: AsyncSession = Depends(get_db)):
    school = await _school(actor, db, school_id)
    return api_response(data=_school_data(school, await _member_counts(db, User.school_id == school.id)))


@router.post("/school/rotate-code")
async def rotate_invite_code(school_id: int | None = Query(None), actor: User = Admin,
                             db: AsyncSession = Depends(get_db)):
    """The old code stops working; people who already joined are not affected."""
    school = await _school(actor, db, school_id)
    code = await db.scalar(update(School).where(School.id == school.id)
        .values(invite_code=text("new_invite_code()")).returning(School.invite_code)
        .execution_options(synchronize_session=False))
    audit(db, actor, "school.code", school.name, school_id=school.id)
    await db.commit()
    return api_response(data={"invite_code": code}, message="Đã tạo mã trường mới")


@router.get("/schools")
async def list_schools(q: str | None = Query(None, max_length=100), skip: int = Query(0, ge=0),
                       limit: int = Query(50, ge=1, le=100), actor: User = SystemAdmin,
                       db: AsyncSession = Depends(get_db)):
    conditions = [or_(School.name.icontains(q, autoescape=True), School.code.icontains(q, autoescape=True))] if q else []
    total = await db.scalar(select(func.count(School.id)).where(*conditions))
    schools = (await db.scalars(select(School).options(raiseload("*")).where(*conditions)
                                .order_by(School.name, School.id).offset(skip).limit(limit))).all()
    counts = await _member_counts(db, User.school_id.in_([s.id for s in schools])) if schools else {}
    return api_list_response(data=[_school_data(s, counts) for s in schools], total=total)


# ------------------------------------------------------------------ members

def _member_query():
    return (select(User.id, User.full_name, User.username, User.email, User.status, User.last_login_at,
                   User.school_id, User.support_org_id, Role.code, Class.id, Class.name,
                   TeacherProfile.position, School.name, SupportOrganization.name, StudentProfile.gender)
            .join(Role, Role.id == User.role_id)
            .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
            .outerjoin(Class, Class.id == StudentProfile.class_id)
            .outerjoin(TeacherProfile, TeacherProfile.user_id == User.id)
            .outerjoin(School, School.id == User.school_id)
            .outerjoin(SupportOrganization, SupportOrganization.id == User.support_org_id)
            .where(User.deleted_at.is_(None)))


def _member_data(row) -> dict:
    keys = ("id", "full_name", "username", "email", "status", "last_login_at", "school_id", "support_org_id",
            "role", "class_id", "class_name", "position", "school_name", "organization_name", "gender")
    return dict(zip(keys, row))


@router.get("/members")
async def list_members(
    school_id: int | None = Query(None),
    support_org_id: int | None = Query(None),
    role: RoleCode | None = Query(None),
    class_id: int | None = Query(None),
    q: str | None = Query(None, max_length=100, description="Name, username or email"),
    skip: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    actor: User = Admin,
    db: AsyncSession = Depends(get_db),
):
    query = _member_query()
    if role_code(actor) == "SCHOOL_ADMIN":
        school_id = (await _school(actor, db, school_id)).id
    if school_id is not None:
        query = query.where(User.school_id == school_id)
    if support_org_id is not None:
        query = query.where(User.support_org_id == support_org_id)
    if role:
        query = query.where(Role.code == role)
    if class_id is not None:
        query = query.where(StudentProfile.class_id == class_id)
    if q and q.strip():
        needle = q.strip()
        query = query.where(or_(*(column.icontains(needle, autoescape=True)
                                  for column in (User.full_name, User.username, User.email))))
    total = await db.scalar(select(func.count()).select_from(query.with_only_columns(User.id).subquery()))
    rows = await db.execute(query.order_by(User.full_name, User.id).offset(skip).limit(limit))
    return api_list_response(data=[_member_data(r) for r in rows], total=total)


async def _member(db: AsyncSession, user_id: int) -> dict:
    return _member_data((await db.execute(_member_query().where(User.id == user_id))).one())


@router.post("/members", status_code=201)
async def create_member(data: MemberCreate, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    fields = data.model_dump(exclude={"role", "class_id", "gender", "position", "school_id", "support_org_id"})
    fields["role_id"] = await _role_id(db, data.role)
    if role_code(actor) == "SCHOOL_ADMIN":
        fields["school_id"] = actor.school_id if data.school_id is None else data.school_id
    elif data.role not in {"SYSTEM_ADMIN", "ORGANIZATION"}:
        if data.school_id is None:
            raise HTTPException(422, "Hãy chọn trường cho tài khoản này")
        fields["school_id"] = (await _school(actor, db, data.school_id)).id
    if data.support_org_id is not None:
        fields["support_org_id"] = data.support_org_id
    if data.role == "STUDENT":
        fields["student_profile"] = StudentProfileCreate(class_id=data.class_id, gender=data.gender)
    elif data.role in {"TEACHER", "COUNSELOR"}:
        fields["teacher_profile"] = TeacherProfileCreate(position=data.position)
    payload = UserCreate(**fields)
    await validate_user_assignment(actor, payload, db)
    audit(db, actor, "member.create", data.username, data.role, fields.get("school_id"))
    try:
        user = await UserService(db).create_user_with_profile(payload)
    except ValueError:
        raise HTTPException(400, "Tên đăng nhập hoặc email đã được sử dụng")
    return api_response(data=await _member(db, user.id), message="Đã tạo tài khoản", status_code=201)


async def _target(db: AsyncSession, actor: User, user_id: int) -> User:
    target = await UserService(db).get_user(user_id)
    if not target:
        raise HTTPException(404, "Người dùng không tồn tại")
    if target.id == actor.id:
        raise HTTPException(400, "Bạn không thể tự thay đổi tài khoản quản trị của mình ở đây")
    require_user_access(actor, target, write=True)
    return target


@router.patch("/members/{user_id}")
async def update_member(user_id: int, data: MemberUpdate, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    target = await _target(db, actor, user_id)
    fields = data.model_dump(exclude_unset=True, exclude={"role", "class_id", "gender", "position"})
    fields = {key: value for key, value in fields.items() if value is not None}
    final_role = data.role or role_code(target)
    if data.role and data.role != role_code(target):
        if "ORGANIZATION" in {data.role, role_code(target)}:
            raise HTTPException(422, "Hãy tạo tài khoản mới cho vai trò tổ chức")
        if data.role not in {"SYSTEM_ADMIN"} and target.school_id is None:
            raise HTTPException(422, "Tài khoản chưa thuộc trường nào")
        fields["role_id"] = await _role_id(db, data.role)
    if "class_id" in data.model_fields_set:
        if final_role != "STUDENT":
            raise HTTPException(422, "Chỉ học sinh mới xếp lớp")
        if data.class_id is not None and target.school_id != await db.scalar(
                select(Class.school_id).where(Class.id == data.class_id)):
            raise HTTPException(422, "Lớp học không thuộc trường đã chọn")
    changed = [label for key, label in (("full_name", "họ tên"), ("status", "trạng thái"), ("role", "vai trò"),
               ("password", "mật khẩu"), ("class_id", "lớp"), ("gender", "giới tính"), ("position", "chức vụ"))
               if key in data.model_fields_set]
    audit(db, actor, "member.update", target.username or target.full_name, "Đổi " + ", ".join(changed), target.school_id)
    if fields:
        payload = UserUpdate(**fields)
        await validate_user_assignment(actor, payload, db, target)
        await UserService(db).update_user(user_id, payload)
    for model, column, wanted in ((StudentProfile, "class_id", final_role == "STUDENT"),
                                  (StudentProfile, "gender", final_role == "STUDENT"),
                                  (TeacherProfile, "position", final_role in {"TEACHER", "COUNSELOR"})):
        if wanted and column in data.model_fields_set:
            value = getattr(data, column)
            result = await db.execute(update(model).where(model.user_id == user_id).values({column: value}))
            if not result.rowcount:
                db.add(model(user_id=user_id, **{column: value}))
                await db.flush()
    await db.commit()
    return api_response(data=await _member(db, user_id), message="Đã cập nhật tài khoản")


@router.delete("/members/{user_id}/school")
async def remove_from_school(user_id: int, actor: User = Admin, db: AsyncSession = Depends(get_db)):
    """Take somebody out of the school; the account itself stays."""
    target = await _target(db, actor, user_id)
    if target.school_id is None:
        raise HTTPException(400, "Người này không thuộc trường nào")
    if role_code(target) == "SCHOOL_ADMIN":
        raise HTTPException(400, "Hãy đổi vai trò trước khi đưa quản trị trường ra khỏi trường")
    audit(db, actor, "member.remove", target.username or target.full_name, school_id=target.school_id)
    await UserService(db).update_user(user_id, UserUpdate(school_id=None))
    return api_response(message="Đã đưa thành viên ra khỏi trường")


@router.get("/students/template")
async def student_template(actor: User = Admin):
    content = simple_xlsx("Học sinh", HEADER, [["Nguyễn Văn An", "Nam", "2A", ""], ["Trần Thị Bình", "Nữ", "3C", "binh.3c"]])
    return Response(content, media_type=XLSX,
                    headers={"Content-Disposition": 'attachment; filename="mau-danh-sach-hoc-sinh.xlsx"'})


@router.post("/students/import")
async def import_student_list(file: UploadFile = File(...), school_id: int | None = Query(None),
                              dry_run: bool = Query(True), actor: User = Admin, db: AsyncSession = Depends(get_db)):
    """Check the list, and with dry_run=false create every account. The passwords are shown only this once."""
    school = await _school(actor, db, school_id)
    result = await import_students(db, school.id, await file.read(MAX_BYTES + 1), dry_run)
    if result["created"]:
        audit(db, actor, "students.import", school.name, f"{result['created']} học sinh", school.id)
        await db.commit()
    return api_response(data=result, message=f"Đã tạo {result['created']} tài khoản" if result["created"] else "")


# ------------------------------------------------------------------ support organisations

def _organization_data(org: SupportOrganization, members: int) -> dict:
    return {"id": org.id, "name": org.name, "type": org.type, "description": org.description,
            "phone": org.phone, "email": org.email, "is_active": org.is_active, "member_count": members}


async def _organization_members(db: AsyncSession) -> dict[int, int]:
    rows = await db.execute(select(User.support_org_id, func.count(User.id)).where(
        User.support_org_id.is_not(None), User.status == "ACTIVE", User.deleted_at.is_(None))
        .group_by(User.support_org_id))
    return {org_id: count for org_id, count in rows.all()}


@router.get("/organizations")
async def list_organizations(actor: User = SystemAdmin, db: AsyncSession = Depends(get_db)):
    members = await _organization_members(db)
    orgs = await db.scalars(select(SupportOrganization).options(raiseload("*")).order_by(SupportOrganization.name))
    return api_list_response(data=[_organization_data(o, members.get(o.id, 0)) for o in orgs])


@router.post("/organizations", status_code=201)
async def create_organization(data: OrganizationInput, actor: User = SystemAdmin, db: AsyncSession = Depends(get_db)):
    org = SupportOrganization(**data.model_dump())
    db.add(org)
    await db.commit()
    await db.refresh(org)
    return api_response(data=_organization_data(org, 0), message="Đã tạo tổ chức", status_code=201)


@router.put("/organizations/{org_id}")
async def update_organization(org_id: int, data: OrganizationInput, actor: User = SystemAdmin,
                              db: AsyncSession = Depends(get_db)):
    org = await db.scalar(select(SupportOrganization).options(raiseload("*")).where(SupportOrganization.id == org_id))
    if not org:
        raise HTTPException(404, "Tổ chức không tồn tại")
    for key, value in data.model_dump().items():
        setattr(org, key, value)
    await db.commit()
    await db.refresh(org)
    return api_response(data=_organization_data(org, (await _organization_members(db)).get(org_id, 0)),
                        message="Đã cập nhật tổ chức")
