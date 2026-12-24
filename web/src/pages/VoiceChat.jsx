import React, { useEffect, useRef, useState } from 'react';
import { authenticatedFetch } from '../api/client';

const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';

const errorMessage = err => {
    if (err?.message === 'AI_UNAVAILABLE') return 'Trò chuyện bằng giọng nói đang tạm ngưng. Bạn thử nhắn tin hoặc quay lại sau nhé.';
    if (err?.name === 'NotAllowedError') return 'Bạn chưa cho phép Calmi dùng micro. Hãy bật quyền micro trong phần cài đặt của điện thoại.';
    if (err?.name === 'NotFoundError') return 'Không tìm thấy micro trên thiết bị này.';
    return err?.shown ? err.message : 'Không kết nối được. Bạn thử lại nhé.';
};
const shown = message => Object.assign(new Error(message), { shown: true });

/** Voice conversation. The server fixes the whole session; the browser only carries audio. */
const VoiceChat = ({ onBack }) => {
    const [status, setStatus] = useState('idle'); // idle | connecting | listening | speaking
    const [muted, setMuted] = useState(false);
    const [heard, setHeard] = useState('');
    const [reply, setReply] = useState('');
    const [error, setError] = useState('');
    const call = useRef(null); // { pc, stream, audio }
    const attempt = useRef(0);
    const supported = !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.RTCPeerConnection);

    const release = () => {
        attempt.current += 1;
        const current = call.current;
        call.current = null;
        if (!current) return;
        current.pc?.close();
        // Closing the connection does not switch the microphone off.
        current.stream?.getTracks().forEach(track => track.stop());
        if (current.audio) current.audio.srcObject = null;
    };
    useEffect(() => release, []);

    const stop = (message = '') => {
        release();
        setStatus('idle');
        setMuted(false);
        setHeard('');
        setReply('');
        setError(message);
    };

    const onEvent = event => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        switch (message.type) {
            case 'input_audio_buffer.speech_started':
                setReply('');
                setStatus('listening');
                break;
            case 'conversation.item.input_audio_transcription.completed':
                setHeard((message.transcript || '').trim());
                break;
            case 'response.output_audio_transcript.delta':
                setStatus('speaking');
                setReply(prev => prev + (message.delta || ''));
                break;
            case 'response.created':
                setReply('');
                break;
            case 'output_audio_buffer.started':
                setStatus('speaking');
                break;
            case 'output_audio_buffer.stopped':
            case 'output_audio_buffer.cleared':
                setStatus('listening');
                break;
            case 'error':
                console.error('Voice session error:', message.error);
                break;
            default:
        }
    };

    const start = async () => {
        release();
        const id = attempt.current;
        const stale = () => id !== attempt.current;
        setStatus('connecting');
        setError('');
        setHeard('');
        setReply('');
        const current = { pc: null, stream: null, audio: null };
        try {
            // Ask for the microphone first: a refusal should not use up a voice session.
            const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
            if (stale()) { stream.getTracks().forEach(track => track.stop()); return; }
            current.stream = stream;
            call.current = current;

            const response = await authenticatedFetch('/api/v1/voice-chat/rtc/session', { method: 'POST' });
            const session = await response.json().catch(() => ({}));
            if (!response.ok) {
                const detail = session.detail?.message || session.detail;
                throw response.status === 503 ? new Error('AI_UNAVAILABLE') : shown(typeof detail === 'string' ? detail : 'Không kết nối được. Bạn thử lại nhé.');
            }
            if (stale()) return;

            const pc = new RTCPeerConnection();
            current.pc = pc;
            pc.addTrack(stream.getAudioTracks()[0], stream);
            pc.ontrack = event => {
                current.audio = new Audio();
                current.audio.autoplay = true;
                current.audio.srcObject = event.streams[0];
            };
            pc.onconnectionstatechange = () => {
                if (!stale() && ['failed', 'closed'].includes(pc.connectionState)) stop('Cuộc gọi bị ngắt. Bạn kiểm tra mạng rồi thử lại nhé.');
            };
            const channel = pc.createDataChannel('oai-events');
            channel.onopen = () => { if (!stale()) setStatus('listening'); };
            channel.onmessage = event => { if (!stale()) onEvent(event); };
            channel.onclose = () => { if (!stale()) stop('Cuộc gọi đã kết thúc.'); };

            await pc.setLocalDescription(await pc.createOffer());
            // Audio goes straight to OpenAI with a one-minute key made for this call only.
            const answer = await fetch(CALLS_URL, {
                method: 'POST',
                body: pc.localDescription.sdp,
                headers: { Authorization: `Bearer ${session.ephemeral_token}`, 'Content-Type': 'application/sdp' },
            });
            if (!answer.ok) throw new Error(`Realtime call failed: ${answer.status}`);
            if (stale()) return;
            await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
        } catch (err) {
            if (stale()) return;
            console.error('Voice chat failed:', err);
            stop(errorMessage(err));
        }
    };

    const toggleMute = () => {
        call.current?.stream?.getAudioTracks().forEach(track => { track.enabled = muted; });
        setMuted(!muted);
    };

    const active = status !== 'idle';
    const title = !active ? 'Nhấn mic để bắt đầu' : status === 'connecting' ? 'Đang kết nối…'
        : status === 'speaking' ? 'Calmi đang nói' : muted ? 'Micro đang tắt' : 'Calmi đang nghe';
    const line = error || (status === 'speaking' && reply) || heard || (active ? 'Bạn cứ nói tự nhiên nhé' : 'Nói chuyện trực tiếp với Calmi');

    return (
        <div className="flex flex-col h-full bg-[#FFFBF0] text-[#363853] p-6 relative overflow-hidden">
            <div className="flex items-center justify-between mb-6">
                <button onClick={onBack} aria-label="Quay lại" className="w-11 h-11 rounded-full bg-white flex items-center justify-center shadow-sm">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 19L8 12L15 5" /></svg>
                </button>
                <h1 className="font-bold text-lg">Trò chuyện trực tiếp</h1>
                <div className="w-11" />
            </div>

            {!supported && <p role="alert" className="bg-[#FFF4DB] text-[#92400E] rounded-2xl p-4 text-sm">Máy chủ Calmi đang dùng kết nối không mã hóa (HTTP) nên không bật được micro. Bạn vẫn có thể nhắn tin với Calmi. Tính năng này cần địa chỉ https://.</p>}

            <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-8">
                <div className={`w-48 h-48 rounded-full overflow-hidden border-4 border-white shadow-lg transition-transform ${active ? 'scale-100' : 'scale-95 opacity-60 grayscale'} ${status === 'connecting' ? 'animate-pulse' : ''}`}>
                    <video src="/assets/anim/anim.mp4" autoPlay loop muted playsInline aria-hidden="true" className={`w-full h-full object-cover ${status === 'speaking' ? '' : 'hidden'}`} />
                    <img src="/assets/anim/static.png" alt="" className={`w-full h-full object-cover ${status === 'speaking' ? 'hidden' : ''}`} />
                </div>
                <div className="text-center space-y-2 px-2 max-h-[40%] overflow-y-auto" aria-live="polite">
                    <h2 className="text-2xl font-bold">{title}</h2>
                    <p className={`text-sm ${error ? 'text-red-600' : 'text-[#363853]/70'}`}>{line}</p>
                </div>
            </div>

            <div className="pb-6 flex justify-center items-center gap-5">
                {active && status !== 'connecting' && (
                    <button onClick={toggleMute} aria-pressed={muted} className={`min-w-[96px] h-12 px-4 rounded-full font-bold text-sm shadow ${muted ? 'bg-[#363853] text-white' : 'bg-white'}`}>{muted ? 'Bật mic' : 'Tắt mic'}</button>
                )}
                <button onClick={() => (active ? stop() : start())} disabled={!supported} aria-label={active ? 'Kết thúc cuộc trò chuyện' : 'Bắt đầu nói'}
                    className={`w-16 h-16 text-white rounded-full flex items-center justify-center shadow-xl disabled:opacity-40 ${active ? 'bg-[#E5484D]' : 'bg-[#3F8F00]'}`}>
                    {active ? <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2" /></svg> : (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" />
                        </svg>
                    )}
                </button>
            </div>
            <p className="text-xs text-center text-gray-600">Calmi là AI, không phải chuyên gia tâm lý. Khi gặp nguy hiểm, hãy gọi 111 hoặc 113.</p>
        </div>
    );
};

export default VoiceChat;
