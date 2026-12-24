# Checklist hoàn thiện và phát hành Calmi

Ngày lập: 17/10/2026; cập nhật nền tảng: 18/10/2026; cập nhật ổn định hoá: 26/10/2026 (xem [CHANGELOG](../CHANGELOG.md)). Mục 3 đã được triển khai và kiểm thử; các mục còn lại chưa được coi là hoàn tất. Xem [chi tiết cấu hình và migration](../backend/FOUNDATION.md).

> **Cập nhật 24/12/2026.** Mục tiêu hiện tại là bản APK cài trực tiếp, không đưa lên CH Play; mục 9 tạm gác lại. Phần code của các mục 4, 5, 6 và việc ký APK ở mục 8 đã xong (xem [CHANGELOG](../CHANGELOG.md)). Việc còn lại là những gì cần tài khoản hoặc hạ tầng thật: key OpenAI, email và domain, máy chủ HTTPS, backup, thử trên điện thoại thật, và người duyệt nội dung. Các ô bên dưới giữ nguyên theo lần lập ban đầu.

Thứ tự: môi trường → bảo mật → dịch vụ và BQT → nội dung → triển khai staging → kiểm thử Android → Google Play.
BQT được hiểu là ban quản trị/đầu mối tiếp nhận báo cáo của từng trường hoặc tổ chức.

## 1. Chuẩn bị môi trường Flutter/Android

- [x] Cài Flutter stable có Dart tương thích ràng buộc `^3.11.1` trong pubspec; Dart đi kèm Flutter, không cần cài riêng.
- [x] Thêm Flutter bin vào PATH; ghi lại phiên bản SDK dùng cho dự án (đã kiểm thử với Flutter 3.47.7 / Dart 3.13.5, NDK 28.2.13676358).
- [x] Cài Android Studio, Android SDK, Platform Tools, Command-line Tools và emulator; đối chiếu JDK/Gradle/AGP với project.
- [x] Chạy `flutter doctor -v`, `flutter doctor --android-licenses`, `flutter devices`; xử lý lỗi Android toolchain.
- [x] Chạy `flutter pub get`, `flutter analyze`; sửa imports/dependencies và thay widget test counter mẫu bằng test đúng màn hình hiện tại.
- [ ] Chạy app debug trên điện thoại Android thật và emulator. (Emulator API 37: đã chạy; điện thoại thật: chưa.)

Đạt khi: toolchain Android sẵn sàng, app cài/mở được trên thiết bị, không còn lỗi phân tích chặn build.
Nguồn: https://docs.flutter.dev/platform-integration/android/setup

## 2. Tài khoản, API key và cấu hình cần chuẩn bị

| Hạng mục | Cấu hình/đầu vào | Nơi lưu và công việc |
| --- | --- | --- |
| OpenAI text + voice | `OPENAI_API_KEY`, `OPENAI_MODEL` | Backend; tài khoản/project có quyền model, thanh toán và ngân sách; dùng key riêng dev/production |
| Voice model | Đề xuất thêm `OPENAI_REALTIME_MODEL` | Biến này chưa có; hiện model voice hardcode. Dùng cấu hình riêng, kiểm tra tương thích protocol và tài khoản |
| Resend | `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_ENABLED=true` | Backend; email gửi thuộc domain đã xác minh |
| Domain gửi mail | Quyền DNS và domain sở hữu | Xác minh DNS theo Resend, cấu hình SPF/DKIM, xem xét DMARC |
| BQT nhận thư | Danh sách tài khoản, trường/tổ chức, email nhận, người phụ trách | Lưu mapping có phân quyền trong DB; không mặc định gửi mọi trường về cùng một người |
| PostgreSQL | `DATABASE_URL` | DB riêng cho dev/staging/production; tài khoản tối thiểu quyền, backup |
| JWT | `SECRET_KEY` | Sinh secret ngẫu nhiên; bắt buộc cấu hình khi triển khai |
| Web → API | `VITE_API_BASE_URL` | URL công khai được nhúng lúc build web, tuyệt đối không chứa secret |
| CORS | `CORS_ORIGINS` | Backend; parser CSV/JSON đã sửa, cần điền origin thật |
| App → web | `APP_WEB_URL` qua `--dart-define` | Đã hỗ trợ; build thiếu biến sẽ hiện màn hình báo thiếu cấu hình |
| Google Play | Tài khoản developer và thông tin xác minh | Chủ dự án quản lý; chuẩn bị upload keystore/mật khẩu ký |
| Push notification, nếu cần | Firebase project, cấu hình Android, thông tin xác thực server | Chỉ bổ sung khi cần nhận thông báo lúc app đóng; thông báo trong DB hiện chưa phải push |

