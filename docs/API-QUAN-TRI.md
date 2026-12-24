# API cổng quản trị

Hợp đồng giữa backend (nhánh `claude/backend-quan-tri`) và web (nhánh `codex/web-quan-tri`).
Mọi đường dẫn có tiền tố `/api/v1`. Trả lời theo khuôn sẵn có: `{status_code, success, data, message, total?}`.
Lỗi: `detail` là chuỗi hoặc `{message}`; `web/src/api/client.js` đã xử lý.

## Vai trò

| Role | Tên hiển thị | Phạm vi |
| --- | --- | --- |
| `STUDENT` | Học sinh | App học sinh, không vào cổng quản trị |
| `SCHOOL_ADMIN` | Giáo viên quản lý | Đúng một trường, theo `school_id` của tài khoản |
| `SYSTEM_ADMIN` | Admin hệ thống | Mọi trường |
| `TEACHER`, `COUNSELOR`, `ORGANIZATION` | như cũ | Giữ màn hình thư và tin tức như cũ, không có dashboard (403) |

## Nguyên tắc riêng tư mà giao diện phải theo

- `hidden: true` nghĩa là nhóm có quá ít học sinh nên máy chủ đã bỏ số liệu cảm xúc (`null`). Hiện "Nhóm quá ít học sinh để hiển thị", **không** hiện số 0.
- Thư chỉ thống kê ở mức toàn trường. Không có thống kê thư theo khối hay lớp.
- Không màn hình nào hiện ghi chú nhật ký, nội dung chat, hoặc cảm xúc của một học sinh cụ thể.
- Danh sách học sinh chỉ có số ngày ghi nhận, không có điểm cảm xúc.
- Ngoại lệ duy nhất: khi tin nhắn chat có dấu hiệu tự hại, giáo viên quản lý được báo **tên và lớp** của học sinh (xem "Cảnh báo tự hại"). Nội dung chat vẫn không hiện ở đâu.

## Cảnh báo tự hại

- Thông báo loại `CHAT_RISK`, tạo trước khi AI viết câu trả lời. Người nhận: mọi `SCHOOL_ADMIN` đang hoạt động của trường; nếu không có ai thì `SYSTEM_ADMIN`.
- Mỗi học sinh tối đa một cảnh báo trong 6 giờ, trừ khi mức độ tăng từ cao lên khẩn cấp.
- `GET /notifications/user/{id}/unread-count` trả thêm `student_at_risk`: `true` khi còn cảnh báo chưa đọc. Cổng quản trị hiện băng đỏ ở mọi trang.
- Nếu email đang bật, người nhận có thêm email báo đăng nhập, không nêu tên học sinh.
- Admin tắt được bằng cấu hình `alerts.chat_risk`. Xóa tài khoản học sinh sẽ xóa luôn cảnh báo về em đó.
- Không áp dụng cho trò chuyện bằng giọng nói: âm thanh đi thẳng tới nhà cung cấp AI, máy chủ không đọc được.

## Bộ lọc chung

Các API `dashboard/*` nhận query: `school_id` (chỉ `SYSTEM_ADMIN`; bỏ trống là toàn hệ thống), `grade`, `class_id`, `from`, `to`
(`YYYY-MM-DD`, mặc định 30 ngày gần nhất, tối đa 370 ngày). `SCHOOL_ADMIN` gửi `school_id` trường khác nhận 403.

Mức cảm xúc là khóa chuỗi: `"100"` Rất vui, `"80"` Vui, `"60"` Bình thường, `"40"` Buồn, `"20"` Tức giận.
Tích cực = 100 + 80, trung tính = 60, tiêu cực = 40 + 20. Mọi tỷ lệ là phần trăm 0–100, một chữ số thập phân.

## Dashboard (`SCHOOL_ADMIN`, `SYSTEM_ADMIN`)

