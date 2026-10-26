# Nobul V2 (No Bullying)

Dự án ứng dụng hỗ trợ phòng chống bắt nạt học đường và chăm sóc sức khỏe tinh thần cho học sinh.

## Tính năng chính

- **Check-in Cảm xúc (Mood Tracking)**: Ghi lại và theo dõi biểu đồ cảm xúc hàng ngày/tuần.
- **Góc Học Tập (Education)**: Các bài học, video và sách về kỹ năng sống, phòng chống bắt nạt.
- **Hộp thư Ẩn danh (Anonymous Letter)**: Gửi chia sẻ, tâm sự ẩn danh tới thầy cô/chuyên gia.
- **Trò chuyện cùng Calmi (Chatbot)**: AI Bot hỗ trợ tư vấn tâm lý và giải đáp thắc mắc.
- **Profile & Gamification**: Xem hồ sơ, huy hiệu, chuỗi (streak) check-in.

## Công nghệ sử dụng

- **Frontend Core**: React, Vite
- **Styling**: Tailwind CSS
- **Animation**: Framer Motion
- **Router**: React Navigation (Custom Context)
- **State Management**: React Context API (`NavigationContext`, `MoodContext`)

## Cấu trúc dự án

```
src/
├── components/          # Các component tái sử dụng
│   ├── BottomNav.jsx    # Thanh điều hướng dưới cùng
│   ├── FeatureCard.jsx  # Card tính năng (Home)
│   ├── MoodChart.jsx    # Biểu đồ cảm xúc
│   ├── MoodPicker.jsx   # Modal chọn cảm xúc
│   └── ...
├── contexts/            # Context API
│   ├── MoodContext.jsx  # Quản lý dữ liệu cảm xúc
│   └── NavigationContext.jsx # Quản lý điều hướng
├── pages/               # Các màn hình chính
│   ├── Home.jsx         # Trang chủ
│   ├── Education.jsx    # Góc học tập (Bài học & Sách)
│   ├── CalmiChat.jsx    # Chatbot AI
│   ├── MoodHistory.jsx  # Lịch sử cảm xúc chi tiết
│   ├── Notifications.jsx # Trang thông báo
│   └── ...
├── services/            # Xử lý Logic & Mock Data
│   ├── appService.js    # Logic chung
│   ├── educationService.js # Dữ liệu bài học/sách
│   ├── moodService.js   # Logic lưu trữ cảm xúc
│   └── ...
├── App.jsx              # Root Component & Routing
└── main.jsx             # Entry point
```

## Hướng dẫn chạy

1.  Cài đặt dependencies:
    ```bash
    npm install
    ```
2.  Chạy môi trường dev:
    ```bash
    npm run dev
    ```
3.  Build production:
    ```bash
    npm run build
    ```
