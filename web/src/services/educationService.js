/** Learning content, scores and reading progress of the signed-in student. */
import { educationAPI } from '../api/education.js';
import { booklets } from '../data/booklets.js';

const TOPICS = {
    bullying: ['bg-[#D6F1FF]', 'border-[#8FBFFF]'],
    safety: ['bg-[#FFE2E9]', 'border-[#FF7D99]'],
    emotional_regulation: ['bg-[#EBE9FF]', 'border-[#9BA0E8]'],
    online_safety: ['bg-[#FFF3D6]', 'border-[#F0B94A]'],
};

export const featured = [
    { slug: 'booklet-3', title: 'Bí kíp kết bạn', action: 'Đọc ngay', tag: 'SÁCH NHỎ', image: '/assets/teamwork_5807852.png' },
    { slug: 'practice-breathing', title: 'Bình tĩnh khi nóng giận', action: 'Tập hít thở', tag: 'THƯ GIÃN', image: '/assets/flu_3411516.png' },
    { slug: 'quiz-online-safety', title: 'An toàn trên mạng', action: 'Làm bài kiểm tra', tag: 'BÀI KIỂM TRA', image: '/assets/verify_1564260.png' },
];

/** Join server content, the booklets' text and the student's results into what the page shows. */
export function buildLibrary(contents, history) {
    const best = {};
    for (const attempt of history.exercises || []) {
        best[attempt.content_id] = Math.max(best[attempt.content_id] ?? 0, attempt.score ?? 0);
    }
    const progress = Object.fromEntries((history.booklets || []).map(b => [b.content_id, b.progress_percent]));
    const bySlug = Object.fromEntries(contents.filter(c => c.slug).map(c => [c.slug, c]));
    return {
        practice: { breathing: bySlug['practice-breathing']?.id, poem: bySlug['practice-poem']?.id },
        quizzes: contents.filter(c => c.content_type === 'EXERCISE' && !c.slug?.startsWith('practice-')).map(c => {
            const [color, border] = TOPICS[c.topic] || ['bg-white', 'border-gray-200'];
            return { id: c.id, slug: c.slug, title: c.title, desc: c.description, color, border, best: best[c.id] };
        }),
        books: booklets.filter(b => bySlug[b.slug]).map(b => ({
            ...b, id: bySlug[b.slug].id, progress: progress[bySlug[b.slug].id] || 0,
        })),
    };
}

export async function getLibrary() {
    const [contents, history] = await Promise.all([educationAPI.getContents({ limit: 100 }), educationAPI.getHistory()]);
    return buildLibrary(contents.data?.contents || [], history.data || {});
}

export async function getQuiz(id) {
    const { data } = await educationAPI.getContentDetail(id);
    return (data.questions || []).map(q => ({ id: q.id, text: q.question_text, options: q.options || [] }));
}

export const checkAnswer = async (contentId, questionId, answer) => (await educationAPI.checkAnswer(contentId, questionId, answer)).data;

export async function submitExercise(contentId, answers, startedAt) {
    const seconds = Math.min(7200, Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
    const response = await educationAPI.submitExercise(contentId, { answers, duration_seconds: seconds });
    return { ...response.data, message: response.message };
}

export const saveBookProgress = async (id, percent) => (await educationAPI.updateBookletProgress(id, percent)).data.progress_percent;

/** Null when there is no message to show. */
export const getDailyMessage = async () => {
    try {
        const { data } = await educationAPI.getDailyMessage();
        return { message: data.message_text, hasResponded: data.has_responded, myResponse: data.my_response };
    } catch (error) {
        console.error('Get daily message error:', error);
        return null;
    }
};

export const respondToDailyMessage = async text => {
    try {
        await educationAPI.respondToDailyMessage(text);
        return { success: true };
    } catch (error) { return { success: false, error: error.message }; }
};

export async function getLearningHistory() {
    const { data } = await educationAPI.getHistory();
    return {
        exercises: data.exercises || [], booklets: data.booklets || [], minigames: data.minigames || [],
        quizLevels: data.quiz_levels || [], totalPoints: data.total_points || 0,
    };
}
