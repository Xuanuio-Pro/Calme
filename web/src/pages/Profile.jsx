import React, { useState, useContext, useEffect } from 'react';
import { accountAPI } from '../api/manage';
import { saveMood } from '../services/moodService';
import { NavigationContext } from '../contexts/NavigationContext';
import { useMood } from '../contexts/MoodContext.jsx';
import MoodChart from '../components/MoodChart';
import MoodPicker from '../components/MoodPicker';
import LearningHistory from '../components/LearningHistory';
import { useBackHandler } from '../hooks/useBackHandler';
import AIMoodSummary from '../components/AIMoodSummary';

import ConfirmModal from '../components/ConfirmModal';

import { getFromStorage } from '../services/storage';

const Profile = ({ onBack }) => {
    // Remove local state for data, use context
    const user = getFromStorage('user');
    const { moodStats, streak, refreshMoods } = useMood();
    const [showMoodPicker, setShowMoodPicker] = useState(false);
    const [showConfirmModal, setShowConfirmModal] = useState(false);
    const [showLearningHistory, setShowLearningHistory] = useState(false);
    useBackHandler(showLearningHistory, () => setShowLearningHistory(false));

    const setView = useContext(NavigationContext);
    const [place, setPlace] = useState('Học sinh');
    useEffect(() => {
        accountAPI.profile().then(({ data }) => {
            const parts = [data.class && `Lớp ${data.class.name}`, data.school?.name].filter(Boolean);
            setPlace(parts.join(' · ') || 'Chưa vào trường');
        }).catch(() => {});
    }, []);

    const handleSaveMood = async (moodData) => {
        await saveMood(moodData);
        setShowMoodPicker(false);
        refreshMoods(); // Update global state
    };

    const handlePreCheckIn = () => {
        // Use checkedInToday instead of active
        // active means streak is ongoing (entry today or yesterday)
        // checkedInToday means user already submitted mood for today
        if (streak.checkedInToday) {
            setShowConfirmModal(true);
        } else {
            setShowMoodPicker(true);
        }
    };

    const handleConfirmReCheckIn = () => {
        setShowConfirmModal(false);
        setShowMoodPicker(true);
    };

    return (
        <div className="flex flex-col h-full bg-[#FFECC8] relative overflow-hidden animate-slide-in">
            {/* Background */}
            <div className="absolute top-0 w-full h-[300px] bg-gradient-to-b from-[#FFF4DB] to-[#FFECC8] z-0"></div>

            {/* Header */}
            <div className="px-6 py-6 flex items-center justify-between relative z-10">
                <button onClick={onBack} className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <button
                    onClick={() => setView('account-settings')}
                    className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors"
                >
                    <img src="/assets/settings.svg" className="w-6 h-6" alt="settings" />
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10">
                {/* Avatar Card */}
                <div className="flex flex-col items-center mb-6 animate-slide-up">
                    <div className="w-32 h-32 rounded-full p-1 bg-white border-4 border-[#FFB6C1] shadow-xl relative mb-4">
                        <img src="/assets/avatar.png" className="w-full h-full object-cover rounded-full" alt="avatar" />
                        <div className="absolute bottom-0 right-1 w-8 h-8 bg-[#4CAF50] rounded-full border-4 border-white"></div>
                    </div>
                    <h2 className="text-2xl font-bold text-[#363853]">{user?.full_name}</h2>
                    <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm bg-white/50 px-3 py-1 rounded-full text-[#363853]/70 font-bold border border-[#363853]/10">{place}</span>
                    </div>
                </div>

                {/* Streak Card */}
                <div className="flex items-center gap-3 bg-white/60 backdrop-blur-sm p-4 rounded-[24px] mb-6 animate-slide-up shadow-sm border border-white">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl ${streak.count > 0 ? 'bg-[#FF7D99]/20' : 'bg-gray-200'}`}>
                        <img src="/assets/streak.png" alt="fire" className="w-6" />
                    </div>
                    <div className="flex-1">
                        <h3 className="text-[#363853] font-bold">Chuỗi cảm xúc</h3>
                        <p className="text-xs text-[#363853]/60">
                            {streak.count > 0
                                ? `Bạn đã ghi nhật ký ${streak.count} ngày liên tiếp!`
                                : 'Hãy bắt đầu ghi nhật ký ngay hôm nay nhé!'}
                        </p>
                    </div>
                    <div className="text-2xl font-black text-[#FF7D99]">
                        {streak.count}
                    </div>
                </div>

                {/* AI Mood Summary */}
                <div className="mb-6 animate-slide-up" style={{ animationDelay: '0.05s' }}>
                    <AIMoodSummary variant="full" />
                </div>

                {/* Learning History (Gamification) */}
                <div
                    className="mb-6 animate-slide-up cursor-pointer"
                    style={{ animationDelay: '0.1s' }}
                    onClick={() => setShowLearningHistory(true)}
                >
                    <LearningHistory variant="compact" />
                </div>

                {/* Mood Tracker */}
                <MoodChart
                    onCheckIn={handlePreCheckIn}
                    onClick={() => setView('mood-detail')}
                />

                {/* Controls */}
                <div className="space-y-3 animate-slide-up" style={{ animationDelay: '0.2s' }}>
                    <button
                        onClick={() => setView('emergency-contacts')}
                        className="w-full p-4 bg-white rounded-2xl flex items-center justify-between shadow-sm border border-gray-100 active:scale-[0.98] transition-transform"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-[#EBE9FF] rounded-full flex items-center justify-center text-xl">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                    <path fillRule="evenodd" d="M1.5 4.5a3 3 0 0 1 3-3h1.372c.86 0 1.61.586 1.819 1.42l1.105 4.423a1.875 1.875 0 0 1-.694 1.955l-1.293.97c-.135.101-.164.249-.126.352a11.285 11.285 0 0 0 6.697 6.697c.103.038.25.009.352-.126l.97-1.293a1.875 1.875 0 0 1 1.955-.694l4.423 1.105c.834.209 1.42.959 1.42 1.82V19.5a3 3 0 0 1-3 3h-2.25C8.552 22.5 1.5 15.448 1.5 6.75V4.5Z" clipRule="evenodd" />
                                </svg>

                            </div>
                            <span className="text-[#363853] font-bold">Danh bạ khẩn cấp</span>
                        </div>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                    </button>
                    <button
                        onClick={() => setView('privacy')}
                        className="w-full p-4 bg-white rounded-2xl flex items-center justify-between shadow-sm border border-gray-100 active:scale-[0.98] transition-transform"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-[#D6F1FF] rounded-full flex items-center justify-center text-xl">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                    <path fillRule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3c0-2.9-2.35-5.25-5.25-5.25Zm3.75 8.25v-3a3.75 3.75 0 1 0-7.5 0v3h7.5Z" clipRule="evenodd" />
                                </svg>

                            </div>
                            <span className="text-[#363853] font-bold">Quyền riêng tư</span>
                        </div>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                    </button>
                    <button
                        onClick={() => setView('account-settings')}
                        className="w-full p-4 bg-white rounded-2xl flex items-center justify-between shadow-sm border border-gray-100 active:scale-[0.98] transition-transform"
                    >
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-[#E0E7FF] rounded-full flex items-center justify-center text-xl">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                                    <path fillRule="evenodd" d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z" clipRule="evenodd" />
                                </svg>

                            </div>
                            <span className="text-[#363853] font-bold">Tài khoản</span>
                        </div>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                    </button>
                </div>
            </div>

            <ConfirmModal
                isOpen={showConfirmModal}
                onClose={() => setShowConfirmModal(false)}
                onConfirm={handleConfirmReCheckIn}
                title="Bạn đã check-in rồi"
                message="Bạn có muốn check-in lại cảm xúc ngày hôm nay không?"
                confirmText="Check-in lại"
                cancelText="Đóng"
                type="info"
            />

            <MoodPicker
                isOpen={showMoodPicker}
                onClose={() => setShowMoodPicker(false)}
                onSave={handleSaveMood}
            />

            {/* Learning History Full Modal */}
            {showLearningHistory && (
                <LearningHistory
                    variant="full"
                    onClose={() => setShowLearningHistory(false)}
                />
            )}
        </div>
    );
};

export default Profile;
