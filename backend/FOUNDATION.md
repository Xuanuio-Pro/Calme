# Nền tảng Calmi: các sửa đổi và cấu hình còn cần điền

> Tài liệu của đợt 18/10/2026. Các thay đổi sau đó nằm trong [CHANGELOG](../CHANGELOG.md): giao diện quản trị, giới hạn gọi, voice và ký APK đã được bổ sung.

Cập nhật: 18/10/2026. Phạm vi đợt này là xác thực, phân quyền, báo cáo ẩn danh, file, database và build. Không bật dịch vụ AI/voice/email thật và không phát hành Google Play.

## 1. Checklist đã xử lý trong code

- [x] Bắt buộc đăng nhập cho API người dùng, trường, lớp, liên hệ nội bộ, thông báo và cấu hình.
- [x] Chỉ `SYSTEM_ADMIN` được quản lý system settings, tạo/xóa trường, cấp quyền quản trị/tổ chức và xem/xóa cache hệ thống.
- [x] `SCHOOL_ADMIN` chỉ quản lý học sinh/giáo viên/tham vấn viên của trường mình; không tự nâng quyền, đổi sang trường khác hoặc gắn tổ chức.
- [x] Đọc hồ sơ cá nhân và thông báo kiểm tra chủ sở hữu. Giáo viên/tham vấn viên chỉ xem báo cáo được gửi đích danh trong trường mình.
- [x] `ORGANIZATION` gắn với `users.support_org_id`; chỉ đọc báo cáo gửi đến tổ chức đó và chỉ khi tổ chức đang hoạt động. Đã đăng ký router tổ chức.
- [x] Đăng ký công khai chỉ tạo `STUDENT`, chưa thuộc trường; việc gán trường do quản trị viên thực hiện.
- [x] Tạo/sửa mật khẩu dùng bcrypt; chạy hash ngoài event loop. Mật khẩu mới tối thiểu 8 ký tự, tối đa 72 byte UTF-8.
- [x] Sửa bcrypt của seed `Password123!`; chặn seed demo trên production. Các script reset mật khẩu mẫu cũ đã bị vô hiệu hóa.
- [x] Access token gắn với phiên refresh bằng `sid`. Mỗi request kiểm tra trạng thái tài khoản, vai trò và phiên trong DB; không cache ORM user/quyền nữa.
- [x] Refresh xoay token bằng cập nhật nguyên tử và khóa theo user; hai yêu cầu đồng thời chỉ một yêu cầu thành công. Token cũ không tái sử dụng được.
- [x] Logout thu hồi phiên ngay, gồm access token của phiên đó. `logout_all=true` thu hồi toàn bộ phiên.
- [x] Đổi/reset mật khẩu thu hồi tất cả phiên; sửa role, school, organization, email, trạng thái hoặc xóa user cũng thu hồi phiên trong cùng transaction.
- [x] Xác thực email và quên/reset mật khẩu: token ngẫu nhiên, DB chỉ lưu SHA-256, ràng buộc mục đích/email, có hạn dùng, chỉ dùng một lần và có cooldown gửi lại.
- [x] Không trả/log token khôi phục; link dùng fragment `/#auth=reset&token=...` hoặc `/#auth=verify&token=...`. Xác thực chỉ tiêu thụ token khi người dùng nhấn xác nhận.
- [x] Web có màn hình quên/reset mật khẩu, gửi lại/xác thực email, đổi mật khẩu; logout gọi server. Axios, SSE và yêu cầu khởi tạo voice có đường làm mới phiên.
- [x] Báo cáo ẩn danh vẫn lưu liên kết chủ sở hữu riêng trong DB để người gửi xem lịch sử; DTO trả cho người nhận không chứa `reporter_user_id`.
- [x] Bỏ email cá nhân hardcode trong web. Mặc định server chọn BQT trường và email trung tâm được cấu hình; chặn người nhận nội bộ khác trường và email ngoài allowlist.
- [x] Phân biệt báo cáo được lưu với chuyển thành công: `delivery_status` là `NO_RECIPIENT`, `PENDING`, `SENT`, `PARTIAL` hoặc `FAILED`.
- [x] File download và `/info` dùng cùng kiểm tra quyền; quản trị trường khác không đọc được. Đường dẫn phải nằm trong `STORAGE_DIR`, không công khai folder lưu file.
- [x] Chỉ nhận JPEG/PNG/WebP hợp lệ, đối chiếu MIME với nội dung, giới hạn dung lượng/số lượng/pixel, từ chối ảnh động. Re-encode thành JPEG mới để bỏ metadata; tên lưu và tên tải không chứa tên gốc.
- [x] File và report/destination/attachment được tạo trong một transaction; lỗi sẽ rollback và dọn file vừa tạo. Tổng request bị giới hạn trước khi parser multipart tạo file tạm.
- [x] Khởi tạo schema chạy lại được; migration có ledger/checksum và khóa DB. Không tự seed demo hoặc xóa quiz khi chạy mặc định.
- [x] Import quiz xác thực trước, transaction nguyên tử; mặc định bỏ qua DB đã có dữ liệu. Thay thế yêu cầu `--replace --yes` và bị chặn khi đã có tiến độ/lượt làm. Bộ rỗng không được nhập vào chuỗi mở khóa.
- [x] Parser CORS nhận CSV hoặc JSON array, từ chối wildcard/path/sai định dạng; không tự thêm origin ngoài cấu hình.
- [x] Pin Python trực tiếp trong `requirements.txt`, toàn bộ môi trường Python 3.12/Linux trong `requirements.lock`; Docker cài lock. Web pin package.json và package-lock.json, dùng `npm ci`; serve pin 14.2.6.
- [x] `.env`, bản backup DB và storage bị loại khỏi Docker build context. Image vẫn chứa schema/migration cần để khởi tạo DB.

