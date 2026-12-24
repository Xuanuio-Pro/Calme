/**
 * Chat with Calmi AI. Conversations live on the server.
 * No simulated bot on failure: the student must know when Calmi does not answer.
 */
import { chatAPI } from '../api/chat.js';
import { API_BASE_URL } from '../api/baseUrl.js';
import { authenticatedFetch } from '../api/client.js';

export const greeting = {
    id: 'greeting', sender: 'bot',
    text: 'Chào bạn! Tớ là Calmi. Hôm nay bạn cảm thấy thế nào? Tớ ở đây để lắng nghe bạn nè! 😊',
};

export const chatConfig = {
    emotions: [
        { image: '/assets/e2.png', label: 'Vui vẻ', text: 'Hôm nay tớ thấy vui vẻ' },
        { image: '/assets/e5.png', label: 'Buồn', text: 'Tớ đang thấy buồn' },
        { image: '/assets/e7.png', label: 'Giận', text: 'Tớ đang thấy giận' },
        { image: '/assets/e4.png', label: 'Lo lắng', text: 'Tớ đang thấy lo lắng' },
        { image: '/assets/e6.png', label: 'Mệt', text: 'Tớ đang thấy mệt' },
    ],
    suggestions: ['Hôm nay tớ vui lắm! 🥳', 'Tớ bị điểm kém... 😔', 'Tớ cãi nhau với bạn 😠', 'Tớ thấy cô đơn quá 🥺'],
};

const ACTIONS = {
    OPEN_REPORT_MODULE: { label: 'Gửi thư cho người lớn', action: 'anonymous-letter', primary: true },
    OPEN_SOS_MODULE: { label: 'Gọi trợ giúp khẩn cấp', action: 'emergency-contacts', primary: true },
    OPEN_EXERCISES: { label: 'Bài tập thư giãn', action: 'education' },
    OPEN_EMOTION_DIARY: { label: 'Nhật ký cảm xúc', action: 'mood-detail' },
};
export const toActions = codes => (codes || []).map(code => ACTIONS[code]).filter(Boolean);

export const AI_UNAVAILABLE = 'AI_UNAVAILABLE';
const HELP_HINT = 'Nếu bạn cần giúp ngay, hãy gọi 111 hoặc mở mục Liên hệ khẩn cấp.';

/** What the student reads when no answer came. `error.userText` is a sentence from the server. */
export const chatErrorReply = error => ({
    text: error?.userText ? `${error.userText} ${HELP_HINT}`
        : error?.code === AI_UNAVAILABLE ? `Calmi AI đang tạm ngưng nên chưa trả lời được bạn. ${HELP_HINT}`
            : `Calmi chưa trả lời được bạn lúc này. Bạn kiểm tra mạng rồi thử lại nhé. ${HELP_HINT}`,
    actions: [ACTIONS.OPEN_SOS_MODULE],
});

const chatError = (code, userText) => Object.assign(new Error(code), { code, userText });

/** Read a server-sent event stream, whatever way the network cut it. */
export async function* readEvents(stream) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
        const { done, value } = await reader.read();
        buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = done ? '' : events.pop();
        for (const event of events) if (event.startsWith('data: ')) yield JSON.parse(event.slice(6));
        if (done) return;
    }
}

async function streamAnswer(sessionId, content, onToken) {
    const response = await authenticatedFetch(`${API_BASE_URL}/api/v1/chat/sessions/${sessionId}/messages/stream-v2`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content }),
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw chatError(response.status === 503 ? AI_UNAVAILABLE : `HTTP_${response.status}`,
            response.status === 429 && typeof body.detail === 'string' ? body.detail : undefined);
    }
    let text = '';
    for await (const event of readEvents(response.body)) {
        if (event.type === 'token') { text += event.content; onToken(text); }
        else if (event.type === 'error') throw chatError(event.content);
        else if (event.type === 'done') return { text, actions: toActions(event.content.recommended_actions) };
    }
    throw chatError('INTERRUPTED');
}

const createSession = async () => (await chatAPI.createSession()).data.session_id;

/**
 * Send one message; opens a conversation when there is none, or when the old one is gone.
 * Returns { sessionId, text, actions }.
 */
export async function sendMessage(sessionId, content, onToken, onSession) {
    const open = async () => { const id = await createSession(); onSession(id); return id; };
    const id = sessionId ?? await open();
    try {
        return await streamAnswer(id, content, onToken);
    } catch (error) {
        if (!sessionId || !['Session not found', 'Session ended', 'Forbidden'].includes(error.code)) throw error;
        return streamAnswer(await open(), content, onToken);
    }
}

export const getSessions = async () => (await chatAPI.getSessions({ limit: 50 })).data.sessions;

const PAGE = 200;
/** The newest messages of a conversation, oldest first. */
export async function getMessages(sessionId) {
    let { data } = await chatAPI.getMessages(sessionId, { limit: PAGE });
    if (data.total > PAGE) ({ data } = await chatAPI.getMessages(sessionId, { limit: PAGE, offset: data.total - PAGE }));
    return data.messages.map(m => ({
        id: m.id, sender: m.sender_type === 'USER' ? 'user' : 'bot', text: m.content, at: m.created_at,
    }));
}
