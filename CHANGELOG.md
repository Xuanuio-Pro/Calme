# Changelog

## 2026-12-25: Cảnh báo khi học sinh có dấu hiệu tự hại

- Khi tin nhắn chat có dấu hiệu tự hại, giáo viên quản lý nhận thông báo có tên và lớp của học sinh, **không có nội dung chat**. Trường chưa có giáo viên quản lý thì Admin nhận. Admin tắt được trong Cấu hình hệ thống. Chưa áp dụng cho trò chuyện bằng giọng nói.
- Cổng quản trị hiện băng đỏ ở mọi trang cho tới khi cảnh báo được mở.
- Trang Quyền riêng tư của học sinh nói rõ điều này.
- Khi AI lỗi, quy tắc từ khóa nay xếp "tự sát" và "nhảy lầu" vào nhóm tự hại.
- Số trên chuông giảm ngay khi mở thông báo, không phải chờ tới một phút.
- Migration `006`.

## 2026-12-24: Cổng quản trị cho giáo viên quản lý và Admin

- Dashboard cảm xúc theo trường, khối, lớp; cảnh báo xu hướng; thống kê thư theo trường; xuất Excel và CSV. Hợp đồng API: `docs/API-QUAN-TRI.md`.
- Nhóm quá ít học sinh bị ẩn số liệu. Không có thống kê thư theo khối hay lớp.
- Quản lý học sinh: giới tính, lịch sử chuyển lớp, nhập danh sách từ Excel.
- Admin: cấu hình ngưỡng, năm học và học kỳ, loại sự việc, khóa trường, nhật ký thao tác.
- Hòm thư: tìm kiếm, sửa mức độ do AI gợi ý, ghi nhật ký mỗi lần mở thư.
- **Email báo thư mới không còn chứa nội dung thư và ảnh**, chỉ có thông báo và liên kết đăng nhập.
- **Admin hệ thống không còn mở được ảnh đính kèm của mọi thư**, chỉ của thư chưa có nơi nhận.
- Migration `005`. Dữ liệu demo PTIT School: `python seed_ptit_demo.py`.

## 2026-12-24: Chọn nhà cung cấp AI

- Chat chữ, nhận xét cảm xúc, phân loại nguy cơ và phân tích thư dùng được OpenAI, Gemini hoặc API tương thích OpenAI. Cấu hình cũ chỉ có `OPENAI_API_KEY` vẫn dùng được.
- `AI_PROVIDER=auto` ưu tiên OpenAI, Gemini rồi custom. Có thể chọn cố định nhà cung cấp. Khi lỗi, hệ thống không gửi lại dữ liệu sang dịch vụ khác. Giọng nói vẫn cần OpenAI.
- Log lỗi AI chỉ ghi loại lỗi và mã HTTP (ví dụ key sai là `AuthenticationError (HTTP 401)`), không ghi nội dung phản hồi hay ngoại lệ.

## 2026-12-24: Hoàn thiện chức năng và APK 2.0.0

### Chức năng mới
- **Khu vực cho nhà trường và tổ chức**: nhận thư, lọc, giao người xử lý, đổi trạng thái, trả lời học sinh hoặc ghi chú nội bộ. Quản trị trường quản lý tài khoản, lớp và mã trường; quản trị hệ thống quản lý trường, tổ chức và thấy những thư chưa có nơi nhận.
- **Thư của học sinh**: chọn nơi nhận, đính kèm ảnh, theo dõi trạng thái và phản hồi. Thư không có người nhận được chuyển tới quản trị hệ thống.
- **Mã trường**: học sinh vào trường khi đăng ký hoặc trong mục Tài khoản.
- **Tin tức**: đọc, tìm, lọc theo chủ đề; người có quyền viết nháp, đăng và gỡ bài.
- **Tài khoản và quyền riêng tư**: sửa hồ sơ, xem và xóa dữ liệu, xóa tài khoản.
- **Trò chuyện**: lịch sử lưu trên server, mở lại hoặc bắt đầu cuộc mới.
- **Học tập**: điểm và tiến độ đọc sách lưu trên server; đọc tiếp từ trang đang dở; gợi ý theo cảm xúc trong tuần.

### Thay đổi quan trọng
- Model OpenAI cũ đã hoặc sắp ngừng: chuyển sang `gpt-6-luna`, `gpt-realtime-2.1-mini`, `gpt-transcribe`, và dùng Realtime API bản chính thức.
- AI lỗi khi phân loại nguy cơ thì dùng quy tắc từ khóa, không mặc định là an toàn. Thư về tự hại hoặc xâm hại không bao giờ dưới mức "Cao".
- Giới hạn số lần gọi cho đăng nhập, email, chat, voice và gửi thư. API chạy một worker vì cache và bộ đếm nằm trong bộ nhớ.
- Web chuyển tiếp `/api`, nên trình duyệt và app chỉ cần một địa chỉ.
- Bỏ LangChain và python-jose; nâng Vite, Axios, PostCSS. `npm audit` không còn cảnh báo.
- Migration `004`. Các workflow test nằm ở `.github/workflows/`; workflow deploy cũ trong `backend/` và `web/` không còn tự chạy.

