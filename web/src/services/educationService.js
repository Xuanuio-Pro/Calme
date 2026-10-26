/**
 * Education Service - Kết nối với Module 4 Education API.
 */
import { educationAPI } from '../api';

// ============================================
// MOCK DATA - Quiz Questions by Topic
// ============================================
export const mockQuizzes = {
    // Phòng chống bạo lực học đường
    bullying: [
        {
            q: "Khi bị bạn khác trêu chọc, bạn nên làm gì đầu tiên?",
            a: ["Đánh lại bạn đó", "Bỏ đi và báo với người lớn", "Khóc thật to", "Trêu chọc lại"],
            correct: 1,
            explain: "Khi bị trêu chọc, cách tốt nhất là bình tĩnh bỏ đi và báo với thầy cô hoặc bố mẹ. Đánh nhau hoặc trêu chọc lại chỉ làm tình huống tệ hơn."
        },
        {
            q: "Bạo lực học đường bao gồm những hành vi nào?",
            a: ["Chỉ đánh nhau", "Chỉ chửi bới", "Đánh, chửi, tẩy chay, bắt nạt online", "Chỉ bắt nạt online"],
            correct: 2,
            explain: "Bạo lực học đường có nhiều hình thức: bạo lực thể chất (đánh), bạo lực lời nói (chửi), bạo lực tinh thần (tẩy chay), và bạo lực mạng (cyberbullying)."
        },
        {
            q: "Nếu thấy bạn bị bắt nạt, bạn nên làm gì?",
            a: ["Cười theo những bạn khác", "Giả vờ không thấy", "Báo với thầy cô hoặc người lớn", "Quay video đăng lên mạng"],
            correct: 2,
            explain: "Khi thấy bạn bị bắt nạt, bạn nên báo với người lớn để họ can thiệp. Đừng im lặng vì điều đó khiến kẻ bắt nạt nghĩ họ có thể tiếp tục."
        },
        {
            q: "Đâu là dấu hiệu cho thấy một bạn đang bị bắt nạt?",
            a: ["Hay cười đùa vui vẻ", "Sợ đi học, thu mình, hay buồn", "Có nhiều bạn bè", "Học giỏi hơn"],
            correct: 1,
            explain: "Trẻ bị bắt nạt thường có dấu hiệu: sợ đi học, thu mình, buồn bã, mất đồ dùng, thay đổi thói quen ăn ngủ."
        },
        {
            q: "Tại sao không nên im lặng khi bị bắt nạt?",
            a: ["Vì sẽ bị phạt", "Vì người lớn sẽ giúp bạn và ngăn chặn việc bắt nạt tiếp diễn", "Vì bạn bè sẽ cười", "Vì sẽ được quà"],
            correct: 1,
            explain: "Im lặng khiến kẻ bắt nạt nghĩ họ có thể tiếp tục. Nói ra giúp người lớn can thiệp, bảo vệ bạn và ngăn chuyện tương tự xảy ra với bạn khác."
        }
    ],

    // Tự bảo vệ bản thân
    safety: [
        {
            q: "Khi có người lạ rủ bạn đi cùng, bạn nên làm gì?",
            a: ["Đi theo ngay", "Hỏi họ có kẹo không", "Nói 'Không' và chạy đến chỗ có người lớn", "Im lặng đi theo"],
            correct: 2,
            explain: "Luôn nói 'KHÔNG' với người lạ muốn dẫn bạn đi. Chạy ngay đến chỗ có người lớn tin cậy và kể lại chuyện."
        },
        {
            q: "Ai là 'người lớn tin cậy' mà bạn có thể nhờ giúp đỡ?",
            a: ["Người lạ trên đường", "Bố mẹ, thầy cô, bác bảo vệ trường", "Ai cũng được", "Người bán hàng online"],
            correct: 1,
            explain: "Người lớn tin cậy là những người bạn quen biết rõ như: bố mẹ, ông bà, thầy cô, bác bảo vệ trường, cô y tá trường."
        },
        {
            q: "Vùng riêng tư trên cơ thể là những vùng nào?",
            a: ["Chỉ có bàn tay", "Vùng được đồ bơi che phủ", "Chỉ có khuôn mặt", "Toàn bộ cơ thể"],
            correct: 1,
            explain: "Vùng riêng tư là những vùng được đồ bơi che phủ. Không ai được chạm vào vùng này trừ bố mẹ/bác sĩ khi cần chăm sóc sức khỏe."
        },
        {
            q: "Nếu ai đó chạm vào bạn khiến bạn khó chịu, bạn nên làm gì?",
            a: ["Im lặng vì xấu hổ", "Nói 'DỪNG LẠI', bỏ đi và kể với người lớn tin cậy", "Chấp nhận vì đó là người lớn", "Quên đi"],
            correct: 1,
            explain: "Bạn có quyền nói KHÔNG với bất kỳ ai chạm vào bạn khiến bạn khó chịu. Hãy bỏ đi ngay và kể với người lớn tin cậy. Đó không phải lỗi của bạn."
        },
        {
            q: "Bí mật 'tốt' khác với bí mật 'xấu' như thế nào?",
            a: ["Không có sự khác biệt", "Bí mật tốt là bất ngờ vui, bí mật xấu khiến bạn sợ hãi/khó chịu", "Bí mật xấu là quà sinh nhật", "Bí mật tốt là điều đáng sợ"],
            correct: 1,
            explain: "Bí mật TỐT là điều vui vẻ (như quà bất ngờ). Bí mật XẤU khiến bạn sợ, khó chịu, hoặc được dặn không được nói với ai. Bí mật xấu cần được kể với người lớn."
        }
    ],

    // Quản lý cảm xúc
    emotions: [
        {
            q: "Khi bạn rất tức giận, cách nào giúp bình tĩnh lại?",
            a: ["Đập phá đồ đạc", "Hít thở sâu, đếm từ 1 đến 10", "La hét thật to", "Đánh người khác"],
            correct: 1,
            explain: "Hít thở sâu và đếm số giúp não bộ bình tĩnh lại. Đây là kỹ thuật đơn giản nhưng rất hiệu quả để kiểm soát cơn giận."
        },
        {
            q: "Tất cả cảm xúc đều được chấp nhận, đúng hay sai?",
            a: ["Sai, chỉ cảm xúc vui mới tốt", "Đúng, mọi cảm xúc đều bình thường", "Sai, buồn là xấu", "Sai, giận là không tốt"],
            correct: 1,
            explain: "Mọi cảm xúc (vui, buồn, giận, sợ) đều bình thường và được chấp nhận. Quan trọng là cách bạn thể hiện cảm xúc đó một cách lành mạnh."
        },
        {
            q: "Khi buồn, bạn có thể làm gì để cảm thấy tốt hơn?",
            a: ["Giữ trong lòng không nói ai", "Nói chuyện với người thân, vẽ tranh, nghe nhạc", "Đổ lỗi cho người khác", "Ăn thật nhiều kẹo"],
            correct: 1,
            explain: "Chia sẻ cảm xúc với người thân hoặc làm những hoạt động như vẽ, nghe nhạc, chơi thể thao giúp giải tỏa nỗi buồn một cách lành mạnh."
        },
        {
            q: "\"Cảm xúc giống như thời tiết\" nghĩa là gì?",
            a: ["Cảm xúc không quan trọng", "Cảm xúc đến rồi đi, không ở mãi", "Cảm xúc chỉ có khi trời mưa", "Cảm xúc phụ thuộc nhiệt độ"],
            correct: 1,
            explain: "Giống như mây mưa rồi sẽ tan, cảm xúc tiêu cực cũng sẽ qua đi. Điều này giúp bạn hiểu rằng khi buồn hay giận, cảm giác đó không kéo dài mãi."
        },
        {
            q: "Khi bạn của bạn đang buồn, bạn nên làm gì?",
            a: ["Trêu chọc cho bạn vui", "Bỏ đi vì không liên quan", "Lắng nghe và hỏi bạn có cần giúp gì không", "Nói bạn đừng buồn nữa"],
            correct: 2,
            explain: "Lắng nghe là món quà tuyệt vời nhất. Đôi khi bạn chỉ cần có người ở bên và hiểu mình, không cần lời khuyên hay giải pháp ngay."
        }
    ],

    // An toàn trên mạng
    online_safety: [
        {
            q: "Có nên chia sẻ mật khẩu với bạn thân không?",
            a: ["Có, vì là bạn thân", "Không, mật khẩu chỉ mình bạn biết", "Có, nếu bạn hứa giữ bí mật", "Tùy lúc"],
            correct: 1,
            explain: "Mật khẩu là bí mật chỉ mình bạn biết, giống như chìa khóa nhà. Không chia sẻ với bất kỳ ai, kể cả bạn thân nhất."
        },
        {
            q: "Khi có người lạ trên mạng muốn làm quen, bạn nên làm gì?",
            a: ["Kết bạn ngay", "Cho họ địa chỉ nhà", "Không trả lời và báo với bố mẹ", "Gửi ảnh cho họ"],
            correct: 2,
            explain: "Người lạ trên mạng có thể giả danh. Không bao giờ chia sẻ thông tin cá nhân hoặc gặp mặt người lạ online. Báo ngay với bố mẹ."
        },
        {
            q: "Thông tin nào KHÔNG nên chia sẻ lên mạng xã hội?",
            a: ["Sở thích đọc sách", "Địa chỉ nhà, trường học, số điện thoại", "Bức tranh bạn vẽ", "Bài hát bạn thích"],
            correct: 1,
            explain: "Thông tin cá nhân như địa chỉ, trường học, số điện thoại có thể bị người xấu lợi dụng. Chỉ chia sẻ những điều an toàn và không nhận dạng được bạn."
        },
        {
            q: "Cyberbullying (bắt nạt trên mạng) là gì?",
            a: ["Chơi game online", "Nhắn tin xấu, đăng ảnh xấu, tẩy chay online", "Đăng ảnh đẹp", "Kết bạn online"],
            correct: 1,
            explain: "Bắt nạt trên mạng bao gồm: nhắn tin đe dọa, đăng ảnh/video xấu về người khác, tẩy chay, lan truyền tin đồn online. Đây là hành vi sai trái."
        },
        {
            q: "Nếu thấy nội dung xấu/đáng sợ trên mạng, bạn nên làm gì?",
            a: ["Xem tiếp cho biết", "Chia sẻ cho bạn bè", "Tắt đi và báo với bố mẹ ngay", "Bình luận vào đó"],
            correct: 2,
            explain: "Khi thấy nội dung xấu, hãy tắt ngay và báo với bố mẹ. Người lớn sẽ biết cách xử lý và bảo vệ bạn khỏi những nội dung không phù hợp."
        }
    ]
};

