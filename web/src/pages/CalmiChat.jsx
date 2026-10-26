import React, { useState, useRef, useEffect, useContext } from 'react';
import { NavigationContext } from '../contexts/NavigationContext';
import { chatConfig, createChatSession, sendChatMessageStream } from '../services/chatService';

// BUG-004 fix: counter toàn cục để đảm bảo ID duy nhất
let _msgIdCounter = Date.now();
const nextMsgId = () => ++_msgIdCounter;

const CalmiChat = ({ onBack }) => {
    const setView = useContext(NavigationContext);
    const [sessionId, setSessionId] = useState(null);
    const [messages, setMessages] = useState(() => {
        const saved = localStorage.getItem('calmi_chat_history');
        if (saved) {
            return JSON.parse(saved);
        }
        return chatConfig.initialMessages;
    });
    const [inputText, setInputText] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [streamingMessageId, setStreamingMessageId] = useState(null); // Track message đang stream
    const bottomRef = useRef(null);

    // Create or restore session on mount
    useEffect(() => {
        const initSession = async () => {
            const savedSession = localStorage.getItem('calmi_session_id');
            // Don't reuse local_ sessions - they are offline fallbacks
            if (savedSession && !savedSession.startsWith('local_')) {
                setSessionId(savedSession);
            } else {
                try {
                    const session = await createChatSession();
                    console.log('New session created:', session);
                    setSessionId(session.sessionId);
                    localStorage.setItem('calmi_session_id', session.sessionId);
                    // BUG-009 fix: tạo session mới → reset lịch sử chat (tránh leak giữa users)
                    localStorage.removeItem('calmi_chat_history');
                    setMessages(chatConfig.initialMessages);
                } catch (error) {
                    console.error('Failed to create session:', error);
                    setSessionId('local_' + Date.now());
                }
            }
        };
        initSession();
    }, []);

    useEffect(() => {
        localStorage.setItem('calmi_chat_history', JSON.stringify(messages));
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, []);

    // Đảm bảo session hợp lệ trước khi gửi tin nhắn
    const ensureSession = async () => {
        // Session hiện tại hợp lệ
        if (sessionId && !sessionId.toString().startsWith('local_')) {
            return sessionId;
        }
        // Tạo mới
        try {
            const session = await createChatSession();
            if (!session.isOffline) {
                setSessionId(session.sessionId);
                localStorage.setItem('calmi_session_id', session.sessionId);
                return session.sessionId;
            }
        } catch (e) {
            console.error('Cannot create session:', e);
        }
        // Fallback offline
        const localId = 'local_' + Date.now();
        setSessionId(localId);
        return localId;
    };

    const handleSend = async (text = inputText) => {

        if (!text.trim()) return;

        // BUG-004 fix: dùng counter thay Date.now() để tránh ID trùng
        const newMessage = {
            id: nextMsgId(),
            sender: 'user',
            text: text,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        setMessages(prev => [...prev, newMessage]);
        setInputText('');

        // Create AI message placeholder
        const aiMessageId = nextMsgId();
        const aiMessage = {
            id: aiMessageId,
            sender: 'bot',
            text: '',
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actions: null,
            riskLevel: null,
        };

        setMessages(prev => [...prev, aiMessage]);
        setStreamingMessageId(aiMessageId);
        setIsTyping(true); // BUG-007 fix: set isTyping=true khi bắt đầu

        try {
            // Đảm bảo session hợp lệ (tạo mới nếu cần)
            const activeSession = await ensureSession();
            await sendChatMessageStream(
                activeSession,
                text,
                // onToken
                (token) => {
                    setMessages(prev => prev.map(msg =>
                        msg.id === aiMessageId
                            ? { ...msg, text: msg.text + token }
                            : msg
                    ));
                    setTimeout(() => {
                        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }, 10);
                },
                // onDone
                (response) => {
                    setStreamingMessageId(null);
                    setIsTyping(false); // BUG-007 fix
                    // Nếu service đã tạo session mới, update state
                    const latestSession = localStorage.getItem('calmi_session_id');
                    if (latestSession && latestSession !== sessionId) {
                        setSessionId(latestSession);
                    }
                    setMessages(prev => prev.map(msg =>
                        msg.id === aiMessageId
                            ? {
                                ...msg,
                                text: response.aiMessage || msg.text,
                                actions: response.actions,
                                riskLevel: response.riskLevel,
                            }
                            : msg
                    ));
                },
                // onError
                (error) => {
                    console.error('Stream error:', error);
                    setStreamingMessageId(null);
                    setIsTyping(false); // BUG-007 fix
                    setMessages(prev => prev.map(msg =>
                        msg.id === aiMessageId
                            ? { ...msg, text: 'Xin lỗi, mình gặp trục trặc. Bạn thử lại nhé! 😅' }
                            : msg
                    ));
                    // Nếu session không hợp lệ, xóa localStorage để lần sau tạo mới
                    if (typeof error === 'string' && error.includes('not found')) {
                        localStorage.removeItem('calmi_session_id');
                    }
                }
            );
        } catch (error) {
            console.error('Send message error:', error);
            setStreamingMessageId(null);
            setIsTyping(false); // BUG-007 fix
            setMessages(prev => prev.map(msg =>
                msg.id === aiMessageId
                    ? { ...msg, text: 'Xin lỗi, mình gặp trục trặc. Bạn thử lại nhé! 😅' }
                    : msg
            ));
        }
    };

    const handleAction = (action) => {
        if (action === '__back__') {
            onBack();
        } else {
            setView(action);
        }
    };

    return (
        <div className="flex flex-col h-full bg-gradient-to-b from-[#EBE9FF] to-[#D6F1FF] relative animate-slide-in">
            {/* Header */}
            <div className="px-6 py-4 bg-transparent sticky top-0 z-20 flex items-center justify-between">
                <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full bg-white/50 hover:bg-white transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 19L8 12L15 5" /></svg>
                </button>
                <div className="flex flex-col items-center">
                    <h1 className="text-[#363853] font-bold text-lg">Calmi AI</h1>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
                        <span className="text-xs text-[#363853]/60 font-bold">Luôn lắng nghe</span>
                    </div>
                </div>
                <div className="w-10 h-10"></div>
            </div>

            {/* Chat Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-32">
                <div className="flex justify-center py-6 animate-bob">
                    <div className="w-28 h-28 bg-white/80 backdrop-blur rounded-full flex items-center justify-center border-4 border-white shadow-soft relative">
                        <img src="/assets/e3.png" className="w-[80%]" alt="Calmi" />
                        {/* <div className="absolute -bottom-2 bg-gradient-to-r from-[#96A0DF] to-[#FFB6C1] text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-md">
                            Trợ lý cảm xúc
                        </div> */}
                    </div>
                </div>

                {messages.map((msg) => (
                    <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'} animate-slide-up`}>
                        <div className={`max-w-[85%] rounded-[24px] p-5 shadow-sm ${msg.sender === 'user'
                            ? 'bg-[#96A0DF] text-white rounded-br-none'
                            : 'bg-white text-[#363853] rounded-bl-none border-2 border-[#EBE9FF]'
                            } `}>
                            <p className="text-[16px] leading-relaxed font-medium">
                                {msg.text}
                                {streamingMessageId === msg.id && (
                                    <span className="inline-block w-2 h-2 ml-1 bg-[#363853] rounded-full animate-pulse"></span>
                                )}
                            </p>
                            <p className={`text-[10px] mt-2 text-right ${msg.sender === 'user' ? 'text-white/70' : 'text-gray-400'} `}>{msg.time}</p>
                        </div>

                        {/* Action Buttons */}
                        {msg.actions && (
                            <div className="mt-2 flex flex-wrap gap-2 ml-4">
                                {msg.actions.map((act, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => handleAction(act.action)}
                                        className={`px-4 py-2 rounded-xl text-xs font-bold transition-all active:scale-95 shadow-sm border
                                            ${act.type === 'primary'
                                                ? 'bg-[#FF7D99] text-white border-transparent hover:bg-[#ff6b8d]'
                                                : 'bg-white text-[#363853] border-[#EBE9FF] hover:border-[#96A0DF]'
                                            } `}
                                    >
                                        {act.label} ➜
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
                <div ref={bottomRef}></div>
            </div>

            {/* Suggestions */}
            {!isTyping && messages[messages.length - 1]?.sender === 'bot' && !messages[messages.length - 1]?.actions && (
                <div className="px-4 py-2 flex gap-2 overflow-x-auto scrollbar-hide mb-2">
                    {chatConfig.suggestions.map((s, i) => (
                        <button key={i} onClick={() => handleSend(s)} className="whitespace-nowrap bg-white/60 hover:bg-white text-[#363853] text-xs font-bold px-4 py-2 rounded-full border border-white/50 transition-colors shadow-sm">
                            {s}
                        </button>
                    ))}
                </div>
            )}

            {/* Input Area */}
            <div className="bg-white rounded-t-[32px] shadow-[0_-10px_40px_rgba(0,0,0,0.05)] p-4 relative z-20">
                <div className="flex gap-4 overflow-x-auto scrollbar-hide mb-4 pb-2 border-b border-gray-100">
                    {chatConfig.emotions.map((e, i) => (
                        // BUG-017 fix: emotion buttons gửi cảm xúc như quick message
                        <button
                            key={i}
                            onClick={() => handleSend(e.label)}
                            className="flex flex-col items-center gap-1 min-w-[50px] opacity-70 hover:opacity-100 hover:scale-110 transition-all"
                        >
                            <img src={e.emoji} alt="" className="w-[40px]" />
                            <span className="text-[10px] font-bold text-[#363853]">{e.label}</span>
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-3 bg-[#F8F9FD] rounded-full px-2 py-2 border-2 border-[#EBE9FF] focus-within:border-[#96A0DF] transition-colors">
                    <button
                        onClick={() => setView('voice-chat')}
                        className="w-10 h-10 flex items-center justify-center rounded-full bg-white shadow-sm text-[#96A0DF] hover:bg-gray-50 shrink-0"
                    >
                        <span className="text-lg">
                            <img src="/assets/mic-svgrepo-com.svg" alt="" className="w-8" />
                        </span>
                    </button>
                    <input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                        placeholder="Nhắn tin cho Calmi..."
                        className="flex-1 bg-transparent border-none outline-none text-[#363853] placeholder:text-gray-400 text-sm font-medium h-full"
                    />
                    <button onClick={() => handleSend()} className="w-11 h-11 flex items-center justify-center rounded-full text-white active:scale-95 transition-all shrink-0">
                        <img src="/assets/send-svgrepo-com.svg" alt="" className="w-8" />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default CalmiChat;
