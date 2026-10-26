import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { moodsAPI } from '../api/moods';

/**
 * AI Weekly Mood Summary Component
 * Displays AI-generated personalized feedback based on mood history
 */
const AIMoodSummary = ({ variant = 'full' }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const fetchedRef = useRef(false);

    useEffect(() => {
        // Prevent double-fetch in StrictMode
        if (fetchedRef.current) return;
        fetchedRef.current = true;
        loadSummary();
    }, []);

    const loadSummary = async () => {
        setLoading(true);
        setError(false);

        try {
            const result = await moodsAPI.getAISummary();
            setData(result.data);
        } catch (err) {
            console.error('Load AI summary error:', err);
            setError(true);
            // Fallback data
            setData({
                summary: "Calmi đang tìm hiểu về bạn. Hãy check-in mỗi ngày nhé! 💚",
                emoji: "neutral",
                trend: "neutral",
                days_tracked: 0,
            });
        }

        setLoading(false);
    };

    if (loading) {
        return (
            <div className="bg-gradient-to-br from-[#EBE9FF] to-[#D6F1FF] rounded-[24px] p-5 animate-pulse">
                <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-white/50 rounded-full"></div>
                    <div className="h-4 bg-white/50 rounded w-24"></div>
                </div>
                <div className="h-4 bg-white/50 rounded w-full mb-2"></div>
                <div className="h-4 bg-white/50 rounded w-3/4"></div>
            </div>
        );
    }

    if (!data) return null;

    const trendColors = {
        up: 'from-[#A7F3D0] to-[#6EE7B7]',
        down: 'from-[#FED7AA] to-[#FDBA74]',
        stable: 'from-[#EBE9FF] to-[#D6F1FF]',
        neutral: 'from-[#E5E7EB] to-[#D1D5DB]',
    };

    const trendTextColors = {
        up: 'text-[#065F46]',
        down: 'text-[#9A3412]',
        stable: 'text-[#363853]',
        neutral: 'text-[#374151]',
    };

    // Compact variant
    if (variant === 'compact') {
        return (
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-gradient-to-br ${trendColors[data.trend]} rounded-[24px] p-4 relative overflow-hidden border-[2px] border-[#363853]`}
            >
                <div className="flex items-center gap-3">
                    <span className="w-16">
                        {data.emoji === "neutral" ? <img src="/assets/e3.png" alt="" className="w-full" /> : ""}
                        {data.emoji === "up" ? <img src="/assets/e2.png" alt="" className="w-full" /> : ""}
                        {data.emoji === "down" ? <img src="/assets/e4.png" alt="" className="w-full" /> : ""}
                    </span>
                    <p className={`text-sm font-medium ${trendTextColors[data.trend]} leading-relaxed flex-1`}>
                        {data.summary}
                    </p>
                </div>
            </motion.div>
        );
    }

    // Full variant
    return (
        <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`bg-gradient-to-br ${trendColors[data.trend]} rounded-[32px] p-6 relative overflow-hidden border-2 border-[#FFF4DB]`}
        >
            {/* Decorative elements */}
            <div className="absolute top-[-30px] right-[-30px] w-32 h-32 bg-white/20 rounded-full blur-2xl"></div>
            <div className="absolute bottom-[-20px] left-[-20px] w-24 h-24 bg-white/10 rounded-full blur-xl"></div>

            <div className="relative z-10">
                {/* Header */}
                <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-white/50 rounded-full flex items-center justify-center text-2xl">
                        {data.emoji === "neutral" ? <img src="/assets/e3.png" alt="" className="w-[80%]" /> : ""}
                        {data.emoji === "up" ? <img src="/assets/e2.png" alt="" className="w-[80%]" /> : ""}
                        {data.emoji === "down" ? <img src="/assets/e4.png" alt="" className="w-[80%]" /> : ""}
                    </div>
                    <div>
                        <h3 className={`font-bold ${trendTextColors[data.trend]}`}>
                            Calmi nhận xét
                        </h3>
                        <p className={`text-xs ${trendTextColors[data.trend]} opacity-70`}>
                            Tuần này của bạn
                        </p>
                    </div>
                </div>

                {/* Summary */}
                <p className={`${trendTextColors[data.trend]} text-base leading-relaxed mb-4`}>
                    {data.summary}
                </p>

                {/* Stats */}
                {data.days_tracked > 0 && (
                    <div className="flex gap-4">
                        <div className="bg-white/30 rounded-xl px-3 py-2 text-center">
                            <p className={`text-lg font-bold ${trendTextColors[data.trend]}`}>
                                {data.average || 0}
                            </p>
                            <p className={`text-xs ${trendTextColors[data.trend]} opacity-70`}>
                                Điểm TB
                            </p>
                        </div>
                        <div className="bg-white/30 rounded-xl px-3 py-2 text-center">
                            <p className={`text-lg font-bold ${trendTextColors[data.trend]}`}>
                                {data.days_tracked}
                            </p>
                            <p className={`text-xs ${trendTextColors[data.trend]} opacity-70`}>
                                Ngày
                            </p>
                        </div>
                        {data.streak > 0 && (
                            <div className="bg-white/30 rounded-xl px-3 py-2 text-center">
                                <p className={`text-lg font-bold ${trendTextColors[data.trend]}`}>
                                    🔥 {data.streak}
                                </p>
                                <p className={`text-xs ${trendTextColors[data.trend]} opacity-70`}>
                                    Streak
                                </p>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default AIMoodSummary;