- [ ] Tạo và cấp key cho môi trường test qua `.env` cục bộ hoặc secret manager; không đưa key vào chat, Git, Flutter, Vite bundle hay Docker image.
- [x] Backend đã loại `.env`/backup khỏi build context và cập nhật `.env.example` an toàn.
- [ ] Kiểm tra keystore Android và secret của môi trường production trước phát hành.
- [ ] Thiết lập quota, cảnh báo chi phí, giới hạn gọi theo tài khoản/IP và log không ghi token/nội dung nhạy cảm không cần thiết.
- [ ] Kiểm thử một request text, một phiên voice và một email đến hộp thư được phép trước khi mở rộng kiểm thử.

Đạt khi: các dịch vụ được xác thực thật, lỗi cấu hình hiển thị rõ và không có secret trong bundle/image.
Nguồn xác minh domain: https://resend.com/docs/dashboard/domains/introduction

## 3. Sửa các lỗi nền tảng trước — đã triển khai

- [x] Xác thực/phân quyền API quản trị; chặn truy cập chéo tài khoản, trường, tổ chức.
- [x] Bcrypt cho mật khẩu; sửa seed demo và vô hiệu hóa script reset không an toàn.
- [x] Refresh rotation nguyên tử, logout thu hồi access/refresh, email verification, quên/reset/đổi mật khẩu và giao diện web tương ứng.
- [x] Bỏ cache quyền; kiểm tra user/session trực tiếp trong DB, thu hồi phiên khi đổi quyền/khóa tài khoản.
- [x] Báo cáo ẩn danh mới giữ quyền theo dõi của người gửi; không lộ reporter ID qua DTO người nhận.
- [x] File: quyền đọc/info, kiểm tra nội dung/MIME, tên ẩn danh, xóa metadata ảnh, giới hạn file/request/pixel, rollback khi lỗi.
- [x] DB init/migration chạy lại an toàn; quiz không xóa dữ liệu mặc định; CORS CSV/JSON; pin dependencies và build Docker.
- [x] Kiểm thử 6 nhóm backend/PostgreSQL và 10 test frontend; build web/API thành công.
- [ ] Điền cấu hình production/email/BQT và kiểm thử với dịch vụ thật theo [FOUNDATION.md](../backend/FOUNDATION.md).

Giới hạn: báo cáo cũ mất chủ sở hữu không thể tự khôi phục; file cũ cần xử lý lại; hiện chỉ nhận ảnh JPEG/PNG/WebP. API key, domain, account BQT và phát hành Android vẫn do chủ dự án cấu hình sau.

## 4. Gửi thư, báo cáo và xử lý tại BQT

- [ ] Chốt vai trò học sinh, BQT trường, chuyên viên, tổ chức hỗ trợ và quản trị hệ thống; xác định ai được nhận/xem/phân công/phản hồi.
- [ ] Hoàn thiện mapping user–organization; sửa hàm đang lấy tổ chức active đầu tiên rồi mới đăng ký router organization.
- [ ] Hoàn thiện dashboard BQT: danh sách, bộ lọc, chi tiết, tệp đính kèm, phân công, phản hồi và lịch sử xử lý.
- [ ] Chốt luồng trạng thái: mới → đang xử lý → đã giải quyết → đóng; lưu người thao tác và thời gian.
- [ ] Khi học sinh gửi: lưu báo cáo và đích nhận nhất quán, trả mã theo dõi; tiếp nhận báo cáo vẫn hoạt động khi AI lỗi.
- [ ] Hoàn thiện nhánh gửi đến tổ chức: hiện `_route_to_support_org` chỉ đánh dấu SENT, chưa có cơ chế thông báo thực tế.
- [ ] Cấu hình domain/email BQT, template và liên kết vào dashboard; ưu tiên email báo có vụ việc và link đăng nhập thay vì phát tán toàn bộ nội dung nhạy cảm.
- [ ] Tách gửi email thành tác vụ bền vững có retry, chống gửi trùng và hàng đợi lỗi; không phụ thuộc hoàn toàn tác vụ nền trong tiến trình API.
- [ ] Lưu provider message ID và trạng thái accepted/delivered/bounced/failed; xác minh webhook, không coi accepted là đã vào inbox.
- [ ] Cho học sinh theo dõi tiến trình, nhận phản hồi/thông báo; quyết định push có thuộc bản đầu hay không.
- [ ] Test đầu cuối: gửi ẩn danh + file → đúng BQT nhận → email thật đến → BQT xử lý → học sinh thấy cập nhật; kiểm tra thêm mất mạng/gửi lặp/lỗi AI/lỗi email.

Đạt khi: một báo cáo đi hết vòng xử lý, có bằng chứng nhận và lịch sử, không lộ danh tính ngoài phạm vi cho phép.

## 5. Chatbot AI và voice