### Mobile
- Nhập, kiểm tra và đổi địa chỉ máy chủ ngay trong app. HTTP chỉ được dùng trong mạng nội bộ.
- Chọn ảnh đính kèm bằng trình chọn ảnh của Android, tự thu nhỏ ảnh lớn.
- Bản release ký bằng khóa riêng, để ngoài repo.

## 2026-10-26: Ổn định hoá chức năng và app Android

### Backend
- **Chat/voice không còn lỗi 500 khi thiếu `OPENAI_API_KEY`.** Danh sách và tạo phiên chat vẫn chạy; gửi tin hoặc mở voice trả `503 AI_UNAVAILABLE`. Lỗi trong stream không còn đẩy nội dung exception nội bộ ra client.
- **Sửa hai lỗi chat chỉ lộ ra khi đã có key**: chạy truy vấn song song trên cùng một `AsyncSession`, và chat V1 thiếu import `text`.
- **Lời nhắn hằng ngày** không còn trả 404 sau khi hết lịch 30 ngày trong seed: ưu tiên lời nhắn đặt cho hôm nay, nếu không có thì xoay vòng; trạng thái "đã phản hồi" tính theo ngày.
- **Quiz F1_Q6** (level 1) trước đây không thể trả lời đúng vì đáp án không có trong ngân hàng từ. Đã sửa dữ liệu nguồn; migration `003` chỉ sửa đúng bản ghi lỗi.
- **Mô tả cảm xúc cho AI đúng nhãn học sinh đã chọn.** Tóm tắt tuần trước đây tra theo thang 1–5 nên mọi ngày đều thành "bình thường", và xu hướng bị đảo chiều. Cả hai chatbot dùng bảng nhãn lệch một bậc (chọn "Vui vẻ" thì AI nhận là "bình thường"). Giờ dùng chung một bảng `MOOD_LABELS`. Khi AI lỗi, tóm tắt trả 503 thay cho một câu soạn sẵn.
- Test hồi quy: `backend/tests/test_stability.py`.

### Web
- **Bỏ bot chat giả.** Trước đây khi API lỗi, web trả lời bằng bot so từ khoá như thể Calmi đang trả lời, và bỏ qua bước phát hiện nguy cơ. Giờ web báo lỗi rõ ràng, kèm nút tới danh bạ khẩn cấp.
- **Danh bạ khẩn cấp**: bỏ hai số giả "Mẹ/Bố" (bấm gọi sẽ gọi người lạ). Danh bạ lưu riêng theo từng tài khoản trên cùng thiết bị.
- **Nhật ký cảm xúc**: báo lỗi khi lưu thất bại, không còn giả vờ đã lưu vào localStorage. Câu trả lời khảo sát (lý do, chơi với ai, giấc ngủ) giờ được lưu vào ghi chú.
- **Voice**: hiển thị được lỗi kết nối và tắt micro khi thoát.
- **Thông báo**: hiển thị dữ liệu thật từ API thay cho 3 thông báo mẫu viết cứng.
- **Quiz**: báo lỗi và cho thử lại khi tải bản đồ, mở level hoặc nộp bài thất bại.
- Thêm cầu nối nút Back Android (`window.calmiGoBack`).

### Mobile
- Địa chỉ web truyền qua `--dart-define=APP_WEB_URL` thay cho URL ngrok viết cứng (URL đó đã chết).
- Chỉ trang thuộc domain của app được mở trong WebView. `tel:`, `mailto:` và trang ngoài mở bằng app hệ thống, nhờ đó nút gọi 111 hoạt động.
- Xin quyền micro của Android trước khi cấp cho trang web; thêm mô tả quyền micro cho iOS.
- Nút Back lùi màn trong web trước, ở màn đầu mới thoát app. Có màn hình lỗi kết nối kèm nút thử lại.
- Debug WebView và HTTP thường chỉ bật trong bản debug.

### Hạ tầng
- `docker-compose.yml` ở thư mục gốc dựng PostgreSQL + API + web cho môi trường dev.

## 2026-10-18: Nền tảng bảo mật

Xác thực và phân quyền cho các API quản trị; bcrypt; phiên gắn với refresh token, có thu hồi; xác thực email và đặt lại mật khẩu; báo cáo ẩn danh vẫn theo dõi được; xử lý file an toàn; migration chạy lại được; pin dependencies. Chi tiết: [backend/FOUNDATION.md](backend/FOUNDATION.md).

## 2026-10-17: Review vòng đầu

Rà soát toàn bộ hệ thống và thống nhất URL API cho web: [docs/REVIEW-2026-10-17.md](docs/REVIEW-2026-10-17.md).
