-- School invite codes, news, shared report notes, notification links and learning content.

-- Students and staff join a school with a code its admin hands out.
CREATE OR REPLACE FUNCTION new_invite_code() RETURNS text LANGUAGE sql VOLATILE AS
$$ SELECT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)) $$;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS invite_code VARCHAR(16);
UPDATE schools SET invite_code = new_invite_code() WHERE invite_code IS NULL;
ALTER TABLE schools ALTER COLUMN invite_code SET DEFAULT new_invite_code();
ALTER TABLE schools ALTER COLUMN invite_code SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_schools_invite_code ON schools (invite_code);

-- Severity is only a guess when AI has not looked at the report.
ALTER TABLE reports ALTER COLUMN severity_level SET DEFAULT 'UNASSESSED';

-- A note stays internal unless the handler chooses to share it with the reporter.
ALTER TABLE report_status_history ADD COLUMN IF NOT EXISTS visible_to_reporter BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_report_status_history_report ON report_status_history (report_id, changed_at);
CREATE INDEX IF NOT EXISTS idx_report_destinations_report ON report_destinations (report_id);
CREATE INDEX IF NOT EXISTS idx_report_destinations_user ON report_destinations (destination_user_id);
CREATE INDEX IF NOT EXISTS idx_report_destinations_org ON report_destinations (destination_support_org_id);

