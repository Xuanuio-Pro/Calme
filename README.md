# Calmi

Calmi là nền tảng hỗ trợ sức khỏe tinh thần và phòng chống bắt nạt học đường cho học sinh. Các chức năng chính gồm nhật ký cảm xúc, chatbot AI bằng chữ và giọng nói, quiz theo level, thư ẩn danh gửi ban quản trị, danh bạ khẩn cấp và thông báo.

Repo này gồm ba phần của cùng một hệ thống:

| Thư mục | Vai trò | Công nghệ |
| --- | --- | --- |
| [`backend/`](backend/) | API, xác thực, nghiệp vụ, AI, lưu trữ | Python 3.12, FastAPI, SQLAlchemy async, PostgreSQL, OpenAI, Resend |
| [`web/`](web/) | Giao diện web ưu tiên điện thoại | React 19, Vite 7, Tailwind CSS, Axios |
| [`mobile/`](mobile/) | App Android/iOS bọc web trong WebView | Flutter, `webview_flutter`, `url_launcher`, `permission_handler` |

App mobile không chứa giao diện riêng. Nó mở web theo địa chỉ `APP_WEB_URL` truyền vào lúc build, nên web và API phải chạy ở một địa chỉ mà điện thoại truy cập được.

```text
Điện thoại (Flutter WebView) ──► web (React, cổng 3000) ──► API (FastAPI, cổng 8000) ──► PostgreSQL
                                                              └──► OpenAI (chat, voice, tóm tắt)
```

## Chạy toàn bộ hệ thống ở máy local

Yêu cầu: Docker Desktop.

```bash
docker compose up --build
```

| Dịch vụ | Địa chỉ |
| --- | --- |
| Web | http://localhost:13000 |
| API docs | http://localhost:18000/docs |
| Health | http://localhost:18000/health |

Lần chạy đầu, API tự tạo schema, chạy migration, nạp bộ quiz và các lời nhắn hằng ngày nếu database còn trống. Sau đó đăng ký một tài khoản ngay trên web là dùng được.

Các biến tuỳ chọn, đặt trong shell hoặc file `.env` ở thư mục gốc (file này không được commit):

| Biến | Mặc định | Ghi chú |
| --- | --- | --- |
| `OPENAI_API_KEY` | trống | Thiếu key thì chat, voice và tóm tắt cảm xúc báo "tạm ngưng"; các chức năng khác vẫn chạy |
| `API_PORT`, `WEB_PORT` | `18000`, `13000` | Đổi cổng thì phải `--build` lại, vì bundle web nhúng sẵn URL API |
| `POSTGRES_PASSWORD`, `SECRET_KEY` | giá trị dev | Chỉ dùng cho máy local |

Muốn có thêm dữ liệu mẫu (trường, tài khoản demo, nội dung học tập):

```bash
docker compose exec api python db_init.py --seed
```

Seed tạo các tài khoản `student01`, `teacher01`, `admin01`... với mật khẩu `Password123!`. Chỉ dùng ở môi trường dev.

`docker-compose.yml` ở thư mục gốc chỉ dành cho phát triển. Cấu hình production (HTTPS, secret, email, CORS, backup) xem [backend/FOUNDATION.md](backend/FOUNDATION.md) và [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md).

## Chạy app Android trên emulator

Yêu cầu: Flutter (đã kiểm thử với 3.47.7), Android SDK và NDK `28.2.13676358` (Gradle tự yêu cầu đúng bản này).

```bash
docker compose up -d
adb reverse tcp:13000 tcp:13000
adb reverse tcp:18000 tcp:18000

cd mobile
flutter pub get
flutter run --dart-define=APP_WEB_URL=http://localhost:13000
```

`adb reverse` chuyển `localhost` trong emulator về máy tính. Nhờ vậy web và API giữ nguyên địa chỉ và CORS, không phải build lại. Bản debug cho phép HTTP thường; bản release chỉ chấp nhận HTTPS.

