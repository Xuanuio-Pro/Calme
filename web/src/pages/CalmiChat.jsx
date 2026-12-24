import React, { useContext, useEffect, useRef, useState } from 'react';
import { NavigationContext } from '../contexts/NavigationContext';
import { chatConfig, chatErrorReply, getMessages, getSessions, greeting, sendMessage } from '../services/chatService';
import { Button, ListState, Sheet } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import { formatDateTime } from '../utils/format';

let lastId = 0;
const localId = () => `local-${++lastId}`;
const clock = value => (value ? new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '');

const CalmiChat = ({ onBack }) => {
    const navigate = useContext(NavigationContext);
    const [sessionId, setSessionId] = useState(null);
    const [messages, setMessages] = useState([greeting]);
    const [input, setInput] = useState('');
    const [answering, setAnswering] = useState(null); // id of the message being written
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [showHistory, setShowHistory] = useState(false);
    const bottom = useRef(null);
    const history = useLoad(() => (showHistory ? getSessions() : Promise.resolve([])), [showHistory]);

    const openSession = async id => {
        setShowHistory(false);
        setLoading(true);
        setLoadError('');
        try {
            const saved = await getMessages(id);
            setSessionId(id);
            setMessages([greeting, ...saved]);
        } catch (error) { setLoadError(error.message); }
        finally { setLoading(false); }
    };
    const openLatest = async () => {
        setLoading(true);
        setLoadError('');
        try {
            const latest = (await getSessions())[0];
            if (latest) await openSession(latest.id);
        } catch (error) { setLoadError(error.message); }
        finally { setLoading(false); }
    };
    useEffect(() => { openLatest(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [messages, loading]);

    const startNew = () => { setShowHistory(false); setLoadError(''); setSessionId(null); setMessages([greeting]); };

    const send = async (raw = input) => {
        const text = raw.trim();
        if (!text || answering || loading) return;
        const answerId = localId();
        const update = changes => setMessages(prev => prev.map(m => (m.id === answerId ? { ...m, ...changes } : m)));
        const at = new Date().toISOString();
        setMessages(prev => [...prev, { id: localId(), sender: 'user', text, at }, { id: answerId, sender: 'bot', text: '', at }]);
        setInput('');
        setAnswering(answerId);
        try {
            const answer = await sendMessage(sessionId, text, partial => update({ text: partial }), setSessionId);
            update({ text: answer.text, actions: answer.actions });
        } catch (error) {
            console.error('Chat error:', error);
            update(chatErrorReply(error));
        } finally { setAnswering(null); }
    };

    const last = messages[messages.length - 1];
    const blocked = !!answering || loading;
    return (
        <div className="flex flex-col h-full bg-gradient-to-b from-[#EBE9FF] to-[#D6F1FF] relative animate-slide-in">
            <div className="px-6 py-4 flex items-center justify-between shrink-0">
                <button onClick={onBack} aria-label="Quay lại" className="w-10 h-10 flex items-center justify-center rounded-full bg-white/50">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 19L8 12L15 5" /></svg>
                </button>
                <div className="text-center">
                    <h1 className="text-[#363853] font-bold text-lg">Calmi AI</h1>
                    <p className="text-xs text-[#363853]/70">Trợ lý máy, không thay thế người lớn</p>
                </div>
                <button onClick={() => setShowHistory(true)} disabled={!!answering} aria-label="Các cuộc trò chuyện" className="w-10 h-10 flex items-center justify-center rounded-full bg-white/50 disabled:opacity-50">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></svg>
                </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5" aria-live="polite">
                <div className="flex justify-center py-3">
                    <div className="w-24 h-24 bg-white/80 rounded-full flex items-center justify-center border-4 border-white shadow-soft">
                        <img src="/assets/e3.png" className="w-[80%]" alt="" />
                    </div>
                </div>
                <ListState loading={loading} error={loadError} onRetry={openLatest} />
                {!loading && messages.map(msg => (
                    <div key={msg.id} className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}>
                        <div className={`max-w-[85%] rounded-[24px] px-5 py-4 shadow-sm ${msg.sender === 'user' ? 'bg-[#6C7AC9] text-white rounded-br-none' : 'bg-white text-[#363853] rounded-bl-none border-2 border-[#EBE9FF]'}`}>
                            <p className="text-[16px] leading-relaxed font-medium whitespace-pre-wrap break-words">
                                {msg.text || <span className="text-gray-500">Calmi đang trả lời…</span>}
                            </p>
                            {msg.at && <p className={`text-[11px] mt-1 text-right ${msg.sender === 'user' ? 'text-white/80' : 'text-gray-500'}`}>{clock(msg.at)}</p>}
                        </div>
                        {msg.actions?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                                {msg.actions.map(act => (
                                    <button key={act.action} onClick={() => navigate(act.action)}
                                        className={`min-h-[44px] px-4 rounded-xl text-sm font-bold shadow-sm border ${act.primary ? 'bg-[#C8375A] text-white border-transparent' : 'bg-white text-[#363853] border-[#EBE9FF]'}`}>
                                        {act.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
                <div ref={bottom} />
            </div>

            {!blocked && last?.id === 'greeting' && (
                <div className="px-4 py-2 flex gap-2 overflow-x-auto scrollbar-hide shrink-0">
                    {chatConfig.suggestions.map(s => (
                        <button key={s} onClick={() => send(s)} className="whitespace-nowrap bg-white/70 text-[#363853] text-xs font-bold px-4 py-3 rounded-full shadow-sm">{s}</button>
                    ))}
                </div>
            )}

            <div className="bg-white rounded-t-[32px] shadow-[0_-10px_40px_rgba(0,0,0,0.05)] p-4 shrink-0">
                <div className="flex justify-between gap-2 mb-3 pb-2 border-b border-gray-100">
                    {chatConfig.emotions.map(e => (
                        <button key={e.label} onClick={() => send(e.text)} disabled={blocked} className="flex flex-col items-center gap-1 min-w-[50px] disabled:opacity-50">
                            <img src={e.image} alt="" className="w-9" />
                            <span className="text-[11px] font-bold text-[#363853]">{e.label}</span>
                        </button>
                    ))}
                </div>
                <form onSubmit={event => { event.preventDefault(); send(); }} className="flex items-center gap-2 bg-[#F8F9FD] rounded-full p-2 border-2 border-[#EBE9FF] focus-within:border-[#96A0DF]">
                    <button type="button" onClick={() => navigate('voice-chat')} aria-label="Nói chuyện bằng giọng nói" className="w-11 h-11 flex items-center justify-center rounded-full bg-white shadow-sm shrink-0">
                        <img src="/assets/mic-svgrepo-com.svg" alt="" className="w-7" />
                    </button>
                    <input value={input} onChange={event => setInput(event.target.value)} maxLength={2000} aria-label="Tin nhắn" placeholder="Nhắn tin cho Calmi..." className="flex-1 min-w-0 bg-transparent outline-none text-[#363853] placeholder:text-gray-500 text-base" />
                    <button type="submit" disabled={blocked || !input.trim()} aria-label="Gửi" className="w-11 h-11 flex items-center justify-center rounded-full shrink-0 disabled:opacity-40">
                        <img src="/assets/send-svgrepo-com.svg" alt="" className="w-8" />
                    </button>
                </form>
            </div>

            <Sheet open={showHistory} title="Các cuộc trò chuyện" onClose={() => setShowHistory(false)}
                footer={<Button className="w-full" onClick={startNew}>Cuộc trò chuyện mới</Button>}>
                <div className="space-y-2">
                    <ListState loading={history.loading} error={history.error} empty={!history.data?.length} emptyText="Bạn chưa có cuộc trò chuyện nào." onRetry={history.reload} />
                    {!history.loading && (history.data || []).map(s => (
                        <button key={s.id} onClick={() => openSession(s.id)} className={`w-full text-left p-4 rounded-xl text-sm font-bold ${s.id === sessionId ? 'bg-[#EBE9FF]' : 'bg-[#F8F9FD]'}`}>
                            {formatDateTime(s.started_at)}{s.id === sessionId && <span className="font-normal"> · đang mở</span>}
                        </button>
                    ))}
                </div>
            </Sheet>
        </div>
    );
};

export default CalmiChat;