### `GET /dashboard/filters?school_id=`
```json
{"school": {"id": 1, "name": "PTIT School"},
 "schools": [{"id": 1, "name": "PTIT School"}],
 "grades": ["1", "2"],
 "classes": [{"id": 5, "name": "2A", "grade": "2", "students": 2}],
 "semesters": [{"id": 1, "year": "2026-2027", "name": "Học kỳ 1", "starts_on": "2026-09-05", "ends_on": "2027-01-15", "current": true}],
 "min_group_size": 5}
```
`school` là `null` khi Admin chưa chọn trường (khi đó `grades`, `classes` rỗng). `schools` chỉ có với Admin.

### `GET /dashboard/overview`
```json
{"period": {"from": "2026-11-25", "to": "2026-12-24", "days": 30},
 "students": 7, "active_students": 7, "checkin_rate": 82.4, "hidden": false,
 "mood": {"average": 64.2, "entries": 173, "contributors": 7,
          "counts": {"100": 20, "80": 50, "60": 48, "40": 35, "20": 20},
          "positive_rate": 40.5, "neutral_rate": 27.7, "negative_rate": 31.8},
 "previous_average": 67.0,
 "letters": {"new": 2, "in_progress": 2, "urgent": 1}}
```
`mood` là `null` nếu `hidden` hoặc chưa có dữ liệu. `letters` là số thư đang mở của cả trường, không theo lớp, khối hay thời gian.

### `GET /dashboard/mood/trend`
Danh sách theo ngày, đủ mọi ngày trong kỳ:
```json
[{"date": "2026-12-01", "average": 66.0, "entries": 7, "counts": {"100": 1, "80": 2, "60": 2, "40": 1, "20": 1}, "hidden": false}]
```
Ngày không có ai ghi nhận: `entries: 0`, `average: null`. Ngày bị ẩn: `hidden: true`, `average`, `entries`, `counts` đều `null`.

### `GET /dashboard/mood/breakdown?by=grade|class|school`
`school` chỉ dành cho Admin.
```json
[{"key": "5", "label": "2A", "grade": "2", "students": 2, "hidden": false, "checkin_rate": 90.0,
  "average": 71.0, "entries": 54, "counts": {}, "positive_rate": 55.0, "neutral_rate": 20.0, "negative_rate": 25.0}]
```
Lớp chưa có học sinh vẫn có trong danh sách với `students: 0`, `average: null`.

### `GET /dashboard/letters`
Theo `school_id`, `from`, `to`; bỏ qua `grade`, `class_id`.
```json
{"total": 6, "by_type": [{"code": "VERBAL", "name": "Bị trêu chọc, xúc phạm", "count": 2}],
 "by_severity": {"UNASSESSED": 0, "LOW": 1, "MEDIUM": 2, "HIGH": 2, "EMERGENCY": 1},
 "by_status": {"NEW": 2, "IN_PROGRESS": 2, "RESOLVED": 1, "CLOSED": 1},
 "completion_rate": 33.3, "average_first_response_hours": 5.2, "average_resolution_hours": 40.0}
```

### `GET /dashboard/alerts`
```json
[{"type": "NEGATIVE_RISE", "level": "high", "scope": "3C", "title": "Cảm xúc tiêu cực tăng ở lớp 3C", "detail": "..."}]
```
`type`: `NEGATIVE_RISE`, `AVERAGE_DROP`, `LOW_PARTICIPATION`, `LETTER_RISE`. `level`: `high` hoặc `medium`. Tính trực tiếp từ dữ liệu 21 ngày gần nhất (thư: 35 ngày), không lưu. Không kèm `school_id` thì Admin chỉ thấy cảnh báo mức trường.

### `GET /dashboard/students?q=&grade=&class_id=&from=&to=&skip=&limit=`
```json
[{"id": 9, "full_name": "...", "username": "...", "gender": "Nam", "class_id": 5, "class_name": "2A", "grade": "2",
  "status": "ACTIVE", "checkin_days": 25, "last_checkin_on": "2026-12-24"}]
```
Có `total`. `class_id=0` lọc học sinh chưa xếp lớp. Tạo, sửa, chuyển lớp: dùng `POST/PATCH /manage/members` sẵn có (nay nhận thêm `gender`: `Nam`, `Nữ`, `Khác`).

