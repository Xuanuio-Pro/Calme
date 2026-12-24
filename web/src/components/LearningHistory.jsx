import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getLearningHistory } from '../services/educationService';

/**
 * Learning History Component
 * Displays student's learning achievements, exercises, and total points
 */
const LearningHistory = ({ variant = 'full', onClose }) => {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('all');

    useEffect(() => {
        loadHistory();
    }, []);

    const loadHistory = async () => {
        setLoading(true);
        try { setData(await getLearningHistory()); }
        catch (error) { console.error('Load learning history error:', error); }
        setLoading(false);
    };

    if (loading) {
        return (
            <div className="space-y-4">
                {[1, 2, 3].map(i => (
                    <div key={i} className="bg-white rounded-2xl p-4 animate-pulse">
                        <div className="h-4 bg-gray-100 rounded w-3/4 mb-2"></div>
                        <div className="h-3 bg-gray-100 rounded w-1/2"></div>
                    </div>
                ))}
            </div>
        );
    }

    if (!data) return null;

    const { exercises, booklets, minigames, quizLevels, totalPoints } = data;
    const finished = exercises.length + booklets.filter(b => b.progress_percent >= 100).length + minigames.length + quizLevels.length;
    const totalActivities = exercises.length + booklets.length + minigames.length + quizLevels.length;

    // Compact variant for Profile page
    if (variant === 'compact') {
        return (
            <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] rounded-[24px] p-5 relative overflow-hidden"
            >
                <div className="absolute top-[20px] right-[50px] opacity-10">
                    <img src="/assets/trophy_5318707.png" alt="trophy" className='w-20' />
                </div>
                <div className="relative z-10">
                    <div className="flex items-center justify-between mb-3">
                        <h3 className="text-[#92400E] font-bold">Thành tích học tập</h3>
                        <span className="text-3xl font-bold text-[#92400E] flex justify-center items-center">{totalPoints} <span className='text-xl'> ⭐</span></span>
                    </div>
                    <div className="flex gap-4">
                        <div className="text-center">
                            <p className="text-lg font-bold text-[#92400E]">{exercises.length}</p>
                            <p className="text-xs text-[#92400E]/70">Bài tập</p>
                        </div>
                        <div className="text-center">
                            <p className="text-lg font-bold text-[#92400E]">{booklets.length}</p>
                            <p className="text-xs text-[#92400E]/70">Sách</p>
                        </div>
                        <div className="text-center">
                            <p className="text-lg font-bold text-[#92400E]">{quizLevels.length}</p>
                            <p className="text-xs text-[#92400E]/70">Cấp độ</p>
                        </div>
                    </div>
                </div>
            </motion.div>
        );
    }

    // Full variant (modal/page)
    return (
        <div className="fixed inset-0 bg-[#F8F9FD] z-50 flex flex-col">
            {/* Header */}
            <div className="bg-gradient-to-br from-[#FEF3C7] to-[#FDE68A] p-6 pb-20 relative">
                <div className="flex items-center justify-between mb-4">
                    <button
                        onClick={onClose} aria-label="Quay lại"
                        className="w-10 h-10 bg-white/30 rounded-full flex items-center justify-center"
                    >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#92400E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M15 18l-6-6 6-6" />
                        </svg>
                    </button>
                    <h1 className="text-[#92400E] font-bold text-lg">Thành tích</h1>
                    <div className="w-10"></div>
                </div>

                {/* Stats Card */}
                <div className="bg-white/50 backdrop-blur rounded-[24px] p-5 text-center">
                    <div className="text-5xl mb-2">🏆</div>
                    <p className="text-3xl font-bold text-[#92400E] mb-1">{totalPoints}</p>
                    <p className="text-[#92400E]/70 text-sm">Tổng điểm thưởng</p>
                    <div className="flex justify-center gap-6 mt-4">
                        <div>
                            <p className="text-xl font-bold text-[#92400E]">{totalActivities}</p>
                            <p className="text-xs text-[#92400E]/70">Hoạt động</p>
                        </div>
                        <div>
                            <p className="text-xl font-bold text-[#92400E]">{finished}</p>
                            <p className="text-xs text-[#92400E]/70">Hoàn thành</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div className="relative z-10 flex-1 min-h-0 flex flex-col -mt-10 bg-[#F8F9FD] rounded-t-[32px] overflow-hidden">
                {/* Tabs */}
                <div className="flex gap-2 p-4 overflow-x-auto scrollbar-hide">
                    {['all', 'exercises', 'booklets', 'levels', ...(minigames.length ? ['minigames'] : [])].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={`px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${activeTab === tab
                                ? 'bg-[#92400E] text-white'
                                : 'bg-white text-[#92400E]'
                                }`}
                        >
                            {tab === 'all' && 'Tất cả'}
                            {tab === 'exercises' && `📝 Bài tập (${exercises.length})`}
                            {tab === 'booklets' && `📚 Sách (${booklets.length})`}
                            {tab === 'levels' && `🚀 Cấp độ (${quizLevels.length})`}
                            {tab === 'minigames' && `🎮 Game (${minigames.length})`}
                        </button>
                    ))}
                </div>

                {/* List */}
                <div className="flex-1 overflow-y-auto px-4 pb-20 space-y-3">
                    <AnimatePresence>
                        {(activeTab === 'all' || activeTab === 'exercises') && exercises.map((item, idx) => (
                            <motion.div
                                key={`ex-${item.id}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.05 }}
                                className="bg-white rounded-2xl p-4 shadow-sm"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 bg-[#EBE9FF] rounded-xl flex items-center justify-center text-lg">
                                        📝
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-bold text-[#363853] text-sm">
                                            {item.content_title || 'Bài tập'}
                                        </h4>
                                        <p className="text-xs text-gray-500">
                                            {item.score === null ? 'Đã hoàn thành' : `Điểm: ${item.score}%`} • {Math.max(1, Math.round((item.duration_seconds || 0) / 60))} phút
                                        </p>
                                    </div>
                                    <span className="text-xs text-gray-400">
                                        {new Date(item.completed_at).toLocaleDateString('vi-VN')}
                                    </span>
                                </div>
                            </motion.div>
                        ))}

                        {(activeTab === 'all' || activeTab === 'booklets') && booklets.map((item, idx) => (
                            <motion.div
                                key={`book-${item.id}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.05 }}
                                className="bg-white rounded-2xl p-4 shadow-sm"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 bg-[#D6F1FF] rounded-xl flex items-center justify-center text-lg">
                                        📚
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-bold text-[#363853] text-sm">
                                            {item.content_title || 'Sách'}
                                        </h4>
                                        <div className="flex items-center gap-2 mt-1">
                                            <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className="h-full bg-[#8FBFFF] rounded-full"
                                                    style={{ width: `${item.progress_percent || 0}%` }}
                                                ></div>
                                            </div>
                                            <span className="text-xs text-gray-500">{item.progress_percent || 0}%</span>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}

                        {(activeTab === 'all' || activeTab === 'levels') && quizLevels.map(item => (
                            <motion.div key={`level-${item.level_id}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
                                <span className="w-10 h-10 bg-[#E8F5E9] rounded-xl flex items-center justify-center text-lg">🚀</span>
                                <span className="flex-1">
                                    <span className="block font-bold text-[#363853] text-sm">{item.title}</span>
                                    <span className="block text-xs text-gray-500">{'⭐'.repeat(item.stars) || 'Chưa có sao'} • {item.best_score}%</span>
                                </span>
                            </motion.div>
                        ))}

                        {(activeTab === 'all' || activeTab === 'minigames') && minigames.map((item, idx) => (
                            <motion.div
                                key={`game-${item.id}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.05 }}
                                className="bg-white rounded-2xl p-4 shadow-sm"
                            >
                                <div className="flex items-start gap-3">
                                    <div className="w-10 h-10 bg-[#FFE2E9] rounded-xl flex items-center justify-center text-lg">
                                        🎮
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="font-bold text-[#363853] text-sm">
                                            {item.content_title || 'Minigame'}
                                        </h4>
                                        <p className="text-xs text-gray-500">
                                            Điểm: {item.score} • +{item.reward_points} ⭐
                                        </p>
                                    </div>
                                    <span className="text-xs text-gray-400">
                                        {new Date(item.played_at).toLocaleDateString('vi-VN')}
                                    </span>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>

                    {totalActivities === 0 && (
                        <div className="text-center py-10">
                            <span className="text-5xl mb-4 block">📚</span>
                            <p className="text-gray-500">Chưa có hoạt động nào</p>
                            <p className="text-gray-400 text-sm">Hãy bắt đầu học tập nhé!</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LearningHistory;