-- Lets the app open the report a notification is about.
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS report_id BIGINT REFERENCES reports(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS news_articles (
    id             BIGSERIAL PRIMARY KEY,
    school_id      BIGINT REFERENCES schools(id) ON DELETE CASCADE,  -- NULL = every school
    author_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    slug           VARCHAR(100) UNIQUE,                              -- only for built-in articles
    title          VARCHAR(200) NOT NULL,
    summary        VARCHAR(500) NOT NULL DEFAULT '',
    content        TEXT NOT NULL,
    category       VARCHAR(30) NOT NULL DEFAULT 'GENERAL',
    emoji          VARCHAR(16) NOT NULL DEFAULT '📰',
    source         VARCHAR(255),
    status         VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
    published_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_news_published ON news_articles (status, school_id, published_at DESC);

INSERT INTO news_articles (slug, title, summary, category, emoji, source, status, published_at, content) VALUES
('goi-111', 'Tổng đài 111: khi nào nên gọi và chuyện gì xảy ra sau đó',
 'Số 111 miễn phí, hoạt động 24/7. Bạn có thể gọi cho mình hoặc cho một người bạn.',
 'SAFETY', '☎️', 'Ban biên tập Calmi', 'PUBLISHED', now(),
$body$111 là Tổng đài điện thoại quốc gia bảo vệ trẻ em. Cuộc gọi miễn phí và có người trực cả ngày lẫn đêm.

Bạn có thể gọi khi:
• Bạn hoặc một người bạn bị đánh, bị đe dọa, bị bắt nạt kéo dài.
• Có người chạm vào bạn hoặc ép bạn làm điều khiến bạn sợ hay khó chịu.
• Bạn thấy tuyệt vọng, có ý nghĩ làm đau bản thân và cần nói chuyện ngay.
• Bạn không chắc chuyện của mình có "đủ nghiêm trọng" hay không. Cứ gọi để hỏi.

Trước khi gọi, nếu được, hãy:
• Tìm một chỗ an toàn và đủ yên tĩnh.
• Nói bạn đang ở đâu và chuyện gì đang xảy ra. Bạn không cần kể thật trôi chảy.

Nếu đang nguy hiểm ngay lúc này, hãy gọi 113 (công an) hoặc 115 (cấp cứu), hoặc chạy đến chỗ có người lớn.$body$),
('ban-bi-bat-nat', 'Khi thấy bạn mình bị bắt nạt, làm gì để giúp mà vẫn an toàn?',
 'Bạn không cần phải lao vào can. Có nhiều cách giúp khác hiệu quả hơn.',
 'BULLYING', '🤝', 'Ban biên tập Calmi', 'PUBLISHED', now() - interval '1 minute',
$body$Người chứng kiến có thể thay đổi mọi chuyện. Bạn không cần phải là người mạnh nhất lớp.

Ngay lúc đó:
• Đừng cười theo, đừng quay clip để đăng lên mạng.
• Nếu thấy an toàn, gọi bạn ấy ra chỗ khác: "Đi với mình một lát, cô đang tìm bạn".
• Nếu có đánh nhau, đừng nhảy vào can. Chạy đi gọi thầy cô hoặc bác bảo vệ.

Sau đó:
• Hỏi han bạn: "Mình thấy chuyện lúc nãy rồi. Bạn có ổn không?"
• Đi cùng bạn đến gặp một người lớn tin cậy.
• Giữ lại bằng chứng nếu là tin nhắn hoặc bài đăng.
• Gửi báo cáo cho nhà trường qua mục Gửi thư trong ứng dụng. Bạn có thể chọn ẩn danh.

Báo người lớn không phải là mách lẻo. Mách lẻo là để bạn khác bị phạt, còn báo là để ai đó được an toàn.$body$),
('ap-luc-thi-cu', 'Áp lực thi cử: 5 việc nhỏ giúp đầu óc nhẹ hơn',
 'Không cần thay đổi cả thời khóa biểu, chỉ cần bắt đầu bằng một việc.',
 'WELLBEING', '📚', 'Ban biên tập Calmi', 'PUBLISHED', now() - interval '2 minutes',
$body$Hồi hộp trước kỳ thi là chuyện bình thường. Khi nó làm bạn mất ngủ hoặc không học nổi, hãy thử:

1. Chia nhỏ bài. Viết ra việc của hôm nay, tối đa ba việc.
2. Học 25 phút, nghỉ 5 phút. Lúc nghỉ hãy đứng dậy, đừng lướt điện thoại.
3. Ngủ đủ. Thức trắng đêm khiến bạn khó nhớ bài hơn.
4. Thở chậm. Hít vào đếm 4, thở ra đếm 6, làm 10 lần. Mục Bài tập có bài hít thở hướng dẫn bạn.
5. Nói ra. "Con đang thấy áp lực quá" là đủ để bắt đầu một cuộc nói chuyện.

Điểm số cho biết bạn làm bài hôm đó thế nào, không nói lên bạn là người ra sao.

Nếu căng thẳng kéo dài nhiều tuần, hãy gặp thầy cô tư vấn tâm lý hoặc người lớn bạn tin tưởng.$body$),
('bat-nat-qua-mang', 'Bị bắt nạt qua mạng: giữ bằng chứng trước, chặn sau',
 'Các bước đơn giản khi có người nhắn tin xúc phạm hoặc đăng ảnh của bạn.',
 'ONLINE_SAFETY', '📱', 'Ban biên tập Calmi', 'PUBLISHED', now() - interval '3 minutes',
$body$Bắt nạt qua mạng có thể là tin nhắn xúc phạm, lập nhóm nói xấu, đăng ảnh không xin phép hoặc giả mạo tài khoản.

Hãy làm theo thứ tự:
1. Đừng trả lời lúc đang giận.
2. Chụp màn hình, giữ lại ngày giờ và tên tài khoản.
3. Chặn người đó và báo cáo nội dung với nền tảng.
4. Kể với bố mẹ hoặc thầy cô, đưa họ xem ảnh chụp.
5. Đổi mật khẩu nếu nghi ngờ tài khoản bị lộ.

Nếu ai đó dọa phát tán ảnh riêng tư của bạn: không gửi thêm ảnh, không gửi tiền, và báo người lớn ngay. Đó không phải lỗi của bạn. Bạn có thể gọi 111 để được hướng dẫn.$body$),
('ngu-du-giac', 'Giấc ngủ và cảm xúc: vì sao thiếu ngủ làm mình dễ cáu',
 'Ngủ đủ là một trong những cách chăm sóc tinh thần đơn giản nhất.',
 'WELLBEING', '😴', 'Ban biên tập Calmi', 'PUBLISHED', now() - interval '4 minutes',
$body$Khi thiếu ngủ, bạn dễ cáu, dễ buồn và khó tập trung hơn. Tuổi học sinh thường cần khoảng 8 đến 10 tiếng mỗi đêm.

Vài thói quen dễ thử:
• Đi ngủ và thức dậy vào giờ gần giống nhau, kể cả cuối tuần.
• Cất điện thoại xa giường khoảng 30 phút trước khi ngủ.
• Tránh trà đặc, cà phê, nước tăng lực vào buổi chiều và tối.
• Nếu đầu cứ nghĩ mãi, hãy viết ra giấy hoặc vào Nhật ký cảm xúc rồi để đó cho ngày mai.

Nếu bạn mất ngủ hoặc gặp ác mộng thường xuyên trong nhiều tuần, hãy nói với bố mẹ hoặc cán bộ y tế.$body$)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE education_contents ADD COLUMN IF NOT EXISTS slug VARCHAR(100);
CREATE UNIQUE INDEX IF NOT EXISTS uq_education_contents_slug ON education_contents (slug);
ALTER TABLE exercise_questions ADD COLUMN IF NOT EXISTS explanation TEXT;

-- Learning content the app ships with. Scores and reading progress refer to these rows.
INSERT INTO education_contents (content_type, slug, title, description, topic) VALUES
    ('EXERCISE', 'quiz-bullying', 'Phòng chống bạo lực học đường', 'Nhận biết và ứng phó khi bị bắt nạt', 'bullying'),
    ('EXERCISE', 'quiz-safety', 'Tự bảo vệ bản thân', 'Người lạ, vùng riêng tư và bí mật xấu', 'safety'),
    ('EXERCISE', 'quiz-emotions', 'Quản lý cảm xúc', 'Hiểu và gọi tên cảm xúc của mình', 'emotional_regulation'),
    ('EXERCISE', 'quiz-online-safety', 'An toàn trên mạng', 'Mật khẩu, người lạ và bắt nạt qua mạng', 'online_safety'),
    ('EXERCISE', 'practice-breathing', 'Bài tập hít thở', 'Hít thở sâu theo nhịp để bình tâm', 'stress'),
    ('EXERCISE', 'practice-poem', 'Thơ chữa lành', 'Đọc và viết những câu thơ nhẹ nhàng', 'emotional_regulation'),
    ('BOOKLET', 'booklet-1', 'Bí kíp tự bảo vệ', 'Sách nhỏ 3 chương của Calmi', 'confidence'),
    ('BOOKLET', 'booklet-2', 'Cảm xúc của bạn', 'Sách nhỏ 3 chương của Calmi', 'confidence'),
    ('BOOKLET', 'booklet-3', 'Bạn bè tốt', 'Sách nhỏ 2 chương của Calmi', 'confidence'),
    ('BOOKLET', 'booklet-4', 'An toàn trên mạng', 'Sách nhỏ 3 chương của Calmi', 'confidence')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO exercise_questions (content_id, question_text, options, correct_answer, explanation, order_index)
SELECT c.id, v.question, v.options::jsonb, v.answer, v.explanation, v.position
FROM (VALUES
    ('quiz-bullying', 'Khi bị bạn khác trêu chọc, bạn nên làm gì đầu tiên?', '["Đánh lại bạn đó","Bỏ đi và báo với người lớn","Khóc thật to","Trêu chọc lại"]', 'Bỏ đi và báo với người lớn', 'Khi bị trêu chọc, cách tốt nhất là bình tĩnh bỏ đi và báo với thầy cô hoặc bố mẹ. Đánh nhau hoặc trêu chọc lại chỉ làm tình huống tệ hơn.', 0),
    ('quiz-bullying', 'Bạo lực học đường bao gồm những hành vi nào?', '["Chỉ đánh nhau","Chỉ chửi bới","Đánh, chửi, tẩy chay, bắt nạt online","Chỉ bắt nạt online"]', 'Đánh, chửi, tẩy chay, bắt nạt online', 'Bạo lực học đường có nhiều hình thức: bạo lực thể chất (đánh), bạo lực lời nói (chửi), bạo lực tinh thần (tẩy chay), và bạo lực mạng (cyberbullying).', 1),
    ('quiz-bullying', 'Nếu thấy bạn bị bắt nạt, bạn nên làm gì?', '["Cười theo những bạn khác","Giả vờ không thấy","Báo với thầy cô hoặc người lớn","Quay video đăng lên mạng"]', 'Báo với thầy cô hoặc người lớn', 'Khi thấy bạn bị bắt nạt, bạn nên báo với người lớn để họ can thiệp. Đừng im lặng vì điều đó khiến kẻ bắt nạt nghĩ họ có thể tiếp tục.', 2),
    ('quiz-bullying', 'Đâu là dấu hiệu cho thấy một bạn đang bị bắt nạt?', '["Hay cười đùa vui vẻ","Sợ đi học, thu mình, hay buồn","Có nhiều bạn bè","Học giỏi hơn"]', 'Sợ đi học, thu mình, hay buồn', 'Trẻ bị bắt nạt thường có dấu hiệu: sợ đi học, thu mình, buồn bã, mất đồ dùng, thay đổi thói quen ăn ngủ.', 3),
    ('quiz-bullying', 'Tại sao không nên im lặng khi bị bắt nạt?', '["Vì sẽ bị phạt","Vì người lớn sẽ giúp bạn và ngăn chặn việc bắt nạt tiếp diễn","Vì bạn bè sẽ cười","Vì sẽ được quà"]', 'Vì người lớn sẽ giúp bạn và ngăn chặn việc bắt nạt tiếp diễn', 'Im lặng khiến kẻ bắt nạt nghĩ họ có thể tiếp tục. Nói ra giúp người lớn can thiệp, bảo vệ bạn và ngăn chuyện tương tự xảy ra với bạn khác.', 4),
    ('quiz-safety', 'Khi có người lạ rủ bạn đi cùng, bạn nên làm gì?', '["Đi theo ngay","Hỏi họ có kẹo không","Nói ''Không'' và chạy đến chỗ có người lớn","Im lặng đi theo"]', 'Nói ''Không'' và chạy đến chỗ có người lớn', 'Luôn nói ''KHÔNG'' với người lạ muốn dẫn bạn đi. Chạy ngay đến chỗ có người lớn tin cậy và kể lại chuyện.', 0),
    ('quiz-safety', 'Ai là ''người lớn tin cậy'' mà bạn có thể nhờ giúp đỡ?', '["Người lạ trên đường","Bố mẹ, thầy cô, bác bảo vệ trường","Ai cũng được","Người bán hàng online"]', 'Bố mẹ, thầy cô, bác bảo vệ trường', 'Người lớn tin cậy là những người bạn quen biết rõ như: bố mẹ, ông bà, thầy cô, bác bảo vệ trường, cô y tá trường.', 1),
    ('quiz-safety', 'Vùng riêng tư trên cơ thể là những vùng nào?', '["Chỉ có bàn tay","Vùng được đồ bơi che phủ","Chỉ có khuôn mặt","Toàn bộ cơ thể"]', 'Vùng được đồ bơi che phủ', 'Vùng riêng tư là những vùng được đồ bơi che phủ. Không ai được chạm vào vùng này trừ bố mẹ/bác sĩ khi cần chăm sóc sức khỏe.', 2),
    ('quiz-safety', 'Nếu ai đó chạm vào bạn khiến bạn khó chịu, bạn nên làm gì?', '["Im lặng vì xấu hổ","Nói ''DỪNG LẠI'', bỏ đi và kể với người lớn tin cậy","Chấp nhận vì đó là người lớn","Quên đi"]', 'Nói ''DỪNG LẠI'', bỏ đi và kể với người lớn tin cậy', 'Bạn có quyền nói KHÔNG với bất kỳ ai chạm vào bạn khiến bạn khó chịu. Hãy bỏ đi ngay và kể với người lớn tin cậy. Đó không phải lỗi của bạn.', 3),
    ('quiz-safety', 'Bí mật ''tốt'' khác với bí mật ''xấu'' như thế nào?', '["Không có sự khác biệt","Bí mật tốt là bất ngờ vui, bí mật xấu khiến bạn sợ hãi/khó chịu","Bí mật xấu là quà sinh nhật","Bí mật tốt là điều đáng sợ"]', 'Bí mật tốt là bất ngờ vui, bí mật xấu khiến bạn sợ hãi/khó chịu', 'Bí mật TỐT là điều vui vẻ (như quà bất ngờ). Bí mật XẤU khiến bạn sợ, khó chịu, hoặc được dặn không được nói với ai. Bí mật xấu cần được kể với người lớn.', 4),
    ('quiz-emotions', 'Khi bạn rất tức giận, cách nào giúp bình tĩnh lại?', '["Đập phá đồ đạc","Hít thở sâu, đếm từ 1 đến 10","La hét thật to","Đánh người khác"]', 'Hít thở sâu, đếm từ 1 đến 10', 'Hít thở sâu và đếm số giúp não bộ bình tĩnh lại. Đây là kỹ thuật đơn giản nhưng rất hiệu quả để kiểm soát cơn giận.', 0),
    ('quiz-emotions', 'Tất cả cảm xúc đều được chấp nhận, đúng hay sai?', '["Sai, chỉ cảm xúc vui mới tốt","Đúng, mọi cảm xúc đều bình thường","Sai, buồn là xấu","Sai, giận là không tốt"]', 'Đúng, mọi cảm xúc đều bình thường', 'Mọi cảm xúc (vui, buồn, giận, sợ) đều bình thường và được chấp nhận. Quan trọng là cách bạn thể hiện cảm xúc đó một cách lành mạnh.', 1),
    ('quiz-emotions', 'Khi buồn, bạn có thể làm gì để cảm thấy tốt hơn?', '["Giữ trong lòng không nói ai","Nói chuyện với người thân, vẽ tranh, nghe nhạc","Đổ lỗi cho người khác","Ăn thật nhiều kẹo"]', 'Nói chuyện với người thân, vẽ tranh, nghe nhạc', 'Chia sẻ cảm xúc với người thân hoặc làm những hoạt động như vẽ, nghe nhạc, chơi thể thao giúp giải tỏa nỗi buồn một cách lành mạnh.', 2),
    ('quiz-emotions', '"Cảm xúc giống như thời tiết" nghĩa là gì?', '["Cảm xúc không quan trọng","Cảm xúc đến rồi đi, không ở mãi","Cảm xúc chỉ có khi trời mưa","Cảm xúc phụ thuộc nhiệt độ"]', 'Cảm xúc đến rồi đi, không ở mãi', 'Giống như mây mưa rồi sẽ tan, cảm xúc tiêu cực cũng sẽ qua đi. Điều này giúp bạn hiểu rằng khi buồn hay giận, cảm giác đó không kéo dài mãi.', 3),
    ('quiz-emotions', 'Khi bạn của bạn đang buồn, bạn nên làm gì?', '["Trêu chọc cho bạn vui","Bỏ đi vì không liên quan","Lắng nghe và hỏi bạn có cần giúp gì không","Nói bạn đừng buồn nữa"]', 'Lắng nghe và hỏi bạn có cần giúp gì không', 'Lắng nghe là món quà tuyệt vời nhất. Đôi khi bạn chỉ cần có người ở bên và hiểu mình, không cần lời khuyên hay giải pháp ngay.', 4),
    ('quiz-online-safety', 'Có nên chia sẻ mật khẩu với bạn thân không?', '["Có, vì là bạn thân","Không, mật khẩu chỉ mình bạn biết","Có, nếu bạn hứa giữ bí mật","Tùy lúc"]', 'Không, mật khẩu chỉ mình bạn biết', 'Mật khẩu là bí mật chỉ mình bạn biết, giống như chìa khóa nhà. Không chia sẻ với bất kỳ ai, kể cả bạn thân nhất.', 0),
    ('quiz-online-safety', 'Khi có người lạ trên mạng muốn làm quen, bạn nên làm gì?', '["Kết bạn ngay","Cho họ địa chỉ nhà","Không trả lời và báo với bố mẹ","Gửi ảnh cho họ"]', 'Không trả lời và báo với bố mẹ', 'Người lạ trên mạng có thể giả danh. Không bao giờ chia sẻ thông tin cá nhân hoặc gặp mặt người lạ online. Báo ngay với bố mẹ.', 1),
    ('quiz-online-safety', 'Thông tin nào KHÔNG nên chia sẻ lên mạng xã hội?', '["Sở thích đọc sách","Địa chỉ nhà, trường học, số điện thoại","Bức tranh bạn vẽ","Bài hát bạn thích"]', 'Địa chỉ nhà, trường học, số điện thoại', 'Thông tin cá nhân như địa chỉ, trường học, số điện thoại có thể bị người xấu lợi dụng. Chỉ chia sẻ những điều an toàn và không nhận dạng được bạn.', 2),
    ('quiz-online-safety', 'Cyberbullying (bắt nạt trên mạng) là gì?', '["Chơi game online","Nhắn tin xấu, đăng ảnh xấu, tẩy chay online","Đăng ảnh đẹp","Kết bạn online"]', 'Nhắn tin xấu, đăng ảnh xấu, tẩy chay online', 'Bắt nạt trên mạng bao gồm: nhắn tin đe dọa, đăng ảnh/video xấu về người khác, tẩy chay, lan truyền tin đồn online. Đây là hành vi sai trái.', 3),
    ('quiz-online-safety', 'Nếu thấy nội dung xấu/đáng sợ trên mạng, bạn nên làm gì?', '["Xem tiếp cho biết","Chia sẻ cho bạn bè","Tắt đi và báo với bố mẹ ngay","Bình luận vào đó"]', 'Tắt đi và báo với bố mẹ ngay', 'Khi thấy nội dung xấu, hãy tắt ngay và báo với bố mẹ. Người lớn sẽ biết cách xử lý và bảo vệ bạn khỏi những nội dung không phù hợp.', 4)
) AS v(slug, question, options, answer, explanation, position)
JOIN education_contents c ON c.slug = v.slug
WHERE NOT EXISTS (SELECT 1 FROM exercise_questions q WHERE q.content_id = c.id);

-- A pool for the daily message. The past dates keep the UNIQUE column free for messages planned
-- for a real day; on other days the app rotates through the pool.
INSERT INTO daily_kind_messages (message_text, active_date)
SELECT * FROM (VALUES
    ('Hôm nay, hãy thử nói một lời tốt đẹp với bạn bè hoặc người thân nhé! 💚', DATE '2000-01-01' + 0),
    ('Một nụ cười nhỏ có thể làm sáng cả ngày của ai đó. Hãy mỉm cười thật nhiều hôm nay! 😊', DATE '2000-01-01' + 1),
    ('Giúp đỡ ai đó hôm nay, dù là việc nhỏ. Bạn sẽ thấy vui lắm đấy! 🌟', DATE '2000-01-01' + 2),
    ('Hãy lắng nghe khi bạn bè chia sẻ. Đôi khi chỉ cần được lắng nghe là đủ. 💙', DATE '2000-01-01' + 3),
    ('Cảm ơn ai đó đã giúp đỡ bạn. Lòng biết ơn làm cuộc sống tốt đẹp hơn! 🙏', DATE '2000-01-01' + 4),
    ('Chia sẻ đồ ăn, đồ chơi với bạn. Niềm vui được nhân đôi khi chia sẻ! 🤝', DATE '2000-01-01' + 5),
    ('Hãy kiên nhẫn với bản thân. Ai cũng có lúc sai, quan trọng là biết sửa. 💪', DATE '2000-01-01' + 6),
    ('Ôm bố mẹ hoặc người thân một cái. Tình yêu thương không cần nhiều lời! 🤗', DATE '2000-01-01' + 7),
    ('Hãy dọn dẹp góc học tập của mình. Không gian gọn gàng, tâm trí thư thái! ✨', DATE '2000-01-01' + 8),
    ('Chơi cùng em nhỏ hoặc giúp đỡ các em. Bạn là tấm gương tốt đấy! 🌈', DATE '2000-01-01' + 9),
    ('Viết một lời chúc tốt đẹp gửi đến bạn bè. Những lời yêu thương luôn lan tỏa! 💌', DATE '2000-01-01' + 10),
    ('Hãy ra ngoài hít thở không khí trong lành. Thiên nhiên mang đến sự bình yên. 🌳', DATE '2000-01-01' + 11),
    ('Kể cho bố mẹ nghe một ngày của bạn. Họ luôn muốn biết bạn đang làm gì! 👨‍👩‍👧', DATE '2000-01-01' + 12),
    ('Hãy thử một việc mới hôm nay. Mọi thay đổi đều bắt đầu từ bước đầu tiên! 🚀', DATE '2000-01-01' + 13),
    ('Đọc một cuốn sách hoặc truyện. Sách mở ra cả thế giới mới! 📚', DATE '2000-01-01' + 14),
    ('Hãy tự khen ngợi bản thân vì những điều tốt bạn đã làm. Bạn thật tuyệt! ⭐', DATE '2000-01-01' + 15),
    ('Giúp thầy cô hoặc bạn bè dọn dẹp lớp học. Cùng nhau làm mọi thứ dễ hơn! 🧹', DATE '2000-01-01' + 16),
    ('Hãy ngủ sớm tối nay. Giấc ngủ ngon giúp bạn khỏe mạnh và vui vẻ! 😴', DATE '2000-01-01' + 17),
    ('Vẽ hoặc viết gì đó cho người bạn yêu thương. Quà handmade ý nghĩa lắm! 🎨', DATE '2000-01-01' + 18),
    ('Tập thể dục hoặc chơi thể thao. Vận động giúp cơ thể và tinh thần khỏe! 🏃', DATE '2000-01-01' + 19),
    ('Hãy nói "Mình xin lỗi" nếu bạn đã sai. Xin lỗi cần sự dũng cảm! 💜', DATE '2000-01-01' + 20),
    ('Gọi điện hoặc nhắn tin hỏi thăm ông bà. Họ nhớ bạn nhiều lắm! 📞', DATE '2000-01-01' + 21),
    ('Hãy uống đủ nước và ăn một bữa ăn ngon. Chăm sóc bản thân là yêu thương mình! 🍎', DATE '2000-01-01' + 22),
    ('Chơi với thú cưng hoặc chăm sóc cây cối. Yêu thương lan tỏa đến mọi sinh vật! 🐾', DATE '2000-01-01' + 23),
    ('Hãy viết nhật ký về những điều tốt đẹp trong ngày. Biết ơn mang đến hạnh phúc! 📝', DATE '2000-01-01' + 24),
    ('Chia sẻ với bạn bè về sở thích của mình. Kết nối làm tình bạn bền chặt! 💛', DATE '2000-01-01' + 25),
    ('Hãy tắt điện thoại và dành thời gian cho gia đình. Những khoảnh khắc bên nhau rất quý! 👨‍👩‍👧‍👦', DATE '2000-01-01' + 26),
    ('Hít sâu, thở chậm. Mỗi ngày là một cơ hội mới để lan tỏa năng lượng tích cực! 🌞', DATE '2000-01-01' + 27)
) AS pool(message_text, active_date)
WHERE NOT EXISTS (SELECT 1 FROM daily_kind_messages);

-- National emergency numbers.
INSERT INTO emergency_contacts (contact_type, name, phone, priority)
SELECT * FROM (VALUES
    ('NATIONAL_111', 'Tổng đài Quốc gia Bảo vệ Trẻ em', '111', 1),
    ('POLICE', 'Công an', '113', 2),
    ('AMBULANCE', 'Cấp cứu y tế', '115', 3)
) AS numbers(contact_type, name, phone, priority)
WHERE NOT EXISTS (SELECT 1 FROM emergency_contacts c
                  WHERE c.phone = numbers.phone AND c.school_id IS NULL);

-- What happened, in words a pupil would use. Old reports keep pointing at the retired BULLYING type.
UPDATE incident_types SET is_active = FALSE WHERE code = 'BULLYING';
UPDATE incident_types SET name = 'Buồn bã, lo lắng kéo dài' WHERE code = 'MENTAL_HEALTH';
UPDATE incident_types SET name = 'Tự làm đau bản thân' WHERE code = 'SELF_HARM';
UPDATE incident_types SET name = 'Bị xâm hại hoặc ép buộc' WHERE code = 'ABUSE';
INSERT INTO incident_types (code, name) VALUES
    ('VERBAL',        'Bị trêu chọc, xúc phạm'),
    ('PHYSICAL',      'Bị đánh, bị đe dọa'),
    ('EXCLUSION',     'Bị cô lập, tẩy chay'),
    ('RUMOR',         'Bị nói xấu, đồn thổi'),
    ('CYBERBULLYING', 'Bị bắt nạt trên mạng')
ON CONFLICT (code) DO NOTHING;
