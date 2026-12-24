# Calmi

Calmi là nền tảng hỗ trợ sức khỏe tinh thần và phòng chống bắt nạt học đường cho học sinh. Các chức năng chính gồm nhật ký cảm xúc, chatbot AI bằng chữ và giọng nói, quiz theo level, thư ẩn danh gửi ban quản trị, danh bạ khẩn cấp và thông báo.

Repo này gồm ba phần của cùng một hệ thống:

| Thư mục | Vai trò | Công nghệ |
| --- | --- | --- |
| [`backend/`](backend/) | API, xác thực, nghiệp vụ, AI, lưu trữ | Python 3.12, FastAPI, SQLAlchemy async, PostgreSQL, SDK OpenAI, Resend |
| [`web/`](web/) | Giao diện web ưu tiên điện thoại, kèm nginx chuyển tiếp `/api` | React 19, Vite 7, Tailwind CSS, Axios |
| [`mobile/`](mobile/) | App Android/iOS bọc web trong WebView | Flutter, `webview_flutter`, `image_picker`, `url_launcher`, `permission_handler` |

App mobile không chứa giao diện riêng, chỉ mở web của máy chủ Calmi. Lần đầu mở app sẽ hỏi địa chỉ máy chủ và nhớ lại cho các lần sau.

```text
Điện thoại / trình duyệt ──► web (nginx, cổng 13000) ──► /api ──► API (FastAPI) ──► PostgreSQL
                                                                   └──► OpenAI / Gemini / API tùy chỉnh, Resend
```

Điện thoại chỉ cần truy cập được **một** địa chỉ là địa chỉ của web.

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

Lần chạy đầu, API tự tạo schema, chạy migration và nạp bộ quiz. Sau đó đăng ký một tài khoản ngay trên web là dùng được.

Các biến tuỳ chọn, đặt trong shell hoặc file `.env` ở thư mục gốc (file này không được commit):

| Biến | Mặc định | Ghi chú |
| --- | --- | --- |
| `AI_PROVIDER` | `auto` | `auto` ưu tiên OpenAI → Gemini → custom. Chọn `openai`, `gemini` hoặc `custom` để cố định nơi xử lý dữ liệu. |
| `OPENAI_API_KEY` | trống | Dùng cho chat chữ qua OpenAI và bắt buộc khi trò chuyện bằng giọng nói. |
| `OPENAI_MODEL` | `gpt-6-luna` | Model chat chữ của OpenAI. |
| `OPENAI_REASONING_EFFORT` | `none` | Mức suy luận cho model OpenAI có hỗ trợ (`none`, `low`, `medium`, `high`). |
| `OPENAI_REALTIME_MODEL` | `gpt-realtime-2.1-mini` | Model trò chuyện bằng giọng nói. |
| `OPENAI_TRANSCRIBE_MODEL` | `gpt-transcribe` | Model chuyển giọng nói thành văn bản. |
| `GEMINI_API_KEY` | trống | Khóa Gemini API. |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` | Model Gemini cho chat chữ, ảnh và JSON. |
| `CUSTOM_AI_BASE_URL` | trống | URL gốc HTTP(S) tương thích OpenAI, gồm cả đường dẫn phiên bản nếu cần. |
| `CUSTOM_AI_API_KEY` | trống | Để trống nếu máy chủ cục bộ không yêu cầu khóa. |
| `CUSTOM_AI_MODEL` | trống | Tên model trên máy chủ tùy chỉnh. Cần cả URL và tên model. |
| `API_PORT`, `WEB_PORT` | `18000`, `13000` | Cổng API chỉ mở cho chính máy này |
| `BIND_ADDRESS` | `127.0.0.1` | Đặt `0.0.0.0` để điện thoại cùng mạng mở được web |
| `PUBLIC_WEB_URL` | `http://localhost:13000` | Địa chỉ dùng trong liên kết của email |
| `EMAIL_ENABLED`, `RESEND_API_KEY`, `EMAIL_FROM` | tắt | Bật email xác thực, đặt lại mật khẩu, báo có thư mới |
| `POSTGRES_PASSWORD`, `SECRET_KEY` | giá trị dev | Chỉ dùng cho máy local |

Ví dụ cấu hình cho chat chữ (chọn một dòng dưới đây, thay phần trong dấu `<>`):

- **OpenAI** chỉ cần `OPENAI_API_KEY=<khóa OpenAI>` với cấu hình mặc định.
- **Gemini** đặt `AI_PROVIDER=gemini` và `GEMINI_API_KEY=<khóa Gemini>`. Có thể thêm `OPENAI_API_KEY` cho giọng nói.
- **Ollama** đặt `AI_PROVIDER=custom`, `CUSTOM_AI_BASE_URL=http://localhost:11434/v1` và `CUSTOM_AI_MODEL=llama3.2`. Khi API chạy trong Docker Desktop, dùng `host.docker.internal` thay cho `localhost` để trỏ tới máy chủ.

Chat, nhận xét cảm xúc, phân loại nguy cơ và phân tích thư (kể cả ảnh) dùng chung nhà cung cấp. Chỉ cấu hình dịch vụ được phép nhận dữ liệu học sinh. Nếu thiếu cấu hình hoặc gọi lỗi, hệ thống không thử nhà cung cấp khác. Phân loại nguy cơ và phân tích thư có quy tắc từ khóa dự phòng. Giọng nói luôn cần OpenAI.

