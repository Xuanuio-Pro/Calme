import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { moodsAPI } from '../api/moods';

/**
 * Smart Content Recommendation Component
 * AI-powered content suggestions based on mood and chat history
 */
const SmartRecommendation = ({ onNavigate }) => {
    const [recommendation, setRecommendation] = useState(null);
    const [loading, setLoading] = useState(true);
    const fetchedRef = useRef(false);

    useEffect(() => {
        if (fetchedRef.current) return;
        fetchedRef.current = true;
        loadRecommendation();
    }, []);

    const loadRecommendation = async () => {
        setLoading(true);

        try {
            // Use apiClient via moodsAPI (handles auth automatically)
            const result = await moodsAPI.getStats(7);
            const moodAvg = result.data?.average || 3;

            // Determine recommendation based on mood
            let rec = null;

            if (moodAvg < 2.5) {
                rec = {
                    type: 'breathing',
                    title: 'Bài tập thở thư giãn',
                    reason: 'Calmi thấy bạn hơi buồn gần đây, thử thư giãn nhé!',
                    icon: '🧘',
                    color: 'from-[#6EE7B7] to-[#34D399]',
                    textColor: 'text-[#065F46]',
                    action: 'breathing',
                };
            } else if (moodAvg < 3.5) {
                rec = {
                    type: 'education',
                    title: 'Quản lý cảm xúc',
                    reason: 'Học cách làm chủ cảm xúc sẽ giúp bạn mạnh mẽ hơn!',
                    icon: '💪',
                    color: 'from-[#EBE9FF] to-[#D6F1FF]',
                    textColor: 'text-[#363853]',
                    action: 'education',
                };
            } else {
                rec = {
                    type: 'kindness',
                    title: 'Lan tỏa năng lượng tích cực',
                    reason: 'Bạn đang vui! Hãy chia sẻ điều tốt với mọi người nhé!',
                    icon: '💚',
                    color: 'from-[#A7F3D0] to-[#6EE7B7]',
                    textColor: 'text-[#065F46]',
                    action: 'daily-message',
                };
            }

            setRecommendation(rec);
        } catch (err) {
            console.error('Load recommendation error:', err);
            // Default recommendation
            setRecommendation({
                type: 'education',
                title: 'Khám phá bài học mới',
                reason: 'Học những điều thú vị về cảm xúc và bạn bè!',
                icon: '📚',
                color: 'from-[#EBE9FF] to-[#D6F1FF]',
                textColor: 'text-[#363853]',
                action: 'education',
            });
        }

        setLoading(false);
    };

    if (loading) {
        return (
            <div className="bg-gradient-to-r from-gray-100 to-gray-200 rounded-[24px] p-5 animate-pulse">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-white/50 rounded-xl"></div>
                    <div className="flex-1">
                        <div className="h-4 bg-white/50 rounded w-2/3 mb-2"></div>
                        <div className="h-3 bg-white/50 rounded w-1/2"></div>
                    </div>
                </div>
            </div>
        );
    }

    if (!recommendation) return null;

    const handleClick = () => {
        if (onNavigate) {
            onNavigate(recommendation.action);
        }
    };

    return (
        <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            onClick={handleClick}
            className={`w-full bg-gradient-to-r ${recommendation.color} rounded-[24px] p-5 flex items-center gap-4 shadow-lg active:scale-[0.98] transition-transform text-left`}
        >
            <div className="w-14 h-14 bg-white/30 rounded-2xl flex items-center justify-center text-2xl shrink-0">
                {recommendation.icon}
            </div>
            <div className="flex-1 min-w-0">
                <p className={`text-xs ${recommendation.textColor} opacity-70 mb-1`}>
                    ✨ Gợi ý cho bạn
                </p>
                <h3 className={`font-bold text-lg ${recommendation.textColor} truncate`}>
                    {recommendation.title}
                </h3>
                <p className={`text-sm ${recommendation.textColor} opacity-70 line-clamp-2`}>
                    {recommendation.reason}
                </p>
            </div>
            <div className={`${recommendation.textColor} text-2xl shrink-0`}>→</div>
        </motion.button>
    );
};

export default SmartRecommendation;