// ============================================
// MOCK DATA - Books/Booklets
// ============================================
export const mockBooks = [
    {
        id: 1,
        title: "Bí kíp tự bảo vệ",
        author: "Calmi",
        coverColor: "bg-gradient-to-br from-[#FF6B6B] to-[#FF8E8E]",
        icon: "/assets/shield_1320464.png",
        pages: 15,
        readPages: 0,
        chapters: [
            {
                title: "Chương 1: Quy tắc bàn tay",
                content: `🖐️ QUY TẮC BÀN TAY

Bàn tay có 5 ngón, mỗi ngón đại diện cho một quy tắc an toàn:

👍 Ngón cái - NÓI KHÔNG
Bạn có quyền nói "KHÔNG" khi ai đó làm bạn khó chịu, kể cả người lớn.

👆 Ngón trỏ - BỎ ĐI
Nếu cảm thấy không an toàn, hãy bỏ đi ngay đến nơi có người đông.

🖕 Ngón giữa - CHẠY NHANH
Chạy thật nhanh đến nơi an toàn: cửa hàng, trường học, nhà hàng xóm.

💍 Ngón áp út - KỂ LẠI
Luôn kể với người lớn tin cậy những gì đã xảy ra, dù là bí mật.

🤙 Ngón út - DANH SÁCH AN TOÀN
Nhớ số điện thoại của 3 người lớn tin cậy mà bạn có thể gọi khi cần.

---

💡 Ghi nhớ: Bạn không bao giờ có lỗi khi ai đó làm hại bạn. Hãy luôn kể với người lớn tin cậy!`
            },
            {
                title: "Chương 2: Người lạ và người quen",
                content: `👥 NGƯỜI LẠ VÀ NGƯỜI QUEN

Người lạ là ai?
Là người bạn chưa từng gặp hoặc không biết rõ, kể cả họ nói quen bố mẹ bạn.

Khi người lạ:
• Rủ bạn đi cùng: Nói KHÔNG, chạy đi
• Cho kẹo/quà: Không nhận, không theo
• Hỏi đường/nhờ giúp: Nói "Bạn không biết, hỏi người lớn đi ạ"
• Nói bố mẹ nhờ đón: Không tin, gọi điện hỏi bố mẹ

Người quen nguy hiểm:
Đôi khi người quen cũng có thể gây hại. Nếu BẤT KỲ AI làm bạn khó chịu:
• Chạm vào vùng riêng tư
• Bảo giữ bí mật đáng sợ
• Làm bạn cảm thấy sợ hãi

➡️ Hãy KỂ NGAY với bố mẹ hoặc thầy cô!

---

🔔 Mật mã gia đình:
Hãy tạo một mật mã bí mật với bố mẹ. Nếu ai đó nói bố mẹ nhờ đón mà không biết mật mã → Đó là người xấu!`
            },
            {
                title: "Chương 3: Vùng riêng tư",
                content: `🩱 VÙNG RIÊNG TƯ

Vùng riêng tư là gì?
Là những vùng trên cơ thể được đồ bơi che phủ.

Quy tắc quan trọng:
1. Vùng riêng tư thuộc về BẠN
2. Không ai được nhìn hoặc chạm vào
3. Bạn cũng không nhìn/chạm vào vùng riêng tư của người khác

Ngoại lệ - Chạm OK khi:
• Bác sĩ khám bệnh (có bố mẹ đi cùng)
• Bố mẹ giúp bạn khi còn nhỏ/bị đau

Nếu ai đó chạm không OK:
1. Nói TO: "DỪNG LẠI! KHÔNG ĐƯỢC!"
2. Bỏ chạy đến chỗ đông người
3. Kể NGAY với bố mẹ/thầy cô

---

⭐ Nhớ: Cơ thể bạn thuộc về BẠN. Bạn có quyền quyết định ai được chạm vào. Nếu ai vi phạm, ĐÓ KHÔNG PHẢI LỖI CỦA BẠN!`
            }
        ]
    },
    {
        id: 2,
        title: "Cảm xúc của bạn",
        author: "Calmi",
        coverColor: "bg-gradient-to-br from-[#96A0DF] to-[#B8A0FF]",
        icon: "/assets/kiss_4138820.png",
        pages: 12,
        readPages: 0,
        chapters: [
            {
                title: "Chương 1: Gặp gỡ các cảm xúc",
                content: `🎭 GẶP GỠ CÁC CẢM XÚC

Cảm xúc giống như những người bạn đặc biệt sống trong lòng bạn:

😊 VUI VẺ (Joy)
Xuất hiện khi: Được khen, chơi với bạn, làm được việc tốt
Cảm giác: Nhẹ nhàng, muốn cười, muốn nhảy múa

😢 BUỒN BÃ (Sadness)
Xuất hiện khi: Mất đồ yêu thích, xa người thương, bị hiểu lầm
Cảm giác: Nặng nề, muốn khóc, muốn ở một mình

😠 TỨC GIẬN (Anger)
Xuất hiện khi: Bị đối xử bất công, bị trêu chọc, không được như ý
Cảm giác: Nóng bừng, tim đập nhanh, muốn la hét

😰 SỢ HÃI (Fear)
Xuất hiện khi: Gặp nguy hiểm, ở nơi lạ, xem phim kinh dị
Cảm giác: Lạnh người, run rẩy, muốn trốn

---

💡 Tất cả cảm xúc đều BÌNH THƯỜNG!
Giống như thời tiết có nắng có mưa, lòng bạn cũng có vui có buồn. Không có cảm xúc nào là xấu cả.`
            },
            {
                title: "Chương 2: Khi cảm xúc quá lớn",
                content: `🌊 KHI CẢM XÚC QUÁ LỚN

Đôi khi cảm xúc đến rất mạnh như sóng lớn. Đây là cách giúp bạn "lướt sóng":

🧘 KỸ THUẬT HÍT THỞ 5-5-5
1. Hít vào đếm 5
2. Giữ hơi đếm 5
3. Thở ra đếm 5
4. Lặp lại 3 lần

🐢 KỸ THUẬT RÙA
Khi giận, hãy làm như rùa:
1. Thu mình lại (khoanh tay, cúi đầu)
2. Hít thở sâu 3 lần
3. Nghĩ: "Mình bình tĩnh, mình OK"
4. Từ từ "ra khỏi mai"

🎨 XẢ CẢM XÚC LÀNH MẠNH
• Vẽ tranh về cảm xúc
• Viết nhật ký
• Chạy bộ/nhảy dây
• Hét vào gối
• Nặn đất sét/bóp bóng stress

---

⚠️ Không nên:
• Đánh/cắn người khác
• Đập phá đồ đạc
• Nói lời ác ý
• Tự làm đau mình`
            },
            {
                title: "Chương 3: Chia sẻ cảm xúc",
                content: `💬 CHIA SẺ CẢM XÚC

Nói ra cảm xúc giúp bạn nhẹ lòng hơn, giống như xả hơi từ quả bóng căng phồng.

📝 CÔNG THỨC NÓI CẢM XÚC:
"Tớ cảm thấy [CẢM XÚC] khi [TÌNH HUỐNG] vì [LÝ DO]"

Ví dụ:
• "Tớ cảm thấy BUỒN khi bạn không chơi cùng vì tớ muốn có bạn"
• "Tớ cảm thấy GIẬN khi bị lấy đồ vì đó là của tớ"

👂 NÓI VỚI AI?
• Bố mẹ, ông bà
• Thầy cô giáo
• Anh chị em ruột
• Bạn thân
• Cô tư vấn trường

🤝 LẮNG NGHE BẠN
Khi bạn buồn, hãy:
• Ngồi cạnh, im lặng lắng nghe
• Không phán xét ("Có gì mà buồn")
• Hỏi: "Bạn có muốn kể không?"
• Nói: "Mình hiểu. Mình ở đây với bạn"

---

💝 Chia sẻ cảm xúc không có nghĩa là yếu đuối. Đó là dũng cảm!`
            }
        ]
    },
    {
        id: 3,
        title: "Bạn bè tốt",
        author: "Calmi",
        coverColor: "bg-gradient-to-br from-[#6EE7B7] to-[#34D399]",
        icon: "/assets/6581471.png",
        pages: 10,
        readPages: 0,
        chapters: [
            {
                title: "Chương 1: Bạn tốt là như thế nào?",
                content: `🌟 BẠN TỐT LÀ NHƯ THẾ NÀO?

Bạn tốt SẼ:
✅ Vui khi bạn thành công
✅ An ủi khi bạn buồn
✅ Giữ bí mật (trừ bí mật nguy hiểm)
✅ Chia sẻ và nhường nhịn
✅ Xin lỗi khi làm sai
✅ Tôn trọng ý kiến của bạn
✅ Chơi cùng, không bỏ rơi

Bạn không tốt SẼ:
❌ Ghen tị khi bạn được khen
❌ Trêu chọc, nói xấu sau lưng
❌ Ép bạn làm điều sai
❌ Chỉ tìm bạn khi cần
❌ Doạ không chơi nếu không theo ý họ

---

💭 Suy ngẫm:
Bạn có phải là bạn tốt không? Hãy nhìn lại xem bạn đã làm được những điều ở cột "Bạn tốt" chưa nhé!`
            },
            {
                title: "Chương 2: Cách kết bạn mới",
                content: `👋 CÁCH KẾT BẠN MỚI

Bước 1: Mỉm cười và chào
"Chào bạn! Mình là [tên]. Bạn tên gì?"

Bước 2: Tìm điểm chung
• "Bạn thích chơi gì?"
• "Bạn thích xem phim gì?"
• "Bạn có thích [sở thích của bạn] không?"

Bước 3: Rủ chơi cùng
"Bạn có muốn chơi cùng mình không?"
"Giờ ra chơi mình chơi [trò gì] nhé?"

Bước 4: Lắng nghe
Khi bạn nói, hãy nhìn vào mắt bạn và gật đầu cho thấy bạn đang lắng nghe.

💡 Mẹo nhỏ:
• Khen điều bạn thích ở bạn: "Áo bạn đẹp quá!"
• Giúp đỡ khi bạn cần: "Để mình giúp bạn nhé"
• Nhớ tên và sở thích của bạn

---

😊 Kết bạn cần thời gian. Đừng nản nếu không thành công ngay lần đầu!`
            }
        ]
    },
    {
        id: 4,
        title: "An toàn trên mạng",
        author: "Calmi",
        coverColor: "bg-gradient-to-br from-[#60A5FA] to-[#3B82F6]",
        icon: "/assets/3043867.png",
        pages: 12,
        readPages: 0,
        chapters: [
            {
                title: "Chương 1: Bí mật online",
                content: `🔐 BÍ MẬT ONLINE

KHÔNG chia sẻ lên mạng:
🚫 Họ tên đầy đủ
🚫 Địa chỉ nhà
🚫 Tên trường, lớp
🚫 Số điện thoại
🚫 Ảnh có đồng phục/biển số xe
🚫 Lịch trình (đi đâu, khi nào)

CÓ THỂ chia sẻ:
✅ Nickname (biệt danh)
✅ Sở thích chung chung
✅ Ảnh phong cảnh
✅ Tranh vẽ, bài hát yêu thích

🔑 Mật khẩu thông minh:
• Dài ít nhất 8 ký tự
• Có chữ HOA, chữ thường, số
• Không dùng ngày sinh, tên
• Không chia sẻ với BẤT KỲ AI
• Đổi mật khẩu định kỳ

---

💡 Mọi thứ đăng lên mạng có thể ở đó MÃI MÃI, kể cả khi bạn xóa đi!`
            },
            {
                title: "Chương 2: Người lạ online",
                content: `👤 **NGƯỜI LẠ ONLINE**

**Người lạ online nguy hiểm hơn ngoài đời vì:**
- Bạn không biết họ thật sự là ai
- Họ có thể giả làm trẻ bạn
- Họ có thể dùng ảnh người khác

**🚨 DẤU HIỆU NGUY HIỂM:**
- Khen bạn quá nhiều
- Muốn nói chuyện riêng/bí mật
- Hỏi thông tin cá nhân
- Xin ảnh cá nhân
- Muốn gặp ngoài đời
- Gửi quà/tiền

**KHI GẶP NGƯỜI LẠ ONLINE:**
1. KHÔNG trả lời
2. KHÔNG kết bạn
3. CHẶN và báo cáo
4. KỂ ngay với bố mẹ

---

📱 Bố mẹ không phải "soi mói" bạn. Họ CHỈ muốn bảo vệ bạn khỏi người xấu!`
            },
            {
                title: "Chương 3: Bắt nạt trên mạng",
                content: `💔 **BẮT NẠT TRÊN MẠNG (CYBERBULLYING)**

**Bắt nạt online là:**
- Nhắn tin xúc phạm, chửi bới
- Đăng ảnh/video xấu
- Tẩy chay, loại khỏi nhóm
- Lan truyền tin đồn sai
- Lập tài khoản giả để làm nhục

**NẾU BẠN BỊ BẮT NẠT ONLINE:**
1. **KHÔNG** trả lời/đáp trả
2. **CHỤP MÀN HÌNH** làm bằng chứng
3. **CHẶN** người đó
4. **BÁO CÁO** lên ứng dụng
5. **KỂ** với bố mẹ/thầy cô

**NẾU THẤY BẠN BỊ BẮT NẠT:**
- KHÔNG like/share bài xấu
- BÁO với người lớn
- ĐỘNG VIÊN bạn

---

❤️ Lời nói trên mạng cũng gây đau như ngoài đời. Hãy là người lan tỏa yêu thương, không phải ghét bỏ!`
            }
        ]
    }
];

