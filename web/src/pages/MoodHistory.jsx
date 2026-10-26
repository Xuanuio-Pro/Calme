import React, { useMemo, useState } from 'react';
import { useMood } from '../contexts/MoodContext';
import { moodOptions } from '../services/moodService';
import { motion, AnimatePresence } from 'framer-motion';
import MoodChart from '../components/MoodChart';

const MoodHistory = ({ onBack }) => {
    const { moodHistory, streak, moodStats } = useMood();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [selectedEntry, setSelectedEntry] = useState(null);

    const dominantMood = useMemo(() => {
        if (!moodStats.length) return null;
        return moodOptions.find(o => o.value === moodStats.reduce((prev, current) => (prev.value > current.value) ? prev : current).value);
    }, [moodStats]);

    // Calendar Logic
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 is Sunday

    // Adjust logic for Start week on Monday if needed, but existing stats use Sunday (CN). 
    // Let's stick to CN (Sun) as start or T2 (Mon)? 
    // MoodChart uses CN, T2... let's match standard calendar (Sun start usually easier, but VN uses Mon).
    // Let's use Sunday start for simplicity with JS Date.getDay().

    const weekDays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    const handlePrevMonth = () => {
        setCurrentDate(new Date(year, month - 1, 1));
    };

    const handleNextMonth = () => {
        setCurrentDate(new Date(year, month + 1, 1));
    };

    const isFuture = (d) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        return d > today;
    };

    const handleDayClick = (day) => {
        const checkDate = new Date(year, month, day);
        checkDate.setHours(0, 0, 0, 0);

        const entry = moodHistory.find(h => {
            const hDate = new Date(h.date);
            return hDate.getDate() === day &&
                hDate.getMonth() === month &&
                hDate.getFullYear() === year;
        });

        if (entry) {
            setSelectedEntry(entry);
        } else {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (checkDate < today) {
                setSelectedEntry({
                    type: 'missed',
                    date: checkDate.toISOString(),
                    value: 'missed' // Dummy value
                });
            }
        }
    };

    const getDayContent = (day) => {
        const checkDate = new Date(year, month, day);
        checkDate.setHours(0, 0, 0, 0);

        // Find entry for this specific local date
        const entry = moodHistory.find(h => {
            const hDate = new Date(h.date);
            return hDate.getDate() === day &&
                hDate.getMonth() === month &&
                hDate.getFullYear() === year;
        });

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const isPast = checkDate < today;
        const isToday = checkDate.getTime() === today.getTime();
        const isFutureDate = checkDate > today;

        if (entry) {
            const option = moodOptions.find(o => o.value === entry.value);
            return (
                <div className="w-full h-full flex items-center justify-center cursor-pointer active:scale-90 transition-transform">
                    {
                        option?.emoji === 'excellent' ? <img src="/assets/e9.png" alt="excellent" className="w-8 filter drop-shadow-sm" /> :
                            option?.emoji === 'happy' ? <img src="/assets/e2.png" alt="happy" className="w-8 filter drop-shadow-sm" /> :
                                option?.emoji === 'normal' ? <img src="/assets/e8.png" alt="normal" className="w-8 filter drop-shadow-sm" /> :
                                    option?.emoji === 'sad' ? <img src="/assets/e5.png" alt="sad" className="w-8 filter drop-shadow-sm" /> :
                                        option?.emoji === 'angry' ? <img src="/assets/e7.png" alt="angry" className="w-8 filter drop-shadow-sm" /> :
                                            <span className="text-2xl">{option?.emoji}</span>
                    }
                </div>
            );
        }

        if (isFutureDate) {
            return null;
        }

        if (isPast) {
            return (
                <div className="w-full h-full flex items-center justify-center text-blue-300 opacity-60">
                    <span className="text-2xl">🧊</span>
                </div>
            );
        }

        return null;
    };

    return (
        <div className="flex flex-col h-full bg-[#FFFBF0] relative overflow-hidden animate-slide-in">
            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10 top-0 bg-[#FFFBF0]/80 backdrop-blur-md">
                <button onClick={onBack} className="w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-sm hover:bg-gray-50 active:scale-95 transition-all">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <div className="flex-1">
                    <h1 className="text-xl font-bold text-[#363853]">Lịch sử cảm xúc</h1>
                </div>
            </div>



            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide">
                {/* Analysis Card */}
                <MoodChart />
                <div className="bg-white rounded-[32px] p-6 shadow-sm border border-[#363853]/10 mb-6 relative overflow-hidden">
                    {/* ... Same Analysis Content ... */}
                    <div className="flex items-center justify-between mb-4 relative z-10">
                        <div>
                            <p className="text-xs text-[#363853]/60 font-bold uppercase tracking-wider">Cảm xúc chủ đạo</p>
                            <h2 className="text-2xl font-bold text-[#363853] mt-1">
                                {dominantMood ? dominantMood.label : 'Chưa có dữ liệu'}
                            </h2>
                        </div>
                        <div className="w-16 h-16 bg-[#FFF4DB] rounded-full flex items-center justify-center text-4xl">
                            {dominantMood ? <img src={`/assets/${dominantMood.emoji}.png`} alt="Emoji" className="w-full" /> : ''}
                        </div>
                    </div>
                    <div className="flex gap-4 relative z-10">
                        <div className="bg-[#FFE2E9] rounded-2xl p-3 flex-1">
                            <p className="text-[10px] text-[#363853]/60 font-bold mb-1">CHUỖI NGÀY</p>
                            <p className="text-xl font-black text-[#FF7D99]">{streak.count} ngày</p>
                        </div>
                        <div className="bg-[#EBE9FF] rounded-2xl p-3 flex-1">
                            <p className="text-[10px] text-[#363853]/60 font-bold mb-1">TỔNG NGÀY</p>
                            <p className="text-xl font-black text-[#9BA0E8]">{moodHistory.length}</p>
                        </div>
                    </div>
                    <div className="absolute right-[-20px] top-[-20px] w-32 h-32 bg-[#D6F1FF] rounded-full blur-3xl opacity-50 pointer-events-none"></div>
                </div>

                {/* Calendar Grid */}
                <div className="bg-white rounded-[32px] p-6 shadow-sm border border-[#363853]/10 mb-6">
                    {/* Month Nav */}
                    <div className="flex items-center justify-between mb-6">
                        <button onClick={handlePrevMonth} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
                        </button>
                        <span className="text-[#363853] font-bold text-lg capitalize">
                            Tháng {month + 1}, {year}
                        </span>
                        <button onClick={handleNextMonth} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                        </button>
                    </div>

                    {/* WeekHeader */}
                    <div className="grid grid-cols-7 mb-4">
                        {weekDays.map(day => (
                            <div key={day} className="text-center text-xs font-bold text-[#363853]/40">
                                {day}
                            </div>
                        ))}
                    </div>

                    {/* Days */}
                    <div className="grid grid-cols-7 gap-y-4 gap-x-2">
                        {/* Empty cells for offset */}
                        {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                            <div key={`empty-${i}`} />
                        ))}

                        {/* Days */}
                        {Array.from({ length: daysInMonth }).map((_, i) => {
                            const day = i + 1;
                            const content = getDayContent(day);
                            return (
                                <div key={day} onClick={() => handleDayClick(day)} className="flex flex-col items-center gap-1 min-h-[50px] cursor-pointer active:scale-95 transition-transform">
                                    <div className="w-full aspect-square flex items-center justify-center relative">
                                        {content}
                                    </div>
                                    <span className="text-[10px] text-[#363853]/40 font-bold">{day}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Detail Modal */}
            <AnimatePresence>
                {selectedEntry && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                            onClick={() => setSelectedEntry(null)}
                        />
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0, y: 20 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.9, opacity: 0, y: 20 }}
                            className="bg-white w-full max-w-sm rounded-[32px] p-6 shadow-2xl relative z-10 overflow-hidden"
                        >
                            <div className="text-center">
                                <p className="text-sm text-gray-400 font-bold mb-4">
                                    {new Date(selectedEntry.date).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                                </p>

                                <div className="w-24 h-24 mx-auto bg-gradient-to-tr from-blue-50 to-purple-50 rounded-full flex items-center justify-center text-6xl mb-4 shadow-inner">
                                    {selectedEntry.type === 'missed' ? (
                                        <span className="text-6xl">🧊</span>
                                    ) : (
                                        (() => {
                                            const opt = moodOptions.find(o => o.value === selectedEntry.value);
                                            return (
                                                opt?.emoji === 'excellent' ? <img src="/assets/e9.png" alt="excellent" className="w-16 filter drop-shadow-sm" /> :
                                                    opt?.emoji === 'happy' ? <img src="/assets/e2.png" alt="happy" className="w-16 filter drop-shadow-sm" /> :
                                                        opt?.emoji === 'normal' ? <img src="/assets/e8.png" alt="normal" className="w-16 filter drop-shadow-sm" /> :
                                                            opt?.emoji === 'sad' ? <img src="/assets/e5.png" alt="sad" className="w-16 filter drop-shadow-sm" /> :
                                                                opt?.emoji === 'angry' ? <img src="/assets/e7.png" alt="angry" className="w-16 filter drop-shadow-sm" /> :
                                                                    <span className="text-6xl">{opt?.emoji || '😐'}</span>
                                            );
                                        })()
                                    )}
                                </div>

                                <h3 className="text-2xl font-bold text-[#363853] mb-2">
                                    {selectedEntry.type === 'missed' ? 'Chưa check-in' : moodOptions.find(o => o.value === selectedEntry.value)?.label}
                                </h3>

                                <div className="bg-gray-50 rounded-2xl p-4 mb-6 text-left">
                                    <p className="text-xs text-gray-400 font-bold mb-1 uppercase tracking-wide">Ghi chú</p>
                                    <p className="text-[#363853] italic">
                                        "{selectedEntry.type === 'missed' ? 'Con chưa ghi lại cảm xúc ngày này.' : (selectedEntry.note || 'Không có ghi chú')}"
                                    </p>
                                </div>

                                {selectedEntry.type !== 'missed' && (
                                    <div className="flex items-center justify-center mb-6">
                                        <span className="px-4 py-1.5 bg-[#EBE9FF] text-[#363853] text-sm font-bold rounded-full">
                                            {new Date(selectedEntry.date).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </div>
                                )}

                                <button
                                    onClick={() => setSelectedEntry(null)}
                                    className="w-full py-3.5 rounded-2xl bg-[#363853] text-white font-bold shadow-lg active:scale-95 transition-transform"
                                >
                                    Đóng
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default MoodHistory;