## 2. Ranh giới quyền sử dụng

| Vai trò | Quyền chính trong đợt sửa này |
| --- | --- |
| STUDENT | Hồ sơ/thông báo của mình; báo cáo và file do mình gửi; dữ liệu lớp/trường của mình |
| TEACHER / COUNSELOR | Dữ liệu trường mình; báo cáo/file được gửi đích danh trong trường mình |
| SCHOOL_ADMIN | Quản lý user cấp dưới, lớp, liên hệ thuộc trường; nhận báo cáo mặc định của trường; dashboard và xuất báo cáo của trường mình. Không có quyền đọc mọi file của mọi trường |
| ORGANIZATION | Báo cáo/file gửi đến đúng `support_org_id` đang hoạt động |
| SYSTEM_ADMIN | Quản lý tài khoản/quyền/trường/cấu hình toàn hệ thống; dashboard mọi trường; nhật ký thao tác. Chỉ mở được thư và ảnh **chưa có nơi tiếp nhận** |

Dashboard và file xuất chỉ có số liệu tổng hợp. Nhóm ít học sinh hơn `stats.min_group_size` (mặc định 5) bị ẩn số liệu cảm xúc; nếu lấy tổng trừ các nhóm còn lại mà suy ra được nhóm bị ẩn thì ẩn thêm một nhóm nữa. Vì vậy học sinh **chưa xếp lớp** cũng tính là một nhóm: hãy xếp lớp đủ trước khi xem báo cáo. Thư chỉ thống kê theo trường. Giới hạn còn lại: người có quyền vẫn có thể so hai khoảng thời gian gần nhau để suy đoán, nên mọi lần xuất đều được ghi nhật ký.

Không dùng trường đầu tiên hoặc tổ chức đầu tiên làm quyền mặc định. Trường/tổ chức rỗng không có nghĩa là quyền toàn cục. Giao diện quản trị đầy đủ cho tất cả vai trò vẫn là hạng mục tiếp theo; API đã có kiểm tra quyền.

## 3. Cấu hình bạn cần chuẩn bị sau

Copy `.env.example` thành `.env` trên môi trường cần chạy và điền tại máy chủ/secret manager. Không đặt secret trong Vite hoặc Flutter, không gửi key vào chat.