Muốn có thêm dữ liệu mẫu (trường, tài khoản demo, nội dung học tập):

```bash
docker compose exec api python db_init.py --seed
```

Dữ liệu demo cho buổi thí điểm (PTIT School, khối 1 đến 5, học sinh lớp 2A và 3C, mật khẩu ngẫu nhiên in ra một lần):

```bash
docker compose exec api python seed_ptit_demo.py
```

Lệnh `--seed` ở trên tạo các tài khoản sau, cùng mật khẩu `Password123!`. Chỉ dùng ở môi trường dev.

| Tài khoản | Vai trò | Thấy gì trong app |
| --- | --- | --- |
| `student01`, `student02`, `student03` | Học sinh | Toàn bộ chức năng cho học sinh |
| `teacher01`, `counselor01` | Giáo viên, tư vấn viên | Thư gửi đích danh hoặc được giao, tin tức |
| `admin01` | Quản trị trường | Thư của trường, tài khoản, lớp, mã trường, tin tức |
| `org01` | Tổ chức hỗ trợ | Thư gửi tới tổ chức, tin tức |
| `system01` | Quản trị hệ thống | Trường, tổ chức, tài khoản, tin tức, thư chưa có nơi nhận |

`docker-compose.yml` ở thư mục gốc chỉ dành cho phát triển. Cấu hình production (HTTPS, secret, email, CORS, backup) xem [backend/FOUNDATION.md](backend/FOUNDATION.md) và [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md).

## Cài app Android (APK)

1. Trên máy chủ, tạo file `.env` ở thư mục gốc rồi chạy lại `docker compose up -d`:

   ```text
   BIND_ADDRESS=0.0.0.0
   PUBLIC_WEB_URL=http://<IP máy tính>:13000
   ```

   Xem IP bằng `ipconfig`. Nếu Windows hỏi tường lửa, cho phép Docker trên mạng riêng. Việc này mở web cho mọi máy cùng mạng, nên đừng dùng tài khoản demo với dữ liệu thật.
2. Chép file APK sang điện thoại (Android 7 trở lên), mở file và cho phép cài từ nguồn này.
3. Mở app, nhập `<IP máy tính>:13000`, bấm **Kết nối**. Muốn đổi về sau, bấm **Đổi máy chủ** ở màn đăng nhập.

App chỉ nhận HTTP thường trong mạng nội bộ; địa chỉ công khai bắt buộc là HTTPS. **Trò chuyện bằng giọng nói cần HTTPS** vì trình duyệt không cấp micro cho trang HTTP. Các chức năng khác chạy được qua Wi-Fi nội bộ.

### Tự build APK

Yêu cầu: Flutter 3.47.7, JDK 17, Android SDK 36 và NDK `28.2.13676358`.

```bash
cd mobile
flutter pub get
flutter build apk --release
```

Thêm `--dart-define=APP_WEB_URL=https://<domain>` để app mở thẳng một máy chủ có sẵn mà không hỏi. Cách ký bản release: [mobile/README.md](mobile/README.md).

## Kiểm thử

| Phần | Lệnh | Ghi chú |
| --- | --- | --- |
| Backend | `python -m unittest discover -s tests -v` (trong `backend/`) | Cần PostgreSQL với database **tên kết thúc bằng `_test`**; test sẽ xoá dữ liệu trong đó. Không gọi dịch vụ AI/Resend thật |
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
  lib/main.dart      WebView, chọn ảnh, quyền micro, nút Back, màn hình lỗi
  lib/server_screen.dart  nhập và kiểm tra địa chỉ máy chủ
  lib/link_policy.dart  quy tắc mở liên kết trong app hay ra ngoài
docs/
  REVIEW-2026-10-17.md   báo cáo review vòng đầu
  RELEASE-CHECKLIST.md   checklist vận hành thật (phần CH Play tạm gác lại)
```

## Trạng thái hiện tại

Các chức năng cho học sinh, giáo viên, tư vấn viên, quản trị trường, tổ chức hỗ trợ và quản trị hệ thống đã làm xong và đã được thử đầu cuối trên giao diện thật.

Cần chủ dự án cung cấp trước khi dùng thật:

- **AI** cần cấu hình theo bảng trên. Nếu chưa cấu hình, chat và nhận xét tuần báo tạm ngưng. Giọng nói cần riêng `OPENAI_API_KEY`.
- **Resend và domain gửi thư** để có email xác thực và đặt lại mật khẩu. Khi email tắt, quản trị trường có thể đặt lại mật khẩu cho người dùng.
- **Máy chủ có HTTPS** nếu muốn dùng ngoài mạng nội bộ hoặc dùng giọng nói.
- **Người duyệt nội dung**: 5 bài Tin tức có sẵn do AI soạn, cần người có chuyên môn đọc lại.

Chi tiết từng đợt sửa: [CHANGELOG.md](CHANGELOG.md).

## Bảo mật

- Không commit `.env`, API key hay keystore. Key AI/Resend chỉ đặt ở phía server.
- Phân quyền được kiểm tra ở backend cho từng request; ẩn nút ở giao diện không thay thế kiểm tra quyền.
- Danh sách quyền theo vai trò: [backend/FOUNDATION.md](backend/FOUNDATION.md#2-ranh-giới-quyền-sử-dụng).