// Fallback data for offline mode
export const fallbackData = {
    featuredContent: [
        { id: 1, title: "Bí kíp kết bạn", subtitle: "Học cách làm quen mới", icon: "🤝", tag: "MỚI", image: '/assets/teamwork_5807852.png' },
        { id: 2, title: "Kiềm chế nóng giận", subtitle: "Giữ bình tĩnh khi bị trêu", icon: "🧘", tag: "HAY", image: '/assets/flu_3411516.png' },
        { id: 3, title: "An toàn trên mạng", subtitle: "Bảo vệ bản thân online", icon: "🛡️", tag: "QUAN TRỌNG", image: '/assets/verify_1564260.png' }
    ],
    topics: [
        { id: 1, title: 'Phòng chống bạo lực', desc: 'Nhận biết và tự vệ', icon: '🛡️', color: 'bg-[#D6F1FF]', borderColor: 'border-[#8FBFFF]', quizType: 'bullying' },
        { id: 2, title: 'Tự bảo vệ bản thân', desc: 'Học cách nói "Không"', icon: '💪', color: 'bg-[#FFE2E9]', borderColor: 'border-[#FF7D99]', quizType: 'safety' },
        { id: 3, title: 'Quản lý cảm xúc', desc: 'Làm chủ cơn giận', icon: '🧘', color: 'bg-[#EBE9FF]', borderColor: 'border-[#9BA0E8]', quizType: 'emotions' },
        { id: 4, title: 'An toàn trên mạng', desc: 'Bảo vệ bản thân online', icon: '🌐', color: 'bg-[#D6F1FF]', borderColor: 'border-[#60A5FA]', quizType: 'online_safety' }
    ]
};