| Biến | Cần điền / ý nghĩa | Hiện tại |
| --- | --- | --- |
| `ENVIRONMENT` | `production` khi triển khai thật | Local là `development` |
| `DATABASE_URL` | URL PostgreSQL dạng `postgresql+asyncpg://...`; DB tách riêng dev/staging/production | Local dùng container PostgreSQL |
| `SECRET_KEY` | Secret ngẫu nhiên riêng cho từng môi trường, tối thiểu 32 ký tự; không dùng giá trị mẫu | Production sẽ từ chối giá trị mặc định |
| `JWT_ALGORITHM` | Giữ `HS256` nếu chưa thiết kế đổi cơ chế khóa | HS256 |
| `PUBLIC_WEB_URL` | URL web người dùng mở từ email; production bắt buộc HTTPS | `http://localhost:13000` |
| `CORS_ORIGINS` | Các origin web được phép gọi API, không có path, ngăn bằng dấu phẩy hoặc JSON array | localhost/127.0.0.1:13000 |
| `VITE_API_BASE_URL` | URL API công khai, được nhúng lúc **build web**; thay biến phải build lại web | `same-origin` trong Docker: web tự chuyển tiếp `/api` tới `API_UPSTREAM` |
| `EMAIL_ENABLED` | Chuyển `true` sau khi hoàn tất cấu hình và thử gửi | false |
| `RESEND_API_KEY` | Key Resend của môi trường; đủ quyền gửi từ domain đã xác minh | Để trống |
| `EMAIL_FROM` | Ví dụ `Calmi <noreply@domain-cua-ban.vn>`; xác minh domain/DNS theo dashboard nhà cung cấp | Giá trị mẫu |
| `REQUIRE_EMAIL_VERIFICATION` | Bật `true` sau khi đã kiểm thử thư xác thực | false; không cho bật khi email tắt |
| `PASSWORD_RESET_EXPIRE_HOURS` | Thời hạn link reset, từ 1 đến 24 giờ | 1 giờ |
| `EMAIL_VERIFY_EXPIRE_HOURS` | Thời hạn link xác thực, từ 1 đến 72 giờ | 24 giờ |
| `AUTH_EMAIL_COOLDOWN_SECONDS` | Khoảng cách tối thiểu gửi lại cho cùng tài khoản/mục đích | 60 giây |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Hạn access token | 30 phút |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Hạn phiên refresh | 7 ngày |
| `REPORT_RECIPIENT_EMAILS` | Danh sách email BQT **trung tâm**, phân cách bằng dấu phẩy. Đây là allowlist toàn hệ thống và mặc định nhận báo cáo từ mọi trường | Trống; không gửi ra email ngoài |
| `OPENAI_API_KEY` | Key phía backend, project/quota/billing phù hợp | Trống; chưa kiểm thử thật |
| `OPENAI_MODEL` | Model text có quyền dùng; cần kiểm thử với tài khoản thật | `gpt-6-luna` |
| `OPENAI_REALTIME_MODEL`, `OPENAI_TRANSCRIBE_MODEL` | Model cho giọng nói | `gpt-realtime-2.1-mini`, `gpt-transcribe` |
| `WEB_CONCURRENCY` | Số worker. Giữ 1 vì cache và giới hạn gọi nằm trong bộ nhớ tiến trình | 1 |
| `STORAGE_DIR` | Folder riêng có quyền ghi của process, gắn volume bền vững; không mount public qua Nginx | `storage` / `/app/storage` trong Docker |
| `MAX_UPLOAD_BYTES` | Giới hạn mỗi file, cả trước và sau xử lý | 5 MiB |
| `MAX_ATTACHMENTS` | Số file tối đa mỗi báo cáo | 5 |
| `MAX_IMAGE_PIXELS` | Số pixel tối đa sau đọc header ảnh | 16 triệu |

Sinh secret tại máy của bạn: `python -c "import secrets; print(secrets.token_urlsafe(48))"`.

Checklist BQT và tổ chức:

- [ ] Tạo quản trị hệ thống bằng `python create_admin.py --username <ten> --email <email>`. Script hỏi mật khẩu bằng getpass, không đặt password trong command/history và không ghi đè user có sẵn.
- [ ] Tạo trường và tài khoản BQT qua API quản trị; gán `SCHOOL_ADMIN` + `school_id` đúng trường.
- [ ] Gán học sinh, giáo viên, tham vấn viên đúng trường. Tài khoản đăng ký công khai chưa có trường.
- [ ] Tạo bản ghi `support_organizations`, sau đó gán tài khoản `ORGANIZATION` + `support_org_id` qua quản trị hệ thống. Chưa có trang quản trị CRUD tổ chức hoàn chỉnh.
- [ ] Nếu dùng email BQT riêng từng trường: cần bổ sung mapping email theo trường trước khi bật. Không đưa các hộp thư riêng của nhiều trường vào allowlist trung tâm.
- [ ] Chỉ đưa email trung tâm mà bạn cho phép nhận báo cáo mọi trường vào `REPORT_RECIPIENT_EMAILS`.
- [ ] Xác minh domain gửi, DNS, địa chỉ From và hộp thư nhận; thử thư xác thực/reset/báo cáo bằng dữ liệu giả trên staging.
- [ ] Bổ sung hàng đợi/retry có idempotency, webhook delivered/bounced và cảnh báo giao thư lỗi nếu triển khai vận hành. `SENT` hiện là chấp nhận bởi provider/đã tạo thông báo, chưa xác nhận người nhận đọc thư.

Checklist hạ tầng:

- [ ] HTTPS, domain ổn định, cấu hình proxy cho REST/SSE/WebSocket và URL WebView.
- [ ] Rate limit đăng nhập, đăng ký, gửi email, upload và AI theo IP/tài khoản ở gateway; cooldown email hiện không thay thế rate limit toàn hệ thống.
- [ ] Giới hạn request ở proxy phù hợp tổng upload (mặc định khoảng 25 MiB + 64 KiB), timeout gửi mail/AI và giới hạn kết nối.
- [ ] Volume storage, backup DB/file, thử khôi phục, lịch dọn token hết hạn và file mồ côi do process bị dừng đột ngột.
- [ ] Chỉ trust forwarded headers từ reverse proxy của bạn; không mở PostgreSQL hoặc folder đính kèm công khai.
- [ ] Kiểm tra log không ghi bearer token/link email; theo dõi lỗi 401/403/413/415, gửi thư thất bại và chi phí API.

## 4. Migration dữ liệu hiện có

1. Backup DB và storage trước khi nâng cấp.
2. Cài đúng dependencies hoặc build image mới.
3. Chạy `python db_init.py --migrate` bằng cấu hình DB đích.
4. Khởi động API mới, build/deploy web mới cùng lúc. Các phiên cũ phải đăng nhập lại.
5. Kiểm tra role/school/org, thư xác thực và dữ liệu mẫu trước khi mở cho người dùng thật.

Ảnh hưởng dữ liệu cần biết:

- Migration 001 thêm `support_org_id`, vai trò ORGANIZATION, bảng account_action_tokens. Không tự gán tổ chức cho tài khoản cũ.
- Migration 002 tạo unique index email không phân biệt hoa/thường. Nếu DB đang có hai email trùng dạng này, migration dừng; cần xác minh và xử lý tài khoản trùng, không tự gộp danh tính.
- Giá trị mật khẩu cũ dạng `hashed_...` là plaintext giả hash: migration bỏ giá trị đó. Người dùng phải dùng quên mật khẩu sau khi email hoạt động, hoặc quản trị đặt mật khẩu mới. Không tự đặt lại mật khẩu thật thành mật khẩu mẫu.
- Migration thu hồi phiên cũ và link reset cũ một lần. Thay mật khẩu/quyền về sau thu hồi ngay qua API mới.
- Báo cáo ẩn danh cũ có `reporter_user_id=NULL` không thể khôi phục chủ sở hữu nếu không có bằng chứng đáng tin cậy. Sửa mới bảo đảm theo dõi được các báo cáo gửi sau nâng cấp.
- File cũ chưa có checksum/xử lý metadata đáng tin cậy bị chặn tải (409). Cần xử lý lại có kiểm soát hoặc yêu cầu gửi lại; không bật lại quyền tải chỉ bằng đổi cờ DB.
- Hiện chỉ hỗ trợ ảnh tĩnh JPEG/PNG/WebP. PDF/Word/audio/video cần bộ xử lý riêng trước khi bật; việc bỏ metadata không che khuôn mặt, chữ, biển số hoặc thông tin nằm trong nội dung ảnh.
- Mật khẩu mới bị giới hạn 72 **byte UTF-8**, nên số ký tự tiếng Việt tối đa thực tế có thể nhỏ hơn 72.
- `change-password` luôn kết thúc mọi phiên, kể cả phiên hiện tại, dù client cũ gửi `logout_other_devices=false`.