Build APK debug để cài thử:

```bash
flutter build apk --debug --dart-define=APP_WEB_URL=http://localhost:13000
```

Bản release (ký bằng keystore riêng, trỏ tới domain HTTPS) chưa được thiết lập; các bước nằm trong [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md), mục 8.

## Kiểm thử

| Phần | Lệnh | Ghi chú |
| --- | --- | --- |
| Backend | `python -m unittest discover -s tests -v` (trong `backend/`) | Cần PostgreSQL với database **tên kết thúc bằng `_test`**; test sẽ xoá dữ liệu trong đó. Không gọi OpenAI/Resend thật |
| Web | `npm ci && npm test && npm run build` (trong `web/`) | Dùng Node test runner, không cần trình duyệt |
| Mobile | `flutter analyze && flutter test` (trong `mobile/`) | |

Chạy test backend bằng image Docker và database `_test` riêng:

```bash
docker compose exec db createdb -U calmi calmi_test
docker compose run --rm \
  -e DATABASE_URL=postgresql+asyncpg://calmi:calmi_local_dev@db:5432/calmi_test \
  api sh -c "python db_init.py && python -m unittest discover -s tests -v"
```

Test CORS mặc định kiểm tra origin `http://localhost:13000`. Nếu đã đổi `WEB_PORT`, thêm `-e CORS_ORIGINS=http://localhost:13000` vào lệnh `run`.

## Cấu trúc thư mục

```text
backend/
  app/api/v1/        router FastAPI
  app/services/      nghiệp vụ (chat, mood, report, auth...)
  app/repositories/  truy vấn DB
  db/setup.sql       schema; db/migrations/ migration có ledger + checksum
  file1.json         bộ quiz nguồn
  tests/             integration test trên PostgreSQL
web/
  src/pages/         các màn hình
  src/services/      gọi API và xử lý dữ liệu cho màn hình
  src/api/           client Axios, refresh token, URL API
mobile/
  lib/main.dart      WebView, quyền micro, nút Back, màn hình lỗi
  lib/link_policy.dart  quy tắc mở liên kết trong app hay ra ngoài
docs/
  REVIEW-2026-10-17.md   báo cáo review vòng đầu
  RELEASE-CHECKLIST.md   checklist phát hành Android / CH Play
```

## Trạng thái hiện tại

Đã chạy và kiểm thử: đăng ký và đăng nhập, phiên đăng nhập, nhật ký cảm xúc, streak, quiz, thư ẩn danh, lời nhắn hằng ngày, danh bạ khẩn cấp (gọi 111), thông báo; app Android trên emulator.

Chưa xong hoặc chưa kiểm thử:

- **Chat AI, voice, tóm tắt cảm xúc** cần `OPENAI_API_KEY`. Logic đã được sửa và test bằng mock, nhưng chưa thử với OpenAI thật.
- **Email** (xác thực, quên mật khẩu, báo cáo tới BQT) cần Resend và domain đã xác minh; hiện đang tắt.
- **Trang Học tập** dùng nội dung soạn sẵn trong web; điểm bài tập chưa được lưu lên server.
- **Trang Tin tức** mới là trang chờ.
- **Dashboard tổ chức** có API và màn hình nhưng chưa được kiểm thử đầu cuối.
- **APK/AAB release**: chưa có keystore và domain HTTPS.

Chi tiết từng đợt sửa: [CHANGELOG.md](CHANGELOG.md).

## Bảo mật

- Không commit `.env`, API key hay keystore. Key OpenAI/Resend chỉ đặt ở phía server.
- Phân quyền được kiểm tra ở backend cho từng request; ẩn nút ở giao diện không thay thế kiểm tra quyền.
- Danh sách quyền theo vai trò: [backend/FOUNDATION.md](backend/FOUNDATION.md#2-ranh-giới-quyền-sử-dụng).