### `GET /dashboard/export?report=&format=`
`report`: `overview`, `mood`, `classes`, `letters`. `format`: `xlsx` hoặc `csv`. Nhận bộ lọc chung. Trả file nhị phân kèm `Content-Disposition`; web tải bằng `apiClient` với `responseType: 'blob'`. Mỗi lần xuất được ghi nhật ký.
Bản PDF do web làm bằng khổ in của trình duyệt (`window.print()` với CSS `@media print`).

## Nhập học sinh từ Excel (`SCHOOL_ADMIN`, `SYSTEM_ADMIN`)

- `GET /manage/students/template`: file `.xlsx` mẫu, cột `Họ và tên`, `Giới tính`, `Lớp`, `Tên đăng nhập` (cột cuối có thể để trống).
- `POST /manage/students/import?school_id=&dry_run=true`, multipart `file` (tối đa 500 dòng). Có một dòng lỗi thì không tạo tài khoản nào. Tạo nhiều tài khoản mất tới khoảng một phút, web cần đặt `timeout` ít nhất 120 giây.
```json
{"valid": 30, "created": 0, "errors": [{"row": 4, "message": "Không có lớp 9Z trong trường"}],
 "accounts": [{"full_name": "...", "class_name": "2A", "username": "...", "password": "..."}]}
```
`accounts` chỉ có khi `dry_run=false`. Mật khẩu chỉ trả về đúng một lần này, giao diện phải cho tải về ngay.

## Admin hệ thống (`SYSTEM_ADMIN`)

- `GET /admin/overview` nhận `from`, `to`:
```json
{"schools": 1, "active_schools": 1, "teachers": 1, "students": 7, "active_users": 8,
 "ai": {"configured": true, "provider": "gemini", "model": "..."}, "email": {"enabled": false}}
```
  Số liệu cảm xúc và thư toàn hệ thống lấy từ `dashboard/*` không kèm `school_id`; so sánh trường dùng `breakdown?by=school`.
- `GET /admin/settings` → `[{"key", "label", "description", "type": "int|bool", "value", "default", "min", "max"}]`
- `PUT /admin/settings` body `{"values": {"stats.min_group_size": 5}}` → danh sách như trên. Sai giá trị trả 422.
- `GET /admin/academic-years` → `[{"id", "name", "semesters": [{"id", "name", "starts_on", "ends_on"}]}]`
- `POST /admin/academic-years`, `PUT /admin/academic-years/{id}` body `{"name", "semesters": [{"name", "starts_on", "ends_on"}]}`; `DELETE /admin/academic-years/{id}`
- `GET /admin/incident-types` → `[{"id", "code", "name", "is_active"}]`; `POST` body `{"name"}`; `PUT /admin/incident-types/{id}` body `{"name", "is_active"}`
- `GET /admin/audit-logs?action=&skip=&limit=` → `[{"id", "at", "actor", "role", "action", "label", "target", "detail"}]`, có `total`.
- Trường, tài khoản, tổ chức: dùng `/manage/*` và `/schools/*` sẵn có. Khóa trường: `PUT /schools/{id}` body `{"status": "INACTIVE"}` (chỉ Admin); giáo viên và học sinh của trường đó không đăng nhập được cho tới khi mở lại.

## Hòm thư

Dùng `/inbox/reports/*` sẵn có, thêm:
- `GET /inbox/reports/?q=`: tìm theo tiêu đề hoặc mã thư.
- `PATCH /inbox/reports/{id}/severity` body `{"severity_level": "HIGH", "note": "lý do"}`: người xử lý sửa mức độ AI gợi ý, trả chi tiết thư.
- Admin hệ thống vẫn chỉ mở được thư **chưa có nơi tiếp nhận**; với thư của trường, Admin chỉ thấy số liệu tổng hợp.
