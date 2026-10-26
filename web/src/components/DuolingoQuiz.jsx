import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Duolingo-style Quiz Component
 * Features: Hearts system, Progress bar, Animations, Sound effects simulation
 */
const DuolingoQuiz = ({ questions, onComplete, onExit }) => {
    const [currentQuestion, setCurrentQuestion] = useState(0);
    const [selectedOption, setSelectedOption] = useState(null);
    const [isChecked, setIsChecked] = useState(false);
    const [isCorrect, setIsCorrect] = useState(false);
    const [hearts, setHearts] = useState(5);
    const [score, setScore] = useState(0);
    const [showResult, setShowResult] = useState(false);
    const [streak, setStreak] = useState(0);
    const [showConfetti, setShowConfetti] = useState(false);
    const [xpEarned, setXpEarned] = useState(0);

    const currentQ = questions[currentQuestion];
    const progress = ((currentQuestion) / questions.length) * 100;

    const handleOptionSelect = (index) => {
        if (!isChecked) {
            setSelectedOption(index);
        }
    };

    const handleCheck = () => {
        if (selectedOption === null) return;

        const correct = selectedOption === currentQ.correct;
        setIsCorrect(correct);
        setIsChecked(true);

        if (correct) {
            setScore(prev => prev + 1);
            setStreak(prev => prev + 1);
            setXpEarned(prev => prev + 10 + (streak * 2)); // Bonus XP for streak
        } else {
            setHearts(prev => prev - 1);
            setStreak(0);
        }
    };

    const handleContinue = () => {
        if (hearts <= 0) {
            // Game over
            setShowResult(true);
            return;
        }

        if (currentQuestion < questions.length - 1) {
            setCurrentQuestion(prev => prev + 1);
            setSelectedOption(null);
            setIsChecked(false);
            setIsCorrect(false);
        } else {
            // Quiz completed
            setShowConfetti(true);
            setTimeout(() => {
                setShowResult(true);
            }, 1500);
        }
    };

    // Confetti particles
    const Confetti = () => (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
            {[...Array(50)].map((_, i) => (
                <motion.div
                    key={i}
                    initial={{
                        x: Math.random() * window.innerWidth,
                        y: -20,
                        rotate: 0,
                        scale: Math.random() * 0.5 + 0.5
                    }}
                    animate={{
                        y: window.innerHeight + 20,
                        rotate: Math.random() * 360,
                        x: Math.random() * window.innerWidth
                    }}
                    transition={{
                        duration: Math.random() * 2 + 1,
                        ease: "linear",
                        delay: Math.random() * 0.5
                    }}
                    className={`absolute w-3 h-3 rounded-sm ${
                        ['bg-yellow-400', 'bg-green-400', 'bg-pink-400', 'bg-blue-400', 'bg-purple-400'][Math.floor(Math.random() * 5)]
                    }`}
                />
            ))}
        </div>
    );

    // Hearts display
    const Hearts = () => (
        <div className="flex gap-1">
            {[...Array(5)].map((_, i) => (
                <motion.div
                    key={i}
                    initial={false}
                    animate={{
                        scale: i < hearts ? 1 : 0.8,
                        opacity: i < hearts ? 1 : 0.3
                    }}
                    className="text-xl"
                >
                    {i < hearts ? '❤️' : '🖤'}
                </motion.div>
            ))}
        </div>
    );

    // Game Over screen
    if (showResult && hearts <= 0) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col h-full items-center justify-center text-center p-6"
            >
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", delay: 0.2 }}
                    className="w-32 h-32 bg-red-100 rounded-full flex items-center justify-center text-6xl mb-6"
                >
                    💔
                </motion.div>
                <h2 className="text-2xl font-bold text-[#363853] mb-2">Hết tim rồi!</h2>
                <p className="text-gray-500 mb-6">
                    Bạn đã trả lời đúng {score}/{questions.length} câu
                </p>
                <div className="flex gap-3 w-full max-w-xs">
                    <button
                        onClick={() => {
                            setCurrentQuestion(0);
                            setSelectedOption(null);
                            setIsChecked(false);
                            setHearts(5);
                            setScore(0);
                            setStreak(0);
                            setXpEarned(0);
                            setShowResult(false);
                        }}
                        className="flex-1 py-4 bg-[#58CC02] text-white rounded-2xl font-bold shadow-[0_4px_0_#46a302] active:shadow-none active:translate-y-1 transition-all"
                    >
                        Thử lại
                    </button>
                    <button
                        onClick={onExit}
                        className="flex-1 py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold"
                    >
                        Thoát
                    </button>
                </div>
            </motion.div>
        );
    }

    // Success result screen
    if (showResult) {
        return (
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col h-full items-center justify-center text-center p-6"
            >
                {showConfetti && <Confetti />}

                <motion.div
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", delay: 0.2 }}
                    className="w-32 h-32 bg-gradient-to-br from-yellow-300 to-yellow-500 rounded-full flex items-center justify-center text-6xl mb-6 shadow-lg"
                >
                    🏆
                </motion.div>

                <motion.h2
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="text-3xl font-bold text-[#363853] mb-2"
                >
                    Tuyệt vời!
                </motion.h2>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="flex gap-6 my-6"
                >
                    <div className="text-center">
                        <div className="text-3xl font-bold text-[#58CC02]">{score}</div>
                        <div className="text-xs text-gray-500">Câu đúng</div>
                    </div>
                    <div className="text-center">
                        <div className="text-3xl font-bold text-[#FF9600]">+{xpEarned}</div>
                        <div className="text-xs text-gray-500">XP</div>
                    </div>
                    <div className="text-center">
                        <div className="text-3xl font-bold text-red-500">{hearts}</div>
                        <div className="text-xs text-gray-500">Tim còn</div>
                    </div>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    className="w-full max-w-xs space-y-3"
                >
                    <button
                        onClick={() => onComplete?.({ score, xpEarned, hearts })}
                        className="w-full py-4 bg-[#58CC02] text-white rounded-2xl font-bold text-lg shadow-[0_4px_0_#46a302] active:shadow-none active:translate-y-1 transition-all"
                    >
                        Tiếp tục
                    </button>
                </motion.div>
            </motion.div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-white">
            {/* Header */}
            <div className="px-4 py-3 flex items-center gap-4">
                <button
                    onClick={onExit}
                    className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-600"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                </button>

                {/* Progress bar */}
                <div className="flex-1 h-4 bg-gray-200 rounded-full overflow-hidden">
                    <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                        transition={{ duration: 0.3 }}
                        className="h-full bg-[#58CC02] rounded-full"
                    />
                </div>

                <Hearts />
            </div>

            {/* Question area */}
            <div className="flex-1 px-6 py-4 overflow-y-auto">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={currentQuestion}
                        initial={{ opacity: 0, x: 50 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -50 }}
                        transition={{ duration: 0.3 }}
                    >
                        {/* Question header */}
                        <div className="mb-6">
                            <h2 className="text-2xl font-bold text-[#363853] leading-relaxed">
                                {currentQ.q}
                            </h2>
                        </div>

                        {/* Options */}
                        <div className="space-y-3">
                            {currentQ.a.map((answer, index) => {
                                let buttonStyle = "border-2 border-gray-200 bg-white text-[#363853]";
                                let shadowStyle = "shadow-[0_2px_0_#e5e5e5]";

                                if (isChecked) {
                                    if (index === currentQ.correct) {
                                        buttonStyle = "border-2 border-[#58CC02] bg-[#d7ffb8] text-[#58CC02]";
                                        shadowStyle = "shadow-[0_2px_0_#46a302]";
                                    } else if (index === selectedOption && !isCorrect) {
                                        buttonStyle = "border-2 border-[#FF4B4B] bg-[#ffdfe0] text-[#FF4B4B]";
                                        shadowStyle = "shadow-[0_2px_0_#ea2b2b]";
                                    } else {
                                        buttonStyle = "border-2 border-gray-100 bg-gray-50 text-gray-400";
                                        shadowStyle = "";
                                    }
                                } else if (selectedOption === index) {
                                    buttonStyle = "border-2 border-[#84D8FF] bg-[#DDF4FF] text-[#1CB0F6]";
                                    shadowStyle = "shadow-[0_2px_0_#1cb0f6]";
                                }

                                return (
                                    <motion.button
                                        key={index}
                                        onClick={() => handleOptionSelect(index)}
                                        disabled={isChecked}
                                        whileTap={!isChecked ? { scale: 0.98 } : {}}
                                        className={`w-full p-4 rounded-xl font-bold text-left transition-all ${buttonStyle} ${shadowStyle} active:shadow-none active:translate-y-[2px] flex items-center gap-3`}
                                    >
                                        <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${
                                            selectedOption === index && !isChecked
                                                ? 'bg-[#1CB0F6] text-white'
                                                : isChecked && index === currentQ.correct
                                                    ? 'bg-[#58CC02] text-white'
                                                    : isChecked && index === selectedOption
                                                        ? 'bg-[#FF4B4B] text-white'
                                                        : 'bg-gray-100 text-gray-500'
                                        }`}>
                                            {index + 1}
                                        </span>
                                        <span className="flex-1">{answer}</span>

                                        {isChecked && index === currentQ.correct && (
                                            <motion.span
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="text-[#58CC02] text-xl"
                                            >
                                                ✓
                                            </motion.span>
                                        )}
                                        {isChecked && index === selectedOption && !isCorrect && (
                                            <motion.span
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="text-[#FF4B4B] text-xl"
                                            >
                                                ✗
                                            </motion.span>
                                        )}
                                    </motion.button>
                                );
                            })}
                        </div>
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Bottom action area */}
            <AnimatePresence>
                {isChecked && (
                    <motion.div
                        initial={{ y: 100 }}
                        animate={{ y: 0 }}
                        exit={{ y: 100 }}
                        className={`p-4 ${isCorrect ? 'bg-[#d7ffb8]' : 'bg-[#ffdfe0]'}`}
                    >
                        <div className="flex items-start gap-3 mb-4">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xl ${
                                isCorrect ? 'bg-[#58CC02]' : 'bg-[#FF4B4B]'
                            }`}>
                                {isCorrect ? '✓' : '✗'}
                            </div>
                            <div className="flex-1">
                                <h3 className={`font-bold text-lg ${isCorrect ? 'text-[#58CC02]' : 'text-[#FF4B4B]'}`}>
                                    {isCorrect ? 'Chính xác!' : 'Chưa đúng rồi!'}
                                </h3>
                                <p className={`text-sm mt-1 ${isCorrect ? 'text-[#58CC02]/80' : 'text-[#FF4B4B]/80'}`}>
                                    {currentQ.explain}
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={handleContinue}
                            className={`w-full py-4 rounded-2xl font-bold text-white text-lg transition-all ${
                                isCorrect
                                    ? 'bg-[#58CC02] shadow-[0_4px_0_#46a302]'
                                    : 'bg-[#FF4B4B] shadow-[0_4px_0_#ea2b2b]'
                            } active:shadow-none active:translate-y-1`}
                        >
                            Tiếp tục
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Check button (when not checked) */}
            {!isChecked && (
                <div className="p-4 bg-white border-t border-gray-100">
                    <button
                        onClick={handleCheck}
                        disabled={selectedOption === null}
                        className={`w-full py-4 rounded-2xl font-bold text-lg transition-all ${
                            selectedOption !== null
                                ? 'bg-[#58CC02] text-white shadow-[0_4px_0_#46a302] active:shadow-none active:translate-y-1'
                                : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                        }`}
                    >
                        Kiểm tra
                    </button>
                </div>
            )}
        </div>
    );
};

export default DuolingoQuiz;
