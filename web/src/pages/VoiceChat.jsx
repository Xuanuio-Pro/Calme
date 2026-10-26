import React, { useState, useEffect, useRef } from 'react';
import { API_BASE_URL } from '../api/baseUrl';

const voiceErrorMessage = (err) => {
    if (err?.message === 'AI_UNAVAILABLE') return 'Trò chuyện bằng giọng nói đang tạm ngưng. Bạn thử nhắn tin hoặc quay lại sau nhé.';
    if (err?.name === 'NotAllowedError') return 'Bạn chưa cho phép Calmi dùng micro.';
    return err?.message || 'Không kết nối được. Bạn thử lại nhé.';
};
import { authenticatedFetch } from '../api/client';

const VoiceChat = ({ onBack }) => {
    const [status, setStatus] = useState('idle'); // idle, connecting, listening, speaking
    const [isMuted, setIsMuted] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [error, setError] = useState(null);
    const [isPlayAnimation, setIsPlayAnimation] = useState(false);

    const pcRef = useRef(null);
    const dcRef = useRef(null);
    const streamRef = useRef(null);
    const audioRef = useRef(null);
    const [isSecureContext, setIsSecureContext] = useState(true);
    const [useRealtimeAPI, setUseRealtimeAPI] = useState(true);
    const videoRef = useRef(null);
    const speakingTimeoutRef = useRef(null);

    // Check if running in secure context (HTTPS or localhost)
    useEffect(() => {
        // Check multiple conditions for secure context
        // window.isNativeApp is set by Flutter WebView injection
        const isHttps = window.location.protocol === 'https:';
        const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
        const isNativeApp = window.isNativeApp === true;

        // Consider secure if any of these conditions are met
        const isSecure = window.isSecureContext || isHttps || isLocalhost || isNativeApp;

        // Check mediaDevices separately - it may need permission request
        const hasMediaDevices = navigator.mediaDevices !== undefined;

        setIsSecureContext(isSecure);
        setUseRealtimeAPI(isSecure && hasMediaDevices);

        if (!isSecure) {
            console.warn('[VoiceChat] Not in secure context. WebRTC requires HTTPS or localhost.');
            console.warn('[VoiceChat] Falling back to Web Speech API (slower)');
            setError('⚠️ Cần HTTPS để dùng voice chat nhanh. Hiện đang dùng chế độ chậm.');
        } else if (!hasMediaDevices) {
            console.warn('[VoiceChat] MediaDevices not available. May need microphone permission.');
        }
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            disconnect();
        };
    }, []);

    const connect = async () => {
        try {
            setStatus('connecting');
            setError(null);
            console.log('[VoiceChat] Starting connection via ephemeral token...');

            // Get auth token for backend
            const authToken = localStorage.getItem('access_token');
            if (!authToken) {
                throw new Error('Vui lòng đăng nhập lại');
            }

            const apiBaseUrl = API_BASE_URL;

            // Step 1: Get ephemeral token from our backend
            console.log('[VoiceChat] Requesting ephemeral token from backend...');
            const tokenResponse = await authenticatedFetch(`${apiBaseUrl}/api/v1/voice-chat/rtc/session`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${authToken}`,
                    'Content-Type': 'application/json',
                }
            });

            if (!tokenResponse.ok) {
                const errorData = await tokenResponse.json().catch(() => ({}));
                throw new Error(errorData.detail || `Backend error (${tokenResponse.status})`);
            }

            const { ephemeral_token, model } = await tokenResponse.json();
            console.log('[VoiceChat] ✓ Got ephemeral token, model:', model);

            // Step 2: Create WebRTC peer connection
            const pc = new RTCPeerConnection();
            pcRef.current = pc;

            // Get microphone access
            console.log('[VoiceChat] Requesting microphone...');
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            pc.addTrack(stream.getTracks()[0]);
            console.log('[VoiceChat] ✓ Microphone access granted');

            // Setup data channel for events
            const dc = pc.createDataChannel('oai-events');
            dcRef.current = dc;

            dc.onopen = () => {
                console.log('[VoiceChat] ✓ Data channel opened');
                setStatus('listening');
                console.log('==Set status to listening==');

                // Send session configuration
                const sessionConfig = {
                    type: 'session.update',
                    session: {
                        modalities: ['text', 'audio'],
                        instructions: 'Bạn là Calmi, trợ lý tâm lý thân thiện và đồng cảm cho học sinh Việt Nam. Hãy trả lời ngắn gọn (2-3 câu), dùng ngôn ngữ nhẹ nhàng, phù hợp lứa tuổi học sinh. Luôn lắng nghe và đồng cảm, không phán xét. Nếu phát hiện dấu hiệu lo lắng nghiêm trọng, khuyến khích tìm sự giúp đỡ từ người lớn.',
                        voice: 'shimmer',
                        input_audio_format: 'pcm16',
                        output_audio_format: 'pcm16',
                        input_audio_transcription: {
                            model: 'whisper-1'
                        },
                        turn_detection: {
                            type: 'server_vad',
                            threshold: 0.5,
                            prefix_padding_ms: 300,
                            silence_duration_ms: 500
                        }
                    }
                };
                dc.send(JSON.stringify(sessionConfig));
                console.log('[VoiceChat] Session config sent');
            };

            dc.onmessage = (e) => {
                try {
                    const msg = JSON.parse(e.data);
                    console.log('[VoiceChat] ←', msg.type);

                    if (msg.type === 'output_audio_buffer.started') {
                        setIsPlayAnimation(true);
                    }

                    if (msg.type === 'output_audio_buffer.stopped') {
                        setIsPlayAnimation(false);
                    }

                    if (msg.type === 'error') {
                        console.error('[VoiceChat] Error:', msg.error);
                        setError(msg.error.message);
                    } else if (msg.type === 'conversation.item.input_audio_transcription.completed') {
                        setTranscript(msg.transcript);
                    } else if (msg.type === 'input_audio_buffer.speech_started') {
                        // User started speaking. Do not switch array to 'listening' if AI is also 'speaking'
                        setStatus((prev) => prev === 'speaking' ? 'speaking' : 'listening');
                    } else if (msg.type === 'response.audio.delta' || msg.type === 'response.audio_transcript.delta') {
                        // Start animation IMMEDIATELY on any audio data
                        setStatus('speaking');

                        // Force play the video
                        if (videoRef.current && videoRef.current.paused) {
                            videoRef.current.play().catch(e => console.error("Video play error:", e));
                        }

                        // Keep a tail timeout to smooth out network stutters during the stream
                        if (speakingTimeoutRef.current) {
                            clearTimeout(speakingTimeoutRef.current);
                        }
                        speakingTimeoutRef.current = setTimeout(() => {
                            setStatus('listening');
                        }, 1000); // 1-second grace period after last audio chunk

                    } else if (msg.type === 'response.done') {
                        // Transcript is done, but let the sliding timeout handle the animation stop!
                        setTranscript('');
                    }
                } catch (err) {
                    console.error('[VoiceChat] Failed to parse message:', err);
                }
            };

            dc.onerror = (err) => {
                console.error('[VoiceChat] Data channel error:', err);
                setError('Data channel error');
            };

            dc.onclose = () => {
                console.log('[VoiceChat] Data channel closed');
                setStatus('idle');
            };

            // Receive audio from AI
            pc.ontrack = (e) => {
                console.log('[VoiceChat] ✓ Receiving audio stream from AI');
                const audio = new Audio();
                audio.autoplay = true;
                audio.srcObject = e.streams[0];
                audioRef.current = audio;
            };

            // Step 3: Create SDP offer
            console.log('[VoiceChat] Creating SDP offer...');
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);

            // Step 4: Send SDP offer DIRECTLY to OpenAI using ephemeral token
            // (This is the correct WebRTC flow - browser talks directly to OpenAI)
            console.log('[VoiceChat] Sending SDP offer directly to OpenAI...');
            const sdpResponse = await fetch(
                `https://api.openai.com/v1/realtime?model=${model}`,
                {
                    method: 'POST',
                    body: offer.sdp,
                    headers: {
                        'Authorization': `Bearer ${ephemeral_token}`,
                        'Content-Type': 'application/sdp',
                    }
                }
            );

            if (!sdpResponse.ok) {
                const errorText = await sdpResponse.text();
                throw new Error(`OpenAI WebRTC error (${sdpResponse.status}): ${errorText}`);
            }

            const answer = await sdpResponse.text();
            await pc.setRemoteDescription({ type: 'answer', sdp: answer });

            console.log('[VoiceChat] ✅ Connected successfully!');
            setIsMuted(false);

        } catch (err) {
            console.error('[VoiceChat] Connection failed:', err);
            disconnect(); // clears error, so set the message afterwards
            setError(voiceErrorMessage(err));
        }
    };


    const disconnect = () => {
        console.log('[VoiceChat] Disconnecting...');

        if (dcRef.current) {
            dcRef.current.close();
            dcRef.current = null;
        }

        if (pcRef.current) {
            pcRef.current.close();
            pcRef.current = null;
        }

        // Closing the peer connection does not release the microphone
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }

        if (audioRef.current) {
            audioRef.current.srcObject = null;
            audioRef.current = null;
        }

        setStatus('idle');
        setTranscript('');
        setError(null);
    };

    const toggleMute = () => {
        if (status === 'idle') {
            // Start connection
            connect();
        } else {
            // Disconnect
            disconnect();
            setIsMuted(false);
        }
    };

    const getStatusText = () => {
        switch (status) {
            case 'connecting': return 'Đang kết nối...';
            case 'listening': return 'Calmi đang nghe...';
            case 'speaking': return 'Calmi đang trả lời...';
            default: return 'Nhấn mic để bắt đầu';
        }
    };

    const getStatusSubtext = () => {
        if (error) return `⚠️ ${error}`;
        if (transcript) return `"${transcript}"`;
        switch (status) {
            case 'connecting': return 'Đang thiết lập kết nối...';
            case 'listening': return 'Hãy nói chuyện tự nhiên nhé';
            case 'speaking': return 'Đang phát âm thanh';
            default: return 'Nói chuyện trực tiếp với Calmi';
        }
    };

    const isActive = status !== 'idle';

    return (
        <div className="flex flex-col h-full bg-[#FFFBF0] text-[#363853] p-6 relative animate-fade-in overflow-hidden">
            {/* Background Decor */}
            <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[60%] bg-white rounded-[50%] blur-3xl pointer-events-none opacity-60"></div>
            <div className="absolute top-10 right-10 w-32 h-32 bg-[#D6F1FF] rounded-full blur-3xl opacity-50 pointer-events-none"></div>

            {/* Header */}
            <div className="flex items-center justify-between mb-8 relative z-10">
                <button onClick={onBack} className="w-10 h-10 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center shadow-sm text-[#363853]">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 19L8 12L15 5" /></svg>
                </button>
                <h1 className="font-bold text-lg text-[#363853]">Trò chuyện trực tiếp</h1>
                <div className="w-10"></div>
            </div>

            {/* HTTPS Warning */}
            {!isSecureContext && (
                <div className="mb-4 bg-[#FFF4DB] border border-[#FFB020]/20 rounded-2xl p-4 text-sm shadow-sm relative z-10">
                    <div className="flex items-start gap-3">
                        <span className="text-2xl mt-0.5">⚠️</span>
                        <div>
                            <p className="font-bold text-[#92400E] mb-1">Voice Chat yêu cầu HTTPS</p>
                            <p className="text-[#92400E]/80 text-xs">
                                WebRTC không hoạt động trên HTTP. Vui lòng truy cập qua HTTPS hoặc localhost để thiết lập cuộc gọi thoại nhanh hơn.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Center Visualizer */}
            <div className="flex-1 flex flex-col items-center justify-center gap-8 relative z-10">
                <div className="relative">
                    {/* Ripple effects - show when active */}
                    {(status === 'listening' || status === 'speaking') && (
                        <>
                            <div className="absolute inset-[-10px] bg-[#FF7D99]/20 rounded-full opacity-60 animate-ping"></div>
                            <div className="absolute inset-[-20px] bg-[#96A0DF]/20 rounded-full opacity-40 animate-ping" style={{ animationDelay: '0.5s' }}></div>
                        </>
                    )}

                    {/* Main circle */}
                    <div className={`w-52 h-52 rounded-full flex items-center justify-center relative z-10 transition-all duration-300 ${!isActive
                        ? 'bg-gradient-to-tr from-[#EBE9FF] to-white border-4 border-white scale-95'
                        : status === 'speaking'
                            ? 'bg-gradient-to-tr from-[#FFE2E9] to-[#FF7D99] scale-105 animate-pulse'
                            : status === 'listening'
                                ? 'bg-gradient-to-tr from-[#D6F1FF] to-[#96A0DF] scale-100 animate-pulse'
                                : status === 'connecting'
                                    ? 'bg-gradient-to-tr from-[#FFF4DB] to-[#FFB020] scale-100 animate-pulse'
                                    : 'bg-gradient-to-tr from-[#EBE9FF] to-[#FFF4DB] scale-95'
                        }`}>
                        <span className={`w-full h-full rounded-full overflow-hidden filter transition-all duration-300 ${!isActive ? 'opacity-50 grayscale' : ''}`}>
                            {!isActive ? <img src="/assets/anim/static.png" alt="mute" className="w-full h-full object-cover" /> : (
                                <>
                                    <video
                                        ref={videoRef}
                                        src="/assets/anim/anim.mp4"
                                        autoPlay
                                        loop
                                        muted
                                        playsInline
                                        className={`w-full h-full object-cover ${isPlayAnimation ? 'block' : 'hidden'}`}
                                    />
                                    <img
                                        src="/assets/anim/static.png"
                                        alt="connecting/listening"
                                        className={`w-full h-full object-cover ${!isPlayAnimation ? 'block' : 'hidden'}`}
                                    />
                                </>
                            )}
                        </span>
                    </div>
                </div>

                <div className="text-center space-y-2 max-w-md px-4">
                    <h2 className="text-2xl font-bold text-[#363853]">
                        {getStatusText()}
                    </h2>
                    <p className={`text-sm font-medium ${error ? 'text-red-500' : 'text-[#363853]/60'}`}>
                        {getStatusSubtext()}
                    </p>
                </div>
            </div>

            {/* Controls */}
            <div className="pb-12 flex justify-center items-center gap-6 relative z-10">
                {/* Start/Stop Button */}
                <button
                    onClick={toggleMute}
                    disabled={status === 'connecting'}
                    className={`w-16 h-16 text-white rounded-full flex items-center justify-center transition-all transform hover:scale-110 disabled:opacity-50 disabled:cursor-not-allowed shadow-xl ${isActive
                        ? 'bg-[#FF7D99] hover:bg-[#ff6485] shadow-[#FF7D99]/40 border-4 border-[#FFE2E9]'
                        : 'bg-[#58CC02] hover:bg-[#4aab02] shadow-[#58CC02]/40 border-4 border-[#E8F5E9]'
                        }`}
                >
                    {isActive ? (
                        // Stop icon
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                            <rect x="6" y="6" width="12" height="12" rx="2" />
                        </svg>
                    ) : (
                        // Mic icon
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                            <line x1="12" y1="19" x2="12" y2="23" />
                            <line x1="8" y1="23" x2="16" y2="23" />
                        </svg>
                    )}
                </button>

                {/* End Call Button */}
                <button
                    className="w-12 h-12 rounded-full bg-white hover:bg-gray-50 flex items-center justify-center shadow-md transform hover:scale-105 transition-all text-[#363853] border border-gray-100"
                    onClick={() => {
                        disconnect();
                        onBack();
                    }}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                </button>
            </div>
        </div>
    );
};

export default VoiceChat;