- [ ] Xác nhận model và SDK/API hoạt động với project; thống nhất phiên bản text, streaming và realtime thay vì giữ nhiều đường gọi không được kiểm thử.
- [ ] Hoàn thiện lưu/tải lịch sử, tóm tắt, ngắt stream, hủy yêu cầu, timeout, hết quota và lỗi mạng.
- [ ] Không trình bày fallback giả lập như phản hồi AI thật; hiển thị rõ khi dịch vụ không sẵn sàng.
- [ ] Xây bộ tình huống tiếng Việt cho chat thường, bắt nạt, nội dung nhạy cảm, prompt injection và nguy cơ cao; kiểm tra cả text và voice.
- [ ] Làm rõ chatbot là AI hỗ trợ; bổ sung chuyển sang BQT/người hỗ trợ, nút báo cáo phản hồi không phù hợp và quy trình xử lý phản hồi đó.
- [ ] Kiểm tra dữ liệu cá nhân nào được gửi đến nhà cung cấp AI, thời hạn lưu và cách xóa; không đưa dữ liệu không cần thiết vào prompt/log.
- [ ] Voice: xin quyền microphone native và WebView đúng thời điểm; xử lý từ chối/thu hồi quyền.
- [ ] Voice: token phiên ngắn hạn do backend cấp; giữ API key chính ở backend; kiểm tra tuổi thọ phiên, reconnect, mute, loa/Bluetooth, ngắt micro khi thoát/đưa app nền.
- [ ] Đo thời gian phản hồi và chi phí thực tế; giới hạn độ dài chat và thời lượng voice theo ngân sách.

Đạt khi: chat/voice dùng dịch vụ thật trên Android, lỗi và tình huống nguy cơ được xử lý có kiểm thử.
Yêu cầu báo cáo nội dung AI trong app: https://support.google.com/googleplay/android-developer/answer/13985936?hl=en

## 6. Góc tin tức, kỹ năng và các chức năng còn thiếu

- [ ] Thay News.jsx đang là placeholder bằng danh sách/chi tiết bài viết gọi API thật; có danh mục, phân trang, tìm kiếm và trạng thái rỗng/lỗi.
- [ ] Tạo schema/API nội dung và trang quản trị: bản nháp, duyệt, xuất bản, gỡ bài; tiêu đề, ảnh, tác giả/nguồn, ngày, nhóm tuổi/chủ đề.
- [ ] Chuẩn bị bộ bài viết/kỹ năng ban đầu có quyền sử dụng và người duyệt nội dung; lọc HTML trước khi hiển thị.
- [ ] Đồng bộ education/quiz/progress với backend; rà dữ liệu mock, FILE_8 rỗng, câu hỏi trùng, mở khóa và cách chấm điểm.
- [ ] Hoàn thiện biểu đồ cảm xúc, streak và ngày theo múi giờ Việt Nam; sửa dữ liệu cache cũ sau ghi.
- [ ] Kiểm tra các nút điều hướng, hồ sơ/cài đặt, thông báo, file upload/download và liên kết liên hệ hỗ trợ.

Đạt khi: không còn màn hình loading giả vô hạn; dữ liệu nội dung và tiến trình tồn tại sau đăng xuất/đăng nhập lại.

## 7. Đưa hệ thống lên môi trường staging và production

- [ ] Chuẩn bị hosting cho web/API, PostgreSQL, nơi lưu file và domain; tách staging/production.
- [ ] Deploy web/API bằng HTTPS; cấu hình proxy SSE/WebSocket, CORS, timeout và healthcheck kiểm tra thành phần thiết yếu.
- [ ] Thay URL tunnel trong Flutter bằng URL HTTPS ổn định; cho phép chỉ origin tin cậy và mở liên kết ngoài phù hợp. (Đã có cấu hình URL, chặn origin lạ, mở tel:/mailto:/web ngoài bằng app hệ thống; còn thiếu domain HTTPS ổn định.)
- [ ] Thêm offline/error/retry, xử lý nút Back Android, bàn phím, safe area, phiên đăng nhập và thao tác chọn/tải file trong WebView. (Đã có: màn hình lỗi + thử lại, nút Back, safe area. Web hiện chưa có chọn/tải file.)
- [x] Tắt WebView debugging cho release; rà quyền Android và các dependency có mã native.
- [ ] Thiết lập backup DB/file, thử restore, log/metrics cảnh báo lỗi, CI build/test và quy trình rollback.

Google Play phân phối gói Android; web, API, database và dịch vụ AI/email vẫn cần được vận hành bên ngoài Google Play.

## 8. Build và kiểm thử Android release

