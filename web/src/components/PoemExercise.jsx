import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Pro Max Poem Exercise Component
 * Features: Step-by-step poem writing, AI feedback, Beautiful animations, Gamification
 */
const PoemExercise = ({ onComplete, onExit }) => {
    const [step, setStep] = useState(0); // 0: intro, 1-4: writing steps, 5: result
    const [poemLines, setPoemLines] = useState(['', '', '', '']);
    const [currentLine, setCurrentLine] = useState('');
    const [hearts, setHearts] = useState(3);
    const [xpEarned, setXpEarned] = useState(0);
    const [showEncouragement, setShowEncouragement] = useState(false);
    const [encouragementText, setEncouragementText] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const poemThemes = [
        {
            title: "Hạnh phúc của em",
            icon: "🌟",
            color: "from-yellow-200 to-yellow-400",
            prompts: [
                "Hạnh phúc là gì với em?",
                "Em cảm thấy hạnh phúc khi nào?",
                "Điều gì khiến em mỉm cười?",
                "Em muốn chia sẻ niềm vui với ai?"
            ],
            placeholder: [
                "Ví dụ: Hạnh phúc là khi được...",
                "Ví dụ: Khi nắng mai tràn qua cửa sổ...",
                "Ví dụ: Tiếng cười của bạn bè bên em...",
                "Ví dụ: Em muốn nói với..."
            ]
        }
    ];

    const [selectedTheme] = useState(poemThemes[0]);

    const encouragements = [
        { text: "Tuyệt vời! ✨", emoji: "🌟", xp: 10 },
        { text: "Hay lắm em! 💖", emoji: "💝", xp: 10 },
        { text: "Cảm xúc thật đẹp! 🌈", emoji: "🎨", xp: 10 },
        { text: "Em viết rất chân thành! 🌸", emoji: "🌺", xp: 10 },
        { text: "Thật sáng tạo! ⭐", emoji: "✨", xp: 10 }
    ];

    // Sparkle particles effect
    const Sparkles = () => (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
            {[...Array(30)].map((_, i) => (
                <motion.div
                    key={i}
                    initial={{
                        x: Math.random() * window.innerWidth,
                        y: Math.random() * window.innerHeight,
                        scale: 0,
                        opacity: 1
                    }}
                    animate={{
                        scale: [0, 1, 0],
                        opacity: [0, 1, 0],
                    }}
                    transition={{
                        duration: 2,
                        delay: Math.random() * 0.5,
                        repeat: Infinity,
                        repeatDelay: Math.random() * 3
                    }}
                    className="absolute text-2xl"
                >
                    ✨
                </motion.div>
            ))}
        </div>
    );

    // Floating hearts effect
    const FloatingHearts = () => (
        <div className="fixed inset-0 pointer-events-none z-40 overflow-hidden">
            {[...Array(15)].map((_, i) => (
                <motion.div
                    key={i}
                    initial={{
                        x: Math.random() * window.innerWidth,
                        y: window.innerHeight + 50,
                        rotate: 0,
                    }}
                    animate={{
                        y: -50,
                        x: Math.random() * window.innerWidth,
                        rotate: 360,
                    }}
                    transition={{
                        duration: Math.random() * 3 + 2,
                        delay: Math.random() * 2,
                        repeat: Infinity,
                        ease: "linear"
                    }}
                    className="absolute text-3xl opacity-20"
                >
                    💖
                </motion.div>
            ))}
        </div>
    );

    const handleLineSubmit = () => {
        if (!currentLine.trim()) return;

        setIsSubmitting(true);

        // Simulate AI feedback with animation
        setTimeout(() => {
            const encouragement = encouragements[Math.floor(Math.random() * encouragements.length)];
            setEncouragementText(encouragement.text);
            setXpEarned(prev => prev + encouragement.xp);
            setShowEncouragement(true);

            // Update poem
            const newPoemLines = [...poemLines];
            newPoemLines[step - 1] = currentLine;
            setPoemLines(newPoemLines);

            setTimeout(() => {
                setShowEncouragement(false);
                setIsSubmitting(false);
                setCurrentLine('');

                if (step < 4) {
                    setStep(step + 1);
                } else {
                    setStep(5); // Show result
                }
            }, 1500);
        }, 800);
    };

    const handleSkip = () => {
        if (step < 4) {
            setStep(step + 1);
        } else {
            setStep(5);
        }
    };

    // Intro Screen
    if (step === 0) {
        return (
            <div className="flex flex-col h-full bg-gradient-to-br from-pink-100 via-purple-100 to-blue-100 relative overflow-hidden">
                <FloatingHearts />
                <Sparkles />

                {/* Header */}
                <div className="px-6 py-6 flex items-center gap-4 relative z-10">
                    <button
                        onClick={onExit}
                        className="w-10 h-10 bg-white/70 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors shadow-sm"
                    >
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2">
                            <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 flex flex-col items-center justify-center px-6 pb-20 relative z-10">
                    <motion.div
                        initial={{ scale: 0, rotate: -180 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", duration: 0.8 }}
                        className={`w-32 h-32 bg-gradient-to-br ${selectedTheme.color} rounded-full flex items-center justify-center text-6xl mb-6 shadow-2xl`}
                    >
                        {selectedTheme.icon}
                    </motion.div>

                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="text-3xl font-bold text-[#363853] mb-3 text-center"
                    >
                        {selectedTheme.title}
                    </motion.h1>

                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                        className="text-gray-600 text-center mb-8 max-w-xs"
                    >
                        Hãy viết 4 câu thơ ngắn về cảm xúc của em. Đừng lo, không có đúng sai, chỉ có sự chân thành!
                    </motion.p>

                    {/* Info cards */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5 }}
                        className="grid grid-cols-3 gap-3 mb-8 w-full max-w-sm"
                    >
                        <div className="bg-white/80 backdrop-blur rounded-2xl p-4 text-center shadow-lg">
                            <div className="text-2xl mb-1">📝</div>
                            <div className="text-xl font-bold text-[#363853]">4</div>
                            <div className="text-xs text-gray-500">Câu thơ</div>
                        </div>
                        <div className="bg-white/80 backdrop-blur rounded-2xl p-4 text-center shadow-lg">
                            <div className="text-2xl mb-1">❤️</div>
                            <div className="text-xl font-bold text-[#363853]">{hearts}</div>
                            <div className="text-xs text-gray-500">Trái tim</div>
                        </div>
                        <div className="bg-white/80 backdrop-blur rounded-2xl p-4 text-center shadow-lg">
                            <div className="text-2xl mb-1">⭐</div>
                            <div className="text-xl font-bold text-[#363853]">+40</div>
                            <div className="text-xs text-gray-500">XP</div>
                        </div>
                    </motion.div>

                    <motion.button
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.6, type: "spring" }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setStep(1)}
                        className="w-full max-w-xs py-5 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-3xl font-bold text-lg shadow-2xl shadow-purple-300/50 flex items-center justify-center gap-3"
                    >
                        <span>Bắt đầu viết</span>
                    </motion.button>
                </div>
            </div>
        );
    }

    // Writing Steps (1-4)
    if (step >= 1 && step <= 4) {
        const progress = ((step - 1) / 4) * 100;

        return (
            <div className="flex flex-col h-full bg-gradient-to-br from-pink-50 via-white to-purple-50 relative overflow-hidden">
                {showEncouragement && <Sparkles />}

                {/* Header */}
                <div className="px-6 py-4 relative z-10">
                    <div className="flex items-center gap-4 mb-4">
                        <button
                            onClick={onExit}
                            className="w-8 h-8 flex items-center justify-center text-gray-400"
                        >
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M18 6L6 18M6 6l12 12" />
                            </svg>
                        </button>

                        {/* Progress bar */}
                        <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                            <motion.div
                                initial={{ width: `${progress}%` }}
                                animate={{ width: `${(step / 4) * 100}%` }}
                                transition={{ duration: 0.5, ease: "easeOut" }}
                                className="h-full bg-gradient-to-r from-pink-400 to-purple-500 rounded-full"
                            />
                        </div>

                        {/* Hearts */}
                        <div className="flex gap-1">
                            {[...Array(3)].map((_, i) => (
                                <motion.span
                                    key={i}
                                    animate={{ scale: i < hearts ? 1 : 0.7 }}
                                    className="text-xl"
                                >
                                    {i < hearts ? '❤️' : '🖤'}
                                </motion.span>
                            ))}
                        </div>
                    </div>

                    {/* Step indicator */}
                    <div className="flex items-center justify-center gap-2">
                        {[1, 2, 3, 4].map((num) => (
                            <div
                                key={num}
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${num === step
                                        ? 'bg-gradient-to-r from-pink-500 to-purple-500 text-white scale-110 shadow-lg'
                                        : num < step
                                            ? 'bg-green-400 text-white'
                                            : 'bg-gray-200 text-gray-400'
                                    }`}
                            >
                                {num < step ? '✓' : num}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Main content */}
                <div className="flex-1 px-6 pb-6 overflow-y-auto">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={step}
                            initial={{ opacity: 0, x: 50 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -50 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-6"
                        >
                            {/* Previous lines (read-only) */}
                            {step > 1 && (
                                <div className="space-y-3">
                                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wide">Bài thơ của em</h3>
                                    {poemLines.slice(0, step - 1).map((line, idx) => (
                                        line && (
                                            <motion.div
                                                key={idx}
                                                initial={{ opacity: 0, y: 10 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ delay: idx * 0.1 }}
                                                className="bg-white/70 backdrop-blur rounded-2xl p-4 border-2 border-purple-100 shadow-sm"
                                            >
                                                <div className="flex gap-3 items-start">
                                                    <span className="text-purple-400 font-bold text-sm">{idx + 1}.</span>
                                                    <p className="text-[#363853] leading-relaxed flex-1 italic">{line}</p>
                                                    <span className="text-green-400 text-xl">✓</span>
                                                </div>
                                            </motion.div>
                                        )
                                    ))}
                                </div>
                            )}

                            {/* Current prompt */}
                            <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ delay: 0.2 }}
                                className="bg-gradient-to-br from-purple-100 to-pink-100 rounded-3xl p-6 border-2 border-purple-200 shadow-lg"
                            >
                                <div className="flex items-start gap-4 mb-4">
                                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-2xl shadow-md">
                                        💭
                                    </div>
                                    <div className="flex-1">
                                        <h2 className="text-xl font-bold text-[#363853] mb-2">
                                            {selectedTheme.prompts[step - 1]}
                                        </h2>
                                        <p className="text-sm text-gray-600">
                                            Hãy viết những gì em cảm nhận trong lòng
                                        </p>
                                    </div>
                                </div>

                                {/* Input area */}
                                <div className="bg-white rounded-2xl p-4 shadow-inner border-2 border-purple-200">
                                    <textarea
                                        value={currentLine}
                                        onChange={(e) => setCurrentLine(e.target.value)}
                                        placeholder={selectedTheme.placeholder[step - 1]}
                                        disabled={isSubmitting}
                                        className="w-full text-[#363853] text-lg leading-relaxed resize-none focus:outline-none min-h-[80px] placeholder:text-gray-300 placeholder:italic"
                                        autoFocus
                                    />
                                    <div className="flex justify-between items-center mt-2">
                                        <span className="text-xs text-gray-400">
                                            {currentLine.length} ký tự
                                        </span>
                                        {currentLine.trim() && (
                                            <motion.span
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="text-green-400"
                                            >
                                                ✓
                                            </motion.span>
                                        )}
                                    </div>
                                </div>
                            </motion.div>

                            {/* Encouragement overlay */}
                            <AnimatePresence>
                                {showEncouragement && (
                                    <motion.div
                                        initial={{ opacity: 0, scale: 0.5, y: 50 }}
                                        animate={{ opacity: 1, scale: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.5, y: -50 }}
                                        className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none"
                                    >
                                        <div className="bg-gradient-to-r from-yellow-300 to-orange-400 text-white px-8 py-6 rounded-3xl shadow-2xl text-center">
                                            <div className="text-5xl mb-2">✨</div>
                                            <div className="text-2xl font-bold">{encouragementText}</div>
                                            <div className="text-sm mt-2 opacity-90">+10 XP</div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </motion.div>
                    </AnimatePresence>
                </div>

                {/* Bottom actions */}
                <div className="p-6 bg-white/80 backdrop-blur border-t border-gray-100">
                    <div className="flex gap-3">
                        <button
                            onClick={handleSkip}
                            disabled={isSubmitting}
                            className="px-6 py-3 rounded-2xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200 transition-colors disabled:opacity-50"
                        >
                            Bỏ qua
                        </button>
                        <button
                            onClick={handleLineSubmit}
                            disabled={!currentLine.trim() || isSubmitting}
                            className={`flex-1 py-4 rounded-2xl font-bold text-lg transition-all flex items-center justify-center gap-2 ${currentLine.trim() && !isSubmitting
                                    ? 'bg-gradient-to-r from-pink-500 to-purple-500 text-white shadow-lg shadow-purple-300/50 active:scale-95'
                                    : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            {isSubmitting ? (
                                <>
                                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                                    <span>Đang kiểm tra...</span>
                                </>
                            ) : (
                                <>
                                    <span>Tiếp tục</span>
                                    <span className="text-xl">→</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // Result Screen
    if (step === 5) {
        return (
            <div className="flex flex-col h-full bg-gradient-to-br from-yellow-100 via-pink-100 to-purple-100 relative overflow-hidden">
                <Sparkles />
                <FloatingHearts />

                <div className="flex-1 flex flex-col items-center justify-center px-6 pb-20 relative z-10 overflow-y-auto">
                    {/* Trophy */}
                    <motion.div
                        initial={{ scale: 0, rotate: -180 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", duration: 1 }}
                        className="w-32 h-32 bg-gradient-to-br from-yellow-300 to-yellow-500 rounded-full flex items-center justify-center text-6xl mb-6 shadow-2xl"
                    >
                        🏆
                    </motion.div>

                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="text-3xl font-bold text-[#363853] mb-2"
                    >
                        Tuyệt vời lắm em!
                    </motion.h1>

                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                        className="text-gray-600 mb-8"
                    >
                        Bài thơ của em thật cảm động!
                    </motion.p>

                    {/* Stats */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.5 }}
                        className="flex gap-6 mb-8"
                    >
                        <div className="text-center">
                            <div className="text-3xl font-bold text-purple-500">{poemLines.filter(l => l).length}</div>
                            <div className="text-xs text-gray-500">Câu thơ</div>
                        </div>
                        <div className="text-center">
                            <div className="text-3xl font-bold text-pink-500">+{xpEarned}</div>
                            <div className="text-xs text-gray-500">XP</div>
                        </div>
                        <div className="text-center">
                            <div className="text-3xl font-bold text-red-500">{hearts}</div>
                            <div className="text-xs text-gray-500">Tim còn</div>
                        </div>
                    </motion.div>

                    {/* Poem display */}
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.6 }}
                        className="w-full max-w-md bg-white/90 backdrop-blur rounded-3xl p-8 shadow-2xl border-2 border-purple-200 mb-6"
                    >
                        <div className="text-center mb-4">
                            <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-pink-500 to-purple-500">
                                {selectedTheme.title}
                            </h2>
                        </div>
                        <div className="space-y-4">
                            {poemLines.map((line, idx) => (
                                line && (
                                    <motion.p
                                        key={idx}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: 0.7 + (idx * 0.1) }}
                                        className="text-[#363853] text-lg leading-relaxed italic text-center"
                                    >
                                        {line}
                                    </motion.p>
                                )
                            ))}
                        </div>
                        <div className="mt-6 pt-6 border-t border-gray-200 text-center">
                            <p className="text-sm text-gray-500">Tác giả</p>
                            <p className="text-lg font-bold text-[#363853]">Em yêu 💖</p>
                        </div>
                    </motion.div>

                    {/* Actions */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.9 }}
                        className="w-full max-w-md space-y-3"
                    >
                        <button
                            onClick={() => onComplete?.({ poem: poemLines, xp: xpEarned, hearts })}
                            className="w-full py-5 bg-gradient-to-r from-pink-500 to-purple-500 text-white rounded-3xl font-bold text-lg shadow-2xl shadow-purple-300/50 active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            <span>Hoàn thành</span>
                            <span className="text-2xl">🎉</span>
                        </button>
                        <button
                            onClick={() => {
                                setPoemLines(['', '', '', '']);
                                setStep(0);
                                setXpEarned(0);
                                setHearts(3);
                            }}
                            className="w-full py-4 bg-white text-purple-600 rounded-3xl font-bold shadow-lg active:scale-95 transition-all"
                        >
                            Viết bài mới
                        </button>
                    </motion.div>
                </div>
            </div>
        );
    }

    return null;
};

export default PoemExercise;
