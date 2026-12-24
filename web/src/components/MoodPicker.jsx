import React, { useState } from 'react';
import { moodOptions } from '../services/moodService';
import { motion, AnimatePresence } from 'framer-motion';
import { useBackHandler } from '../hooks/useBackHandler';

const MoodPicker = ({ isOpen, onClose, onSave }) => {
    const [surveyStep, setSurveyStep] = useState(0); // 0: Mood, 1: Survey
    const [selectedMood, setSelectedMood] = useState(null);
    const [surveyData, setSurveyData] = useState({
        reason: '',
        company: '',
        sleep: ''
    });

    const handleMoodSelect = (mood) => {
        setSelectedMood(mood);
    };

    useBackHandler(isOpen, () => (surveyStep === 1 ? setSurveyStep(0) : onClose()));

    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState(null);

    const handleFinish = async () => {
        setIsSaving(true);
        setSaveError(null);
        try {
            await onSave({
                value: selectedMood.value,
                label: selectedMood.label,
                survey: surveyData
            });
        } catch (error) {
            // Keep the answers so the student can retry
            console.error('Save mood failed:', error);
            setSaveError('Chưa lưu được cảm xúc. Bạn kiểm tra mạng rồi thử lại nhé.');
            return;
        } finally {
            setIsSaving(false);
        }
        // Reset local state after save
        setSurveyStep(0);
        setSurveyData({ reason: '', company: '', sleep: '' });
        setSelectedMood(null);
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="absolute inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-end"
                    onClick={onClose}
                >
                    <motion.div
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                        exit={{ y: "100%" }}
                        transition={{ type: "spring", damping: 25, stiffness: 300 }}
                        className="bg-white w-full h-[85%] rounded-t-[32px] p-6 flex flex-col shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-12 h-1 bg-gray-200 rounded-full mx-auto mb-6"></div>

                        {surveyStep === 0 && (
                            <>
                                <h3 className="text-xl font-bold text-[#363853] mb-8 text-center">Hôm nay bạn cảm thấy thế nào?</h3>
                                <div className="grid grid-cols-3 gap-4 mb-auto">
                                    {moodOptions.map((option) => (
                                        <button
                                            key={option.value}
                                            onClick={() => handleMoodSelect(option)}
                                            className={`flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border-2 transition-all active:scale-95 ${selectedMood?.value === option.value ? 'border-[#FF7D99] bg-[#FFE2E9]' : 'bg-[#F8F9FD] border-transparent hover:border-[#FF7D99]'}`}
                                        >
                                            {option.emoji === 'excellent' ? <img src="/assets/e9.png" alt="excellent" className="w-14 filter drop-shadow-sm" /> :
                                                option.emoji === 'happy' ? <img src="/assets/e2.png" alt="happy" className="w-14 filter drop-shadow-sm" /> :
                                                    option.emoji === 'normal' ? <img src="/assets/e8.png" alt="normal" className="w-14 filter drop-shadow-sm" /> :
                                                        option.emoji === 'sad' ? <img src="/assets/e5.png" alt="sad" className="w-14 filter drop-shadow-sm" /> :
                                                            option.emoji === 'angry' ? <img src="/assets/e7.png" alt="angry" className="w-14 filter drop-shadow-sm" /> : <option.Icon className="w-14 filter drop-shadow-sm" />}
                                            <span className="text-sm font-bold text-[#363853]">{option.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}

                        {surveyStep === 1 && (
                            <div className="flex flex-col h-full animate-slide-in">
                                <div className="flex items-center gap-3 mb-6">
                                    <button onClick={() => setSurveyStep(0)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full hover:bg-gray-200">←</button>
                                    <h3 className="text-xl font-bold text-[#363853]">Chia sẻ thêm nhé!</h3>
                                </div>

                                <div className="flex-1 overflow-y-auto space-y-6 px-1 scrollbar-hide">
                                    <div>
                                        <label className="block text-sm font-bold text-[#363853] mb-2">Điều gì làm bạn {selectedMood.label.toLowerCase()} nhất?</label>
                                        <input
                                            type="text"
                                            className="w-full p-4 bg-[#F8F9FD] rounded-xl outline-none focus:ring-2 focus:ring-[#FF7D99]/50 transition-all"
                                            placeholder="Ví dụ: Được điểm 10..."
                                            value={surveyData.reason}
                                            onChange={e => setSurveyData({ ...surveyData, reason: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-bold text-[#363853] mb-2">Hôm nay bạn chơi với ai?</label>
                                        <input
                                            type="text"
                                            className="w-full p-4 bg-[#F8F9FD] rounded-xl outline-none focus:ring-2 focus:ring-[#FF7D99]/50 transition-all"
                                            placeholder="Bạn bè, thầy cô..."
                                            value={surveyData.company}
                                            onChange={e => setSurveyData({ ...surveyData, company: e.target.value })}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-bold text-[#363853] mb-2">Đánh giá giấc ngủ tối qua?</label>
                                        <div className="flex gap-4">
                                            {['Rất ngon 😴', 'Bình thường 😐', 'Khó ngủ 😫'].map((opt) => (
                                                <button
                                                    key={opt}
                                                    onClick={() => setSurveyData({ ...surveyData, sleep: opt })}
                                                    className={`flex-1 py-3 px-2 rounded-xl text-xs font-bold border-2 transition-colors ${surveyData.sleep === opt ? 'border-[#FF7D99] bg-[#FFE2E9] text-[#FF7D99]' : 'border-transparent bg-[#F8F9FD] text-gray-500 hover:bg-gray-100'}`}
                                                >
                                                    {opt}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {saveError && (
                                    <p role="alert" className="mt-4 text-sm font-medium text-red-500 text-center">{saveError}</p>
                                )}
                                <button
                                    onClick={handleFinish}
                                    disabled={isSaving}
                                    className="mt-6 w-full py-4 bg-[#FF7D99] text-white rounded-2xl font-bold text-lg shadow-lg shadow-pink-200 active:scale-95 transition-transform hover:shadow-pink-300 disabled:opacity-60"
                                >
                                    {isSaving ? 'Đang lưu...' : 'Hoàn thành'}
                                </button>
                            </div>
                        )}

                        {surveyStep === 0 && (
                            <button
                                onClick={() => selectedMood ? setSurveyStep(1) : onClose()}
                                className={`w-full py-4 rounded-2xl font-bold mt-6 transition-all ${selectedMood ? 'bg-[#FF7D99] text-white shadow-lg shadow-pink-200 hover:shadow-pink-300' : 'bg-gray-100 text-[#363853] hover:bg-gray-200'}`}
                            >
                                {selectedMood ? 'Tiếp theo' : 'Đóng'}
                            </button>
                        )}
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default MoodPicker;
