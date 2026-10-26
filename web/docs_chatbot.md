# Hướng dẫn API Back-end cho Calmi Chatbot

Tài liệu này mô tả cấu trúc API cần thiết để hỗ trợ Calmi Chatbot, bao gồm khả năng trả về không chỉ văn bản mà còn các **hành động (actions)** để điều hướng người dùng trong ứng dụng.

## 1. Endpoint

**POST** `/api/chat`

## 2. Request Structure

Gửi tin nhắn từ người dùng lên server.

```json
{
  "userId": "string",       // ID của người dùng
  "message": "string",      // Nội dung tin nhắn
  "context": {              // (Optional) Ngữ cảnh hiện tại
    "currentView": "home",
    "timestamp": "2023-10-27T10:00:00Z"
  }
}
```

## 3. Response Structure

Server trả về phản hồi của bot. Điểm quan trọng là trường `actions` cho phép bot điều khiển giao diện ứng dụng.

### Cấu trúc chung:

```json
{
  "text": "string",         // Nội dung trả lời của bot
  "actions": [              // (Optional) Danh sách hành động gợi ý
    {
      "label": "string",    // Text hiển thị trên nút
      "action": "string",   // Mã hành động hoặc đích đến (route)
      "type": "string"      // Loại nút: 'primary' | 'secondary'
    }
  ],
  "suggestions": [          // (Optional) Các câu trả lời nhanh gợi ý cho user
    "string"
  ]
}
```

### Ví dụ 1: Phản hồi văn bản thuần túy

Khi bot chỉ cần trả lời bình thường.

```json
{
  "text": "Mình hiểu cảm giác của bạn. Hãy chia sẻ thêm với mình nhé! 👂",
  "actions": null
}
```

### Ví dụ 2: Phản hồi kèm Hành động (Action)

Khi bot muốn điều hướng người dùng sang chức năng khác (VD: Góc học tập, Viết thư).

**Scenario**: User nói "Mình đang buồn vì bị bắt nạt".

**Response**:

```json
{
  "text": "Bạn đang muốn tìm hiểu về cách bảo vệ bản thân và nhận biết bạo lực học đường phải không? Mình có một số bài học rất hay cho bạn nè! 📚",
  "actions": [
    {
      "label": "Đến Góc học tập",
      "action": "education",      // Frontend sẽ navigate sang màn hình 'education'
      "type": "primary"           // Hiển thị nút màu nổi bật
    }
  ],
  "suggestions": ["Cảm ơn Calmi", "Mình muốn tâm sự thêm"]
}
```

### Ví dụ 3: Nhiều hành động

```json
{
  "text": "Nếu bạn thấy cô đơn, bạn có thể viết thư ẩn danh hoặc đọc sách để giải tỏa.",
  "actions": [
    {
      "label": "Viết thư",
      "action": "anonymous-letter",
      "type": "primary"
    },
    {
      "label": "Đọc sách",
      "action": "education",
      "type": "secondary"
    }
  ]
}
```

## 4. Danh sách Action Keys (Frontend Mapping)

Backend cần trả về các `action` key sau để Frontend điều hướng đúng:

| Action Key | Đích đến / Hành vi |
| :--- | :--- |
| `education` | Chuyển sang màn hình **Góc học tập** |
| `anonymous-letter` | Chuyển sang màn hình **Hộp thư ẩn danh** |
| `profile` | Chuyển sang màn hình **Hồ sơ / Nhật ký cảm xúc** |
| `mood-history` | Chuyển sang màn hình **Lịch sử cảm xúc** |
| `home` | Quay về **Trang chủ** |
| `emergency-contacts` | Chuyển sang màn hình **Liên hệ khẩn cấp** |

## 5. Logic Xử lý (Backend Recommendation)

- **Phân tích từ khóa (Keyword Matching)**:
    - Nếu câu nói chứa "buồn", "khóc", "tâm sự" -> Gợi ý `anonymous-letter`.
    - Nếu câu nói chứa "học", "bắt nạt", "kiến thức" -> Gợi ý `education`.
    - Nếu câu nói chứa "vui", "hạnh phúc" -> Gợi ý `profile` để check-in.

- **LLM Integration (Nâng cao)**:
    - Nếu sử dụng OpenAI/Gemini, hãy prompt cho model trả về JSON theo cấu trúc trên thay vì text thuần.
