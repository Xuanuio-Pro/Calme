/**
 * Chat Service - Kết nối với Module 3 Chat API.
 * Giữ logic cũ để fallback khi offline.
 */
import { chatAPI } from '../api';

// Fallback config cho offline mode
export const chatConfig = {
    initialMessages: [
        {
            id: 1,
            sender: 'bot',
            text: 'Chào bạn! Tớ là Calmi. Hôm nay bạn cảm thấy thế nào? Tớ ở đây để lắng nghe bạn nè! 😊',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
    ],
    emotions: [
        { emoji: "/assets/e2.png", label: "Vui vẻ" },
        { emoji: "/assets/e5.png", label: "Buồn" },
        { emoji: "/assets/e7.png", label: "Giận" },
        { emoji: "/assets/e4.png", label: "Lo lắng" },
        { emoji: "/assets/e6.png", label: "Mệt" },
    ],
    suggestions: [
        "Hôm nay tớ vui lắm! 🥳",
        "Tớ bị điểm kém... 😔",
        "Tớ cãi nhau với bạn 😠",
        "Tớ thấy cô đơn quá 🥺"
    ]
};

// Map recommended actions từ API sang navigation paths
const actionMap = {
    'OPEN_REPORT_MODULE': 'anonymous-letter',
    'OPEN_SOS_MODULE': 'emergency-contacts',
    'OPEN_EXERCISES': 'education',
    'OPEN_EMOTION_DIARY': 'profile',
};

/**
 * Tạo session chat mới
 */
export const createChatSession = async () => {
    try {
        console.log('🔵 Creating chat session...');
        const response = await chatAPI.createSession();
        console.log('✅ Session created:', response);
        // Axios interceptor unwraps response.data, so response = { status_code, success, data: {...}, message }
        const sessionData = response.data;
        return {
            sessionId: sessionData.session_id,
            startedAt: sessionData.started_at,
            status: sessionData.status,
        };
    } catch (error) {
        console.error('❌ Create session error:', error.message);
        console.error('   Full error:', error);
        // Fallback: generate local session ID
        return {
            sessionId: `local_${Date.now()}`,
            startedAt: new Date().toISOString(),
            status: 'ACTIVE',
            isOffline: true,
        };
    }
};


/**
 * Gửi tin nhắn và nhận phản hồi từ AI
 */
export const sendChatMessage = async (sessionId, content) => {
    // Nếu là session offline, dùng local logic
    if (sessionId.toString().startsWith('local_')) {
        return determineBotResponseLocal(content);
    }

    try {
        const response = await chatAPI.sendMessage(sessionId, content);
        // Axios interceptor unwraps, so response = { status_code, success, data: {...}, message }
        const data = response.data;

        return {
            userMessageId: data.user_message_id,
            aiMessageId: data.ai_message_id,
            aiMessage: data.ai_message,
            riskLevel: data.risk_level,
            riskType: data.risk_type,
            actions: (data.recommended_actions || []).map(action => ({
                label: getActionLabel(action),
                action: actionMap[action] || 'education',
                type: action.includes('SOS') || action.includes('REPORT') ? 'primary' : 'secondary',
            })),
        };
    } catch (error) {
        console.error('Send message error:', error);
        // Fallback to local logic
        return determineBotResponseLocal(content);
    }
};


/**
 * Gửi tin nhắn và nhận phản hồi STREAMING từ AI (OPTIMIZED V2)
 * @param {number} sessionId
 * @param {string} content
 * @param {function} onToken - Callback khi nhận được text token
 * @param {function} onDone - Callback khi streaming hoàn thành
 * @param {function} onError - Callback khi có lỗi
 * @param {function} onRiskUpdate - (Optional) Callback khi risk level được cập nhật realtime
 */
export const sendChatMessageStream = async (sessionId, content, onToken, onDone, onError, onRiskUpdate = null, _retried = false) => {
    // Nếu là session offline, dùng local logic
    if (sessionId.toString().startsWith('local_')) {
        const response = determineBotResponseLocal(content);
        // Simulate streaming cho local response
        const words = response.aiMessage.split(' ');
        for (const word of words) {
            await new Promise(resolve => setTimeout(resolve, 50));
            onToken(word + ' ');
        }
        onDone(response);
        return;
    }

    try {
        const token = localStorage.getItem('access_token');

        // Auto-detect API URL based on current host (same logic as client.js)
        const getApiBaseUrl = () => {
            if (typeof window !== 'undefined') {
                const protocol = window.location.protocol;
                const hostname = window.location.hostname;
                const isRealDomain = hostname.includes('.') && !/^\d+\.\d+\.\d+\.\d+$/.test(hostname);
                if (isRealDomain) {
                    return `${protocol}//${hostname}`;
                }
                return `${protocol}//${hostname}:8000`;
            }
            return 'http://localhost:8000';
        };

        // USE V2 ENDPOINT (optimized, rule-based risk, no AI hallucination on risk)
        const response = await fetch(
            `${getApiBaseUrl()}/api/v1/chat/sessions/${sessionId}/messages/stream-v2`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                body: JSON.stringify({ content }),
            }
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let aiMessage = '';
        let actions = null;
        let currentRiskLevel = null;  // Track current risk for updates

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n\n');
            buffer = lines.pop(); // Keep incomplete line

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const data = JSON.parse(line.slice(6));

                    if (data.type === 'typing') {
                        // Bot đang "nghĩ" - có thể show indicator
                        console.log('🤔 Bot is thinking...');
                    } else if (data.type === 'token') {
                        aiMessage += data.content;
                        onToken(data.content);
                    } else if (data.type === 'risk_update') {
                        // NEW: Handle realtime risk update from optimized backend
                        currentRiskLevel = data.content.risk_level;
                        if (onRiskUpdate) {
                            onRiskUpdate({
                                riskLevel: data.content.risk_level,
                                riskType: data.content.risk_type,
                                actions: (data.content.recommended_actions || []).map(action => ({
                                    label: getActionLabel(action),
                                    action: actionMap[action] || 'education',
                                    type: action.includes('SOS') || action.includes('REPORT') ? 'primary' : 'secondary',
                                })),
                            });
                        }
                        // Log for debugging
                        console.log('🔔 Risk updated during stream:', data.content.risk_level);
                    } else if (data.type === 'done') {
                        const finalData = data.content;
                        actions = (finalData.recommended_actions || []).map(action => ({
                            label: getActionLabel(action),
                            action: actionMap[action] || 'education',
                            type: action.includes('SOS') || action.includes('REPORT') ? 'primary' : 'secondary',
                        }));
                        onDone({
                            aiMessage,
                            actions,
                            riskLevel: finalData.risk_level,
                            riskType: finalData.risk_type,
                            aiMessageId: finalData.ai_message_id,
                        });
                    } else if (data.type === 'error') {
                        const errContent = data.content || '';
                        // Auto-recover: Session không tồn tại → tạo mới và retry 1 lần
                        if (!_retried && (errContent === 'Session not found' || errContent.includes('not found'))) {
                            console.warn('⚠️ Session not found, creating new session and retrying...');
                            try {
                                const newSession = await createChatSession();
                                if (!newSession.isOffline) {
                                    localStorage.setItem('calmi_session_id', newSession.sessionId);
                                    // Retry với session mới (flag _retried=true để tránh vòng lặp)
                                    await sendChatMessageStream(newSession.sessionId, content, onToken, onDone, onError, onRiskUpdate, true);
                                    return;
                                }
                            } catch (retryErr) {
                                console.error('Retry failed:', retryErr);
                            }
                        }
                        onError(errContent);
                    }
                }
            }
        }
    } catch (error) {
        console.error('Stream error:', error);
        onError(error.message);
    }
}

