# Changelog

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