// Helper functions for topic styling
const getTopicIcon = (topic) => {
    const icons = {
        stress: '😰',
        anxiety: '😟',
        bullying: '🛡️',
        kindness: '💚',
        confidence: '💪',
        emotional_regulation: '🧘',
    };
    return icons[topic] || '📚';
};

const getTopicColor = (topic) => {
    const colors = {
        stress: 'bg-[#FFE2E9]',
        anxiety: 'bg-[#EBE9FF]',
        bullying: 'bg-[#D6F1FF]',
        kindness: 'bg-[#D6F1FF]',
        confidence: 'bg-[#FFE2E9]',
        emotional_regulation: 'bg-[#EBE9FF]',
    };
    return colors[topic] || 'bg-[#F8F9FD]';
};

const getTopicBorderColor = (topic) => {
    const colors = {
        stress: 'border-[#FF7D99]',
        anxiety: 'border-[#9BA0E8]',
        bullying: 'border-[#8FBFFF]',
        kindness: 'border-[#8FBFFF]',
        confidence: 'border-[#FF7D99]',
        emotional_regulation: 'border-[#9BA0E8]',
    };
    return colors[topic] || 'border-gray-200';
};


/**
 * Lấy danh sách nội dung giáo dục
 */
export const getContents = async (params = {}) => {
    try {
        const response = await educationAPI.getContents(params);
        // Axios interceptor unwraps, so response = { status_code, success, data: { contents: [...] }, message }
        const contents = response.data?.contents || [];
        // Transform to frontend format with required fields
        return contents.map(c => ({
            id: c.id,
            title: c.title,
            desc: c.description,
            icon: getTopicIcon(c.topic),
            color: getTopicColor(c.topic),
            borderColor: getTopicBorderColor(c.topic),
            lessons: [], // Will be populated on detail view
            topic: c.topic,
            contentType: c.content_type,
        }));
    } catch (error) {
        console.error('Get contents error:', error);
        return fallbackData.topics;
    }
};

