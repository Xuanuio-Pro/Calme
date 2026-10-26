import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Manual Breathing Exercise Component
 * Clean, minimal design with user-controlled breathing
 *
 * - Press and hold: Circle grows (inhale)
 * - Release: Circle shrinks (exhale)
 */
const ManualBreathingExercise = ({ onComplete, onClose }) => {
    const [isHolding, setIsHolding] = useState(false);
    const [phase, setPhase] = useState('ready'); // ready, breathing, complete
    const [breathCount, setBreathCount] = useState(0);
    const [currentScale, setCurrentScale] = useState(1);
    const [showInhaleComplete, setShowInhaleComplete] = useState(false);

    const animationRef = useRef(null);
    const startTimeRef = useRef(null);
    const hasCompletedBreath = useRef(false);

    const minScale = 0.6;
    const maxScale = 1.15;
    const inhaleSpeed = 0.008;
    const exhaleSpeed = 0.012;
    const targetBreaths = 5;

    const animate = useCallback((timestamp) => {
        if (!startTimeRef.current) {
            startTimeRef.current = timestamp;
        }

        const elapsed = (timestamp - startTimeRef.current) / 1000;
        startTimeRef.current = timestamp;

        setCurrentScale(prev => {
            if (isHolding) {
                // Inhaling - grow the circle
                const newScale = prev + inhaleSpeed * elapsed * 60;
                if (newScale >= maxScale) {
                    setShowInhaleComplete(true);
                    hasCompletedBreath.current = true;
                    return maxScale;
                }
                return Math.min(newScale, maxScale);
            } else if (phase === 'breathing') {
                // Exhaling - shrink the circle
                const newScale = prev - exhaleSpeed * elapsed * 60;
                if (newScale <= minScale) {
                    return minScale;
                }
                return Math.max(newScale, minScale);
            }
            return prev;
        });

        animationRef.current = requestAnimationFrame(animate);
    }, [isHolding, phase]);

    const startBreathing = () => {
        setPhase('breathing');
        setBreathCount(0);
        setCurrentScale(minScale);
        hasCompletedBreath.current = false;
    };

    const handlePressStart = (e) => {
        e.preventDefault();
        if (phase !== 'breathing') return;

        setIsHolding(true);
        setShowInhaleComplete(false);
        hasCompletedBreath.current = false;
        startTimeRef.current = null;
        animationRef.current = requestAnimationFrame(animate);
    };

    const handlePressEnd = (e) => {
        e.preventDefault();
        if (!isHolding) return;

        setIsHolding(false);
        setShowInhaleComplete(false);

        // Only count as breath if user held long enough (scale increased significantly)
        if (hasCompletedBreath.current || currentScale > minScale + 0.3) {
            setBreathCount(prev => {
                const newCount = prev + 1;
                if (newCount >= targetBreaths) {
                    setTimeout(() => {
                        setPhase('complete');
                        if (onComplete) {
                            onComplete({ breaths: newCount });
                        }
                    }, 800);
                }
                return newCount;
            });
        }

        hasCompletedBreath.current = false;

        // Continue animation for exhale
        startTimeRef.current = null;
        if (animationRef.current) {
            cancelAnimationFrame(animationRef.current);
        }
        animationRef.current = requestAnimationFrame(animate);
    };

    const stopExercise = () => {
        if (animationRef.current) {
            cancelAnimationFrame(animationRef.current);
        }
        setPhase('ready');
        setBreathCount(0);
        setCurrentScale(minScale);
        setIsHolding(false);
    };

    // Cleanup animation on unmount
    React.useEffect(() => {
        return () => {
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, []);

    // Stop animation when phase changes to complete
    React.useEffect(() => {
        if (phase === 'complete' && animationRef.current) {
            cancelAnimationFrame(animationRef.current);
        }
    }, [phase]);

    const getPhaseText = () => {
        if (isHolding) {
            return showInhaleComplete ? 'Đầy rồi!' : 'Hít vào...';
        }
        if (currentScale > minScale + 0.1) {
            return 'Thở ra...';
        }
        return 'Sẵn sàng';
    };

    const getInstructionText = () => {
        if (isHolding) {
            return showInhaleComplete ? 'Thả ra để thở ra...' : 'Hít vào thật sâu...';
        }
        if (currentScale > minScale + 0.1) {
            return 'Thở ra từ từ...';
        }
        return 'Nhấn giữ để bắt đầu hít vào';
    };

    const progress = (breathCount / targetBreaths) * 100;

    // Circle size calculation
    const baseSize = 280;
    const circleSize = baseSize * currentScale;

    return (
        <div className="fixed inset-0 bg-gradient-to-b from-[#2D3A4F] to-[#1A2332] z-50 flex flex-col">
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
                <h1 className="text-white font-bold text-xl">Bài tập thở</h1>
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
                            {/* Static circle for ready state */}
                            <div className="relative mb-8">
                                <div
                                    className="rounded-full bg-gradient-to-br from-[#FFB347] to-[#FFCC33] flex items-center justify-center mx-auto"
                                    style={{
                                        width: 200,
                                        height: 200,
                                        boxShadow: '0 0 80px rgba(255, 179, 71, 0.4), 0 20px 60px rgba(0,0,0,0.3)'
                                    }}
                                >
                                    <span className="text-6xl">🌬️</span>
                                </div>
                            </div>

                            <h2 className="text-white text-2xl font-bold mb-2">Thở theo nhịp của bạn</h2>
                            <p className="text-white/60 mb-8 max-w-xs mx-auto">
                                Nhấn giữ để hít vào, thả ra để thở ra. Hoàn thành {targetBreaths} nhịp thở.
                            </p>
                            <button
                                onClick={startBreathing}
                                className="px-10 py-4 bg-gradient-to-r from-[#FFB347] to-[#FFCC33] text-[#5D4E37] rounded-2xl font-bold text-lg shadow-[0_10px_40px_rgba(255,179,71,0.3)] active:scale-95 transition-transform"
                            >
                                Bắt đầu
                            </button>
                        </motion.div>
                    )}

                    {phase === 'breathing' && (
                        <motion.div
                            key="breathing"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="text-center w-full flex flex-col items-center"
                        >
                            {/* Progress bar */}
                            <div className="w-full max-w-xs mb-6">
                                <div className="flex justify-between text-white/50 text-sm mb-2">
                                    <span>Nhịp thở</span>
                                    <span>{breathCount}/{targetBreaths}</span>
                                </div>
                                <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                                    <motion.div
                                        className="h-full bg-white/40 rounded-full"
                                        animate={{ width: `${progress}%` }}
                                        transition={{ duration: 0.3 }}
                                    />
                                </div>
                            </div>

                            {/* Breathing Circle Container */}
                            <div
                                className="relative flex items-center justify-center"
                                style={{
                                    width: baseSize * maxScale + 40,
                                    height: baseSize * maxScale + 40
                                }}
                            >
                                {/* Shadow/Glow behind circle */}
                                <div
                                    className="absolute rounded-full bg-[#FFB347]/20 blur-3xl transition-all duration-300"
                                    style={{
                                        width: circleSize + 60,
                                        height: circleSize + 60,
                                    }}
                                />

                                {/* Main breathing circle */}
                                <motion.div
                                    className="rounded-full bg-gradient-to-br from-[#FFB347] to-[#F5A623] flex flex-col items-center justify-center relative"
                                    animate={{
                                        width: circleSize,
                                        height: circleSize,
                                    }}
                                    transition={{
                                        type: "spring",
                                        stiffness: 100,
                                        damping: 20
                                    }}
                                    style={{
                                        boxShadow: `0 0 ${60 + (currentScale - minScale) * 40}px rgba(255, 179, 71, ${0.3 + (currentScale - minScale) * 0.3}), 0 20px 60px rgba(0,0,0,0.3)`
                                    }}
                                >
                                    {/* Icon */}
                                    <motion.span
                                        className="text-5xl mb-2"
                                        animate={{
                                            scale: isHolding ? [1, 1.1, 1] : 1,
                                            rotate: isHolding ? 0 : [0, -5, 5, 0]
                                        }}
                                        transition={{
                                            duration: isHolding ? 1 : 2,
                                            repeat: Infinity,
                                            ease: "easeInOut"
                                        }}
                                    >
                                        💨
                                    </motion.span>

                                    {/* Phase text inside circle */}
                                    <span className="text-white text-2xl font-semibold">
                                        {getPhaseText()}
                                    </span>
                                </motion.div>
                            </div>

                            {/* Instruction text below circle */}
                            <motion.p
                                className="text-[#FFB347] text-lg font-medium mt-6"
                                animate={{ opacity: [0.7, 1, 0.7] }}
                                transition={{ duration: 2, repeat: Infinity }}
                            >
                                {getInstructionText()}
                            </motion.p>

                            {/* Bottom buttons */}
                            <div className="flex items-center gap-4 mt-10">
                                {/* Hold Button */}
                                <motion.button
                                    onMouseDown={handlePressStart}
                                    onMouseUp={handlePressEnd}
                                    onMouseLeave={handlePressEnd}
                                    onTouchStart={handlePressStart}
                                    onTouchEnd={handlePressEnd}
                                    whileTap={{ scale: 0.95 }}
                                    className={`w-28 h-28 rounded-full font-bold text-base transition-all duration-200 select-none flex flex-col items-center justify-center ${
                                        isHolding
                                            ? 'bg-gradient-to-br from-[#5BCFB5] to-[#3BB896] text-white shadow-[0_0_30px_rgba(91,207,181,0.5)]'
                                            : 'bg-[#3D4A5C] text-white/80 hover:bg-[#4A5868]'
                                    }`}
                                >
                                    <span className="text-2xl mb-1">{isHolding ? '🫁' : '👆'}</span>
                                    <span className="text-sm">{isHolding ? 'Giữ...' : 'Nhấn giữ'}</span>
                                </motion.button>

                                {/* Stop Button */}
                                <button
                                    onClick={stopExercise}
                                    className="px-6 py-3 bg-white/10 text-white/70 rounded-full text-sm font-medium hover:bg-white/20 transition-colors"
                                >
                                    Dừng lại
                                </button>
                            </div>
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
                                animate={{ scale: [1, 1.05, 1] }}
                                transition={{ duration: 0.6 }}
                                className="w-48 h-48 mx-auto mb-8 rounded-full bg-gradient-to-br from-[#FFB347] to-[#F5A623] flex items-center justify-center"
                                style={{
                                    boxShadow: '0 0 80px rgba(255, 179, 71, 0.5), 0 20px 60px rgba(0,0,0,0.3)'
                                }}
                            >
                                <span className="text-6xl">🏆</span>
                            </motion.div>
                            <h2 className="text-white text-2xl font-bold mb-2">Tuyệt vời!</h2>
                            <p className="text-white/60 mb-2">Bạn đã hoàn thành {breathCount} nhịp thở</p>
                            <p className="text-[#5BCFB5] font-bold mb-8">Cảm thấy thư giãn hơn rồi phải không?</p>

                            <div className="flex gap-4 justify-center">
                                <button
                                    onClick={() => {
                                        setPhase('breathing');
                                        setBreathCount(0);
                                        setCurrentScale(minScale);
                                    }}
                                    className="px-8 py-4 bg-white/10 text-white rounded-2xl font-bold hover:bg-white/20 transition-colors"
                                >
                                    Làm lại
                                </button>
                                <button
                                    onClick={() => {
                                        if (onClose) onClose();
                                    }}
                                    className="px-8 py-4 bg-gradient-to-r from-[#FFB347] to-[#FFCC33] text-[#5D4E37] rounded-2xl font-bold shadow-lg"
                                >
                                    Hoàn thành
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default ManualBreathingExercise;
