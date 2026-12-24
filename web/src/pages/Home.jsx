import React, { useState, useContext } from 'react';
import Header from '../components/Header';
import Features from '../components/Features';
import MoodPicker from '../components/MoodPicker';
import MoodChart from '../components/MoodChart';
import AIMoodSummary from '../components/AIMoodSummary';
import { saveMood } from '../services/moodService';
import { useMood } from '../contexts/MoodContext.jsx';
import { NavigationContext } from '../contexts/NavigationContext';
import DailyKindMessage from '../components/DailyKindMessage';
import SmartRecommendation from '../components/SmartRecommendation';

const Home = () => {
    const { streak, loading, refreshMoods } = useMood();
    const navigate = useContext(NavigationContext);
    const [showMoodPicker, setShowMoodPicker] = useState(false);

    // Check-in status - use checkedInToday to know if user already checked in today
    // (streak.active only means there's an entry today OR yesterday)
    const hasCheckedIn = streak.checkedInToday;

    const handleSaveMood = async (moodData) => {
        await saveMood(moodData);
        setShowMoodPicker(false);
        refreshMoods(); // Update global state
    };

    return (
        <>
            <Header />
            <div className="flex-1 overflow-y-auto pb-32 scrollbar-hide px-6">

                {loading ? (
                    <div className="mt-6 h-32 rounded-[24px] bg-white/50 animate-pulse"></div>
                ) : hasCheckedIn ? (
                    <div className="mt-6 space-y-4">
                        <MoodChart variant="home" onClick={() => navigate('mood-detail')} />

                        {/* AI Weekly Summary */}
                        <AIMoodSummary variant="compact" />
                        <SmartRecommendation />
                    </div>
                ) : (
                    <div className="mt-6 bg-[#EBE9FF] rounded-[32px] p-6 border-[2px] border-[#363853] flex items-center justify-between relative overflow-hidden animate-slide-up">
                        <div className="z-10">
                            <h3 className="text-[#363853] font-bold text-xl mb-1">Cảm xúc của bạn?</h3>
                            <p className="text-[#363853]/70 text-sm mb-4">Ghi lại nhật ký ngay nhé!</p>
                            <button
                                onClick={() => setShowMoodPicker(true)}
                                className="bg-[#363853] text-white px-6 py-3 rounded-2xl text-sm font-bold shadow-lg active:scale-95 transition-transform hover:bg-[#2b2d42]"
                            >
                                Check-in ngay
                            </button>
                        </div>
                        <div className="relative z-10 w-24 h-24 bg-white border-[2px] border-[#363853] rounded-[24px] flex items-center justify-center shadow-sm rotate-3 transform">
                            {/* <MoodThinking className="w-14 h-14" /> */}
                            <img src="/assets/e2.png" alt="Illus" className="relative w-[80%]" />
                        </div>

                        {/* Decor elements */}
                        <div className="absolute right-[-20px] top-[-20px] w-32 h-32 bg-white/40 rounded-full blur-2xl pointer-events-none"></div>
                        <div className="absolute left-[-10px] bottom-[-10px] w-20 h-20 bg-[#9BA0E8]/20 rounded-full blur-xl pointer-events-none"></div>
                    </div>
                )}

                <div className="mt-4"><DailyKindMessage /></div>

                <div className="-mx-6">
                    <Features />
                </div>
            </div>

            <MoodPicker
                isOpen={showMoodPicker}
                onClose={() => setShowMoodPicker(false)}
                onSave={handleSaveMood}
            />
        </>
    );
};

export default Home;