/**
 * Lấy chi tiết nội dung (bao gồm câu hỏi cho quiz)
 */
export const getContentDetail = async (contentId) => {
    try {
        const response = await educationAPI.getContentDetail(contentId);
        // Axios interceptor unwraps, so response = { status_code, success, data: {...}, message }
        return response.data;
    } catch (error) {
        console.error('Get content detail error:', error);
        return null;
    }
};

/**
 * Nộp bài tập
 */
export const submitExercise = async (contentId, answers, durationSeconds) => {
    try {
        // Backend expects answers as string array, convert if needed
        const stringAnswers = answers.map(a => String(a));

        const response = await educationAPI.submitExercise(contentId, {
            answers: stringAnswers,  // Backend expects list[str]
            duration_seconds: durationSeconds,
        });
        return {
            success: true,
            score: response.data.score,
            totalQuestions: response.data.total_questions,
            correctAnswers: response.data.correct_answers,
            message: response.message,
        };
    } catch (error) {
        console.error('Submit exercise error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Cập nhật tiến độ đọc sách
 */
export const updateBookletProgress = async (contentId, progressPercent) => {
    try {
        const response = await educationAPI.updateBookletProgress(contentId, progressPercent);
        return { success: true, ...response.data };
    } catch (error) {
        console.error('Update booklet progress error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Gửi kết quả minigame
 */
export const submitMinigameResult = async (contentId, score) => {
    try {
        const response = await educationAPI.submitMinigameResult(contentId, score);
        return {
            success: true,
            score: response.data.score,
            rewardPoints: response.data.reward_points,
            message: response.message,
        };
    } catch (error) {
        console.error('Submit minigame result error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Lấy lời nhắn tốt đẹp hôm nay
 */
export const getDailyMessage = async () => {
    try {
        const response = await educationAPI.getDailyMessage();
        return {
            id: response.data.id,
            message: response.data.message_text,
            date: response.data.active_date,
            hasResponded: response.data.has_responded,
            myResponse: response.data.my_response,
        };
    } catch (error) {
        console.error('Get daily message error:', error);
        return {
            id: 0,
            message: "Hôm nay, hãy thử nói một điều tốt đẹp với ai đó nhé! 💚",
            date: new Date().toISOString().split('T')[0],
            hasResponded: false,
            isOffline: true,
        };
    }
};

/**
 * Phản hồi lời nhắn hôm nay
 */
export const respondToDailyMessage = async (responseText) => {
    try {
        const response = await educationAPI.respondToDailyMessage(responseText);
        return { success: true, message: response.message };
    } catch (error) {
        console.error('Respond to daily message error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Lấy lịch sử học tập
 */
export const getLearningHistory = async () => {
    try {
        const response = await educationAPI.getHistory();
        return {
            exercises: response.data.exercises || [],
            booklets: response.data.booklets || [],
            minigames: response.data.minigames || [],
            totalPoints: response.data.total_points || 0,
        };
    } catch (error) {
        console.error('Get learning history error:', error);
        return { exercises: [], booklets: [], minigames: [], totalPoints: 0 };
    }
};

// Legacy exports for backward compatibility
export const getFeaturedContent = () => Promise.resolve(fallbackData.featuredContent);
export const getTopics = () => getContents({ content_type: 'EXERCISE' });

export const getRecommendedBooks = async () => {
    try {
        const response = await educationAPI.getContents({ content_type: 'BOOKLET', limit: 10 });
        return (response.data.contents || []).map(book => ({
            id: book.id,
            title: book.title,
            author: "Calmi",
            coverColor: "bg-[#FFD770]",
            icon: "📚",
            desc: book.description,
            pages: 100,
            readPages: 0,
        }));
    } catch (error) {
        console.error('Get recommended books error:', error);
        return [
            { id: 1, title: "Hoàng Tử Bé", author: "Antoine", coverColor: "bg-[#FFD770]", icon: "🤴", pages: 120, readPages: 60 },
            { id: 2, title: "Dế Mèn Phiêu Lưu Ký", author: "Tô Hoài", coverColor: "bg-[#A7F3D0]", icon: "🦗", pages: 180, readPages: 180 },
        ];
    }
};

export default {
    getContents,
    getContentDetail,
    submitExercise,
    updateBookletProgress,
    submitMinigameResult,
    getDailyMessage,
    respondToDailyMessage,
    getLearningHistory,
    getFeaturedContent,
    getTopics,
    getRecommendedBooks,
};
