import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getDailyMessage, respondToDailyMessage } from '../services/educationService';

/**
 * Daily Kind Message Component
 * Hiển thị lời nhắn tích cực mỗi ngày và cho phép học sinh phản hồi
 */
const DailyKindMessage = ({ variant = 'full' }) => {
    const [message, setMessage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showResponse, setShowResponse] = useState(false);
    const [responseText, setResponseText] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const fetchedRef = useRef(false);

    useEffect(() => {
        if (fetchedRef.current) return;
        fetchedRef.current = true;
        loadMessage();
    }, []);

    const loadMessage = async () => {
        setLoading(true);
        const data = await getDailyMessage();
        setMessage(data);
        setSubmitted(data.hasResponded);
        setLoading(false);
    };

    const handleSubmitResponse = async () => {
        if (!responseText.trim()) return;

        setSubmitting(true);
        const result = await respondToDailyMessage(responseText);
        setSubmitting(false);

        if (result.success) {
            setSubmitted(true);
            setShowResponse(false);
        }
    };

    if (loading) {
        return (
            <div className="bg-gradient-to-br from-[#D6F1FF] to-[#EBE9FF] rounded-[24px] p-5 animate-pulse">
                <div className="h-4 bg-white/50 rounded w-3/4 mb-3"></div>
                <div className="h-4 bg-white/50 rounded w-1/2"></div>
            </div>
        );
    }

    if (!message) return null;

    // Compact variant for Home page
    if (variant === 'compact') {
        return (
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-gradient-to-br from-[#A7F3D0] to-[#6EE7B7] rounded-[24px] p-5 relative overflow-hidden"
            >
                <div className="absolute top-[-20px] right-[-20px] text-6xl opacity-20">💚</div>
                <div className="relative z-10">
                    <p className="text-[#065F46] text-sm font-medium leading-relaxed">
                        "{message.message}"
                    </p>
                    {!submitted && (
                        <button
                            onClick={() => setShowResponse(true)}
                            className="mt-3 text-xs font-bold text-[#065F46] underline decoration-dotted"
                        >
                            Chia sẻ điều tốt bạn đã làm →
                        </button>
                    )}
                    {submitted && (
                        <div className="mt-3 flex items-center gap-1 text-xs text-[#065F46]/70">
                            <span>✓</span> Bạn đã chia sẻ
                        </div>
                    )}
                </div>
            </motion.div>
        );
    }

    // Full variant with response form
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-br from-[#A7F3D0] to-[#6EE7B7] rounded-[32px] p-6 relative overflow-hidden shadow-lg"
        >
            {/* Decorative elements */}
            <div className="absolute top-[-30px] right-[-30px] w-32 h-32 bg-white/20 rounded-full blur-2xl"></div>
            <div className="absolute bottom-[-20px] left-[-20px] w-24 h-24 bg-[#34D399]/30 rounded-full blur-xl"></div>

            <div className="relative z-10">
                {/* Header */}
                <div className="flex items-center gap-2 mb-4">
                    <span className="text-2xl">💚</span>
                    <span className="text-[#065F46] font-bold text-sm uppercase tracking-wider">
                        Lời nhắn hôm nay
                    </span>
                </div>

                {/* Message */}
                <p className="text-[#065F46] text-lg font-medium leading-relaxed mb-4">
                    "{message.message}"
                </p>

                {/* Response Section */}
                <AnimatePresence mode="wait">
                    {!submitted && !showResponse && (
                        <motion.button
                            key="cta"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setShowResponse(true)}
                            className="w-full py-3 bg-[#065F46] text-white rounded-2xl font-bold text-sm shadow-lg active:scale-95 transition-transform"
                        >
                            Chia sẻ điều tốt bạn đã làm 💬
                        </motion.button>
                    )}

                    {!submitted && showResponse && (
                        <motion.div
                            key="form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-3"
                        >
                            <textarea
                                value={responseText}
                                onChange={(e) => setResponseText(e.target.value)}
                                placeholder="Hôm nay mình đã giúp bạn cùng lớp làm bài..."
                                className="w-full p-4 rounded-2xl border-2 border-[#065F46]/20 bg-white/80 text-[#065F46] placeholder:text-[#065F46]/50 resize-none focus:outline-none focus:border-[#065F46]"
                                rows={3}
                            />
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setShowResponse(false)}
                                    className="flex-1 py-3 bg-white/50 text-[#065F46] rounded-2xl font-bold text-sm"
                                >
                                    Hủy
                                </button>
                                <button
                                    onClick={handleSubmitResponse}
                                    disabled={!responseText.trim() || submitting}
                                    className="flex-1 py-3 bg-[#065F46] text-white rounded-2xl font-bold text-sm shadow-lg disabled:opacity-50 active:scale-95 transition-transform"
                                >
                                    {submitting ? 'Đang gửi...' : 'Gửi 💚'}
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {submitted && (
                        <motion.div
                            key="success"
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="bg-white/50 rounded-2xl p-4 text-center"
                        >
                            <span className="text-3xl mb-2 block">🌟</span>
                            <p className="text-[#065F46] font-bold">
                                Cảm ơn bạn đã chia sẻ!
                            </p>
                            <p className="text-[#065F46]/70 text-sm">
                                Lòng tốt của bạn rất đáng quý 💚
                            </p>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </motion.div>
    );
};

export default DailyKindMessage;
