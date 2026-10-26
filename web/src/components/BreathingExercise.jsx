import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Breathing Exercise Component
 * Interactive 4-7-8 breathing exercise with animation
 * 
 * Technique:
 * - Breathe IN for 4 seconds
 * - HOLD for 7 seconds
 * - Breathe OUT for 8 seconds
 */
const BreathingExercise = ({ onComplete, onClose }) => {
    const [phase, setPhase] = useState('ready'); // ready, inhale, hold, exhale, complete
    const [cycles, setCycles] = useState(0);
    const [timeLeft, setTimeLeft] = useState(0);
    const [totalCycles] = useState(3); // 3 cycles for demo
    const timerRef = useRef(null);

    const phases = {
        inhale: { duration: 4, text: 'Hít vào...', color: 'from-[#6EE7B7] to-[#34D399]', scale: 1.3 },
        hold: { duration: 7, text: 'Giữ hơi...', color: 'from-[#93C5FD] to-[#3B82F6]', scale: 1.3 },
        exhale: { duration: 8, text: 'Thở ra...', color: 'from-[#FCD34D] to-[#F59E0B]', scale: 1 },
    };

    useEffect(() => {
        if (phase === 'ready' || phase === 'complete') return;

        const currentPhase = phases[phase];
        setTimeLeft(currentPhase.duration);

        timerRef.current = setInterval(() => {
            setTimeLeft(prev => {
                if (prev <= 1) {
                    clearInterval(timerRef.current);
                    nextPhase();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timerRef.current);
    }, [phase, cycles]);

    const nextPhase = () => {
        if (phase === 'inhale') {
            setPhase('hold');
        } else if (phase === 'hold') {
            setPhase('exhale');
        } else if (phase === 'exhale') {
            if (cycles + 1 >= totalCycles) {
                setPhase('complete');
                if (onComplete) onComplete({ cycles: cycles + 1, duration: (4 + 7 + 8) * (cycles + 1) });
            } else {
                setCycles(c => c + 1);
                setPhase('inhale');
            }
        }
    };

    const startExercise = () => {
        setCycles(0);
        setPhase('inhale');
    };

    const stopExercise = () => {
        clearInterval(timerRef.current);
        setPhase('ready');
        setCycles(0);
    };

    const getCurrentPhaseData = () => {
        if (phase === 'ready' || phase === 'complete') return null;
        return phases[phase];
    };

    const currentPhaseData = getCurrentPhaseData();

    return (
        <div className="fixed inset-0 bg-gradient-to-b from-[#1E3A5F] to-[#0F172A] z-50 flex flex-col">
            {/* Header */}
            <div className="p-6 flex items-center justify-between">
                <button
                    onClick={() => {
                        stopExercise();
                        if (onClose) onClose();
                    }}
                    className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 18l-6-6 6-6" />
                    </svg>
                </button>
                <h1 className="text-white font-bold text-lg">Bài tập thở</h1>
                <div className="w-10"></div>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex flex-col items-center justify-center px-6">
                <AnimatePresence mode="wait">
                    {phase === 'ready' && (
                        <motion.div
                            key="ready"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -20 }}
                            className="text-center"
                        >
                            <div className="w-40 h-40 mx-auto mb-8 rounded-full bg-gradient-to-br from-[#6EE7B7] to-[#34D399] flex items-center justify-center shadow-[0_0_60px_rgba(110,231,183,0.4)]">
                                <span className="text-6xl">🧘</span>
                            </div>
                            <h2 className="text-white text-2xl font-bold mb-2">Kỹ thuật 4-7-8</h2>
                            <p className="text-white/60 mb-8 max-w-xs mx-auto">
                                Hít vào 4 giây, giữ 7 giây, thở ra 8 giây. Giúp bạn thư giãn và giảm stress.
                            </p>
                            <button
                                onClick={startExercise}
                                className="px-8 py-4 bg-gradient-to-r from-[#6EE7B7] to-[#34D399] text-[#065F46] rounded-2xl font-bold text-lg shadow-[0_10px_40px_rgba(110,231,183,0.3)] active:scale-95 transition-transform"
                            >
                                Bắt đầu 🌬️
                            </button>
                        </motion.div>
                    )}

                    {currentPhaseData && (
                        <motion.div
                            key="exercise"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="text-center"
                        >
                            {/* Breathing Circle */}
                            <motion.div
                                animate={{ scale: currentPhaseData.scale }}
                                transition={{ duration: phases[phase].duration, ease: "easeInOut" }}
                                className={`w-48 h-48 mx-auto mb-8 rounded-full bg-gradient-to-br ${currentPhaseData.color} flex items-center justify-center shadow-[0_0_80px_rgba(110,231,183,0.5)]`}
                            >
                                <span className="text-white text-5xl font-bold">{timeLeft}</span>
                            </motion.div>

                            {/* Phase Text */}
                            <motion.p
                                key={phase}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="text-white text-2xl font-medium mb-4"
                            >
                                {currentPhaseData.text}
                            </motion.p>

                            {/* Progress */}
                            <p className="text-white/50 text-sm">
                                Vòng {cycles + 1} / {totalCycles}
                            </p>

                            {/* Stop Button */}
                            <button
                                onClick={stopExercise}
                                className="mt-8 px-6 py-2 bg-white/10 text-white/70 rounded-full text-sm"
                            >
                                Dừng lại
                            </button>
                        </motion.div>
                    )}

                    {phase === 'complete' && (
                        <motion.div
                            key="complete"
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="text-center"
                        >
                            <motion.div
                                animate={{ scale: [1, 1.1, 1] }}
                                transition={{ duration: 0.5 }}
                                className="w-40 h-40 mx-auto mb-8 rounded-full bg-gradient-to-br from-[#FCD34D] to-[#F59E0B] flex items-center justify-center shadow-[0_0_60px_rgba(252,211,77,0.4)]"
                            >
                                <span className="text-6xl">🏆</span>
                            </motion.div>
                            <h2 className="text-white text-2xl font-bold mb-2">Tuyệt vời!</h2>
                            <p className="text-white/60 mb-2">Bạn đã hoàn thành {totalCycles} vòng thở</p>
                            <p className="text-[#6EE7B7] font-bold mb-8">+{totalCycles * 5} điểm thưởng ⭐</p>

                            <div className="flex gap-3 px-4">
                                <button
                                    onClick={startExercise}
                                    className="flex-1 py-4 bg-white/10 text-white rounded-2xl font-bold"
                                >
                                    Làm lại
                                </button>
                                <button
                                    onClick={() => {
                                        if (onClose) onClose();
                                    }}
                                    className="flex-1 py-4 bg-gradient-to-r from-[#6EE7B7] to-[#34D399] text-[#065F46] rounded-2xl font-bold shadow-lg"
                                >
                                    Hoàn thành
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Bottom decoration */}
            <div className="h-20 relative overflow-hidden">
                <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#6EE7B7]/10 to-transparent"></div>
            </div>
        </div>
    );
};

export default BreathingExercise;