/**
 * Lấy lịch sử tin nhắn
 */
export const getChatHistory = async (sessionId, limit = 50) => {
    if (sessionId.toString().startsWith('local_')) {
        return getLocalHistory();
    }

    try {
        const response = await chatAPI.getMessages(sessionId, { limit });
        // Axios interceptor unwraps, so response = { status_code, success, data: {...}, message }
        const data = response.data;
        return (data.messages || []).map(msg => ({
            id: msg.id,
            sender: msg.sender_type === 'USER' ? 'user' : 'bot',
            text: msg.content,
            time: new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            riskLevel: msg.risk_level,
        }));
    } catch (error) {
        console.error('Get history error:', error);
        return getLocalHistory();
    }
};

/**
 * Kết thúc session
 */
export const endChatSession = async (sessionId) => {
    if (sessionId.toString().startsWith('local_')) {
        return { success: true };
    }

    try {
        await chatAPI.endSession(sessionId);
        return { success: true };
    } catch (error) {
        console.error('End session error:', error);
        return { success: false, error: error.message };
    }
};

// Helper: Get action label
const getActionLabel = (action) => {
    const labels = {
        'OPEN_REPORT_MODULE': 'Báo cáo ẩn danh',
        'OPEN_SOS_MODULE': 'Gọi trợ giúp khẩn cấp',
        'OPEN_EXERCISES': 'Bài tập thư giãn',
        'OPEN_EMOTION_DIARY': 'Nhật ký cảm xúc',
    };
    return labels[action] || action;
};

// Fallback: Local bot response (offline mode)
const botResponses = {
    default: {
        text: 'Tớ hiểu cảm giác của bạn. Hãy chia sẻ thêm với tớ nhé! 👂',
        actions: null
    },
    education: {
        keywords: ['bạo lực', 'học', 'bắt nạt', 'kiến thức'],
        text: 'Bạn đang muốn tìm hiểu về cách bảo vệ bản thân? Tớ có một số bài học rất hay cho bạn! 📚',
        actions: [{ label: "Đến Góc học tập", action: 'education', type: 'primary' }]
    },
    letter: {
        keywords: ['buồn', 'khóc', 'tâm sự', 'kín', 'bí mật', 'thư'],
        text: 'Nếu có chuyện buồn khó nói, bạn hãy thử viết ra trong lá thư ẩn danh nhé. 💌',
        actions: [{ label: "Viết thư ẩn danh", action: 'anonymous-letter', type: 'primary' }]
    },
    happy: {
        keywords: ['vui', 'hạnh phúc'],
        text: 'Tuyệt quá! Hãy lưu giữ khoảnh khắc vui vẻ này vào nhật ký cảm xúc nhé! 🥳',
        actions: [{ label: "Nhật ký cảm xúc", action: 'profile', type: 'primary' }]
    }
};

const determineBotResponseLocal = (text) => {
    const lowerText = text.toLowerCase();

    for (const key in botResponses) {
        if (key === 'default') continue;
        const config = botResponses[key];
        if (config.keywords.some(k => lowerText.includes(k))) {
            return {
                aiMessage: config.text,
                actions: config.actions,
                isOffline: true,
            };
        }
    }
    return {
        aiMessage: botResponses.default.text,
        actions: null,
        isOffline: true,
    };
};

const getLocalHistory = () => {
    const saved = localStorage.getItem('calmi_chat_history');
    return saved ? JSON.parse(saved) : chatConfig.initialMessages;
};

export default {
    chatConfig,
    createChatSession,
    sendChatMessage,
    sendChatMessageStream,
    getChatHistory,
    endChatSession,
};