Local đã backup vào `.local-backups/calmi-before-foundation.dump` và `.local-backups/review-api-storage`; đã migrate DB review và chỉ sửa 6 hash mẫu cũ trùng chính xác. Password tùy chỉnh được giữ. Đây là backup local, không phải cơ chế backup production.

## 5. Lệnh khởi tạo và build

Backend (Python 3.12; bản lock đầy đủ dành cho Linux/Docker):

```text
docker build -t calmi-backend:foundation .
python -m pip install -r requirements.lock
python db_init.py                 # schema + migration, không seed demo/quiz
python db_init.py --migrate       # nâng cấp DB đã có
python db_init.py --quiz          # chỉ nhập nếu quiz chưa có dữ liệu
python db_init.py --check
python create_admin.py --username systemadmin --email admin@your-domain.vn
```

Chạy native Windows thì dùng `requirements.txt` đã pin trực tiếp; `requirements.lock` có uvloop dành cho Linux. Docker là môi trường đã build và kiểm thử.

Chỉ trên dev/test:

```text
python db_init.py --seed
python db_init.py --repair-demo-passwords
python import_quiz_from_json.py --dry-run
python import_quiz_from_json.py --replace --yes
```

Seed dùng `student01`, `student02`, `student03`, `teacher01`, `counselor01`, `admin01` / `Password123!`. Không dùng các tài khoản này ở production. Lệnh repair chỉ sửa hash demo cũ trùng chính xác, không reset tùy ý mật khẩu người dùng.

Web:

```text
npm ci
npm test
npm run build
docker build --build-arg VITE_API_BASE_URL=https://api.your-domain.vn -t calmi-frontend:foundation .
```

Kiểm thử backend: dùng **database riêng có tên kết thúc `_test`**, chạy schema/migrate vào DB đó trước. Bộ test có TRUNCATE dữ liệu fixture, tuyệt đối không trỏ DB thật.

```text
python -m unittest discover -s tests -v
```

## 6. Kết quả kiểm tra và phần còn lại

- 6 nhóm integration test trên PostgreSQL thật: quản trị/tenant, rotation/logout/revocation, email token/đổi mật khẩu, anonymous/file/organization, edge cases, schema/seed/quiz/CORS.
- Email provider được mock tại `resend.Emails.send`; không gửi thư thật.
- 10 test web: URL API, refresh đồng thời, login sai, thu hồi refresh, lỗi tạm thời, chống hồi sinh phiên sau logout, xóa lịch sử riêng và authenticated fetch.
- Docker backend/web build được; `pip check` không báo dependency hỏng. Image không chứa `.env`, có schema và migration.
- Bản local: web `http://localhost:13000`, API/docs `http://localhost:18000/docs`; container `calmi-foundation-web`, `calmi-foundation-api`, DB `calmi-review-db`, volume `calmi-foundation-storage`.
- Đã kiểm tra giao diện đăng nhập và quên mật khẩu trong trình duyệt. Chưa kiểm thử UI toàn bộ app trên Android/WebView.

Các việc ngoài phạm vi đợt này vẫn còn: cài Flutter/Dart/Android SDK; build APK/AAB, ký app và Play Console; hoàn thiện chatbot/voice và kiểm thử key thật; nội dung Tin tức/Kỹ năng; giao diện BQT hoàn chỉnh, email retry/webhook; cơ chế gửi lại bản nháp offline; quản lý vòng đời phiên voice đang kết nối. `OPENAI_REALTIME_MODEL` và `APP_WEB_URL` chưa phải biến được hỗ trợ sẵn trong code.

Web vẫn lưu token trong localStorage. Đợt này bảo vệ session rotation/revocation ở backend; chuyển sang cookie HttpOnly/BFF và rà XSS toàn app là một hạng mục kiến trúc riêng nếu triển khai public.