- [ ] Chốt tên/icon/splash, applicationId và số phiên bản; xác nhận quyền sở hữu package dự kiến `com.calmi.calmi`.
- [ ] Tạo upload keystore, sao lưu an toàn, cấu hình release signing thay debug signing; thiết lập Play App Signing.
- [ ] Cập nhật target SDK theo Play Console: chính sách kiểm tra ngày 17/10/2026 yêu cầu app Android di động mới/cập nhật target Android 16/API 36 trở lên, áp dụng từ 31/08/2026; xác nhận lại trước ngày nộp.
- [ ] Kiểm tra hỗ trợ page size 16 KB cho Flutter engine/plugin native theo yêu cầu Google Play áp dụng.
- [ ] Chạy analyze/test và kiểm thử đầu cuối trên thiết bị thật, mạng chậm, từ chối quyền, hết phiên và restart app.
- [ ] Build APK release để cài thử và AAB release để tải lên Play Console; test chính gói release đã ký.

Lệnh dự kiến sau khi hoàn thiện môi trường/cấu hình (chạy trong mobile):

```powershell
flutter doctor -v
flutter doctor --android-licenses
flutter pub get
flutter analyze
flutter test
flutter devices
flutter run --dart-define=APP_WEB_URL=https://<domain-web>
flutter build apk --release --dart-define=APP_WEB_URL=https://<domain-web>
flutter build appbundle --release --dart-define=APP_WEB_URL=https://<domain-web>
```

Luôn truyền `--dart-define=APP_WEB_URL=https://<domain-web>` vào lệnh run/build.

Đạt khi: APK cài được, AAB được Play Console chấp nhận và luồng chính hoạt động trên bản release.
Nguồn: https://docs.flutter.dev/deployment/android
Target API: https://support.google.com/googleplay/android-developer/answer/11926878?hl=en
Page size: https://developer.android.com/guide/practices/page-sizes

## 9. Đưa ứng dụng lên CH Play

- [ ] Đăng ký Play Console loại cá nhân hoặc tổ chức phù hợp, hoàn tất xác minh; phí đăng ký hiện là 25 USD một lần.
- [ ] Tạo app và chuẩn bị store listing: tên, mô tả, icon, ảnh chụp thật, hình quảng bá, email hỗ trợ và website.
- [ ] Chuẩn bị privacy policy công khai; khai báo Data safety, đối tượng/nhóm tuổi, content rating, quảng cáo và Health apps theo chức năng thực tế.
- [ ] Nếu nhắm đến trẻ em, đối chiếu yêu cầu Families theo nhóm tuổi đã chọn; không khai báo độ tuổi khác thực tế để né yêu cầu.
- [ ] Hoàn thiện yêu cầu xóa tài khoản/dữ liệu trong app và trang web cho phép yêu cầu xóa; mô tả dữ liệu cần giữ và thời hạn nếu có.
- [ ] Cung cấp tài khoản/hướng dẫn cho Google review truy cập các chức năng cần đăng nhập; backend phải hoạt động trong thời gian xét duyệt.
- [ ] Upload AAB vào internal testing, cài từ Google Play và xử lý pre-launch report.
- [ ] Thực hiện closed testing. Với tài khoản cá nhân tạo sau 13/11/2023: ít nhất 12 tester opt-in liên tục tối thiểu 14 ngày, sau đó xin production access; không phải đủ ngày là tự động được duyệt.
- [ ] Nộp production release, xử lý yêu cầu bổ sung/từ chối nếu có, phát hành từng phần và theo dõi crash/ANR/phản hồi.
- [ ] Mỗi bản cập nhật tăng versionCode, build/ký/upload AAB mới và kiểm thử tương thích với web/API đang chạy.

Nguồn Play Console: https://support.google.com/googleplay/android-developer/answer/6112435?hl=en
Testing: https://support.google.com/googleplay/android-developer/answer/14151465?hl=en
Health declaration: https://support.google.com/googleplay/android-developer/answer/14738291?hl=en
Account deletion: https://support.google.com/googleplay/android-developer/answer/13327111?hl=en

## Các mốc nghiệm thu

1. M1 — Môi trường Android sẵn sàng, app debug chạy trên điện thoại.
2. M2 — Phân quyền được kiểm thử; báo cáo đến đúng BQT và cập nhật về người gửi.
3. M3 — Email/text AI/voice thật hoạt động; News và kỹ năng có nội dung và dữ liệu thật.
4. M4 — Staging HTTPS, APK/AAB release đã ký, kiểm thử đầu cuối đạt.
5. M5 — Hồ sơ Play Console đầy đủ, hoàn thành testing theo loại tài khoản và được duyệt production.

Đầu vào chủ dự án cần chuẩn bị: tài khoản OpenAI có ngân sách, Resend và quyền DNS domain, danh sách BQT/email nhận, hosting/DB production, tài khoản Play Console, nội dung/tài nguyên thương hiệu và nhóm tester nếu thuộc diện yêu cầu.
