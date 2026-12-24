import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useBackHandler } from '../hooks/useBackHandler';
import { getLevelMap, getLevelDetail, submitQuiz, getProgress } from '../services/quizService';

// ==========================================
// STAR COMPONENT
// ==========================================
const Stars = ({ count, max = 3, size = 20 }) => (
    <div className="flex gap-0.5">
        {[...Array(max)].map((_, i) => (
            <svg key={i} width={size} height={size} viewBox="0 0 24 24"
                fill={i < count ? '#FFD700' : '#E5E7EB'} stroke={i < count ? '#F59E0B' : '#D1D5DB'}
                strokeWidth="1.5">
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
        ))}
    </div>
);

// ==========================================
// LEVEL NODE
// ==========================================
const LevelNode = ({ level, index, onPlay, isLoading }) => {
    const isLocked = !level.is_unlocked;
    const hasStars = level.stars > 0;
    const xOffset = Math.sin(index * 0.8) * 60;

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.05, type: 'spring', stiffness: 200 }}
            className="flex flex-col items-center relative"
            style={{ marginLeft: xOffset }}
        >
            {index > 0 && (
                <div className="absolute -top-8 left-1/2 -translate-x-1/2 w-1 h-8 bg-gradient-to-b from-transparent to-gray-200 rounded-full" />
            )}
            <button
                onClick={() => !isLocked && !isLoading && onPlay(level)}
                disabled={isLocked || isLoading}
                className={`
                    relative w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold border-b-8 border-[#9BA0E8]
                    transition-all duration-300 shadow-lg mb-2
                    ${isLocked
                        ? 'bg-gray-200 text-gray-400 cursor-not-allowed shadow-none'
                        : hasStars
                            ? 'bg-gradient-to-br from-[#FFD770] to-[#FFA726] text-white shadow-[0_4px_20px_rgba(255,167,38,0.4)] hover:scale-110 active:scale-95'
                            : 'bg-gradient-to-br from-[#8FBFFF] to-[#5B9CF5] text-white shadow-[0_4px_20px_rgba(91,156,245,0.4)] hover:scale-110 active:scale-95'
                    }
                `}
            >
                {/* BUG-014 fix: spinner khi level đang load */}
                {isLoading ? (
                    <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : isLocked ? (
                    // <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="size-6">
                    //     <path fill-rule="evenodd" d="M12 1.5a5.25 5.25 0 0 0-5.25 5.25v3a3 3 0 0 0-3 3v6.75a3 3 0 0 0 3 3h10.5a3 3 0 0 0 3-3v-6.75a3 3 0 0 0-3-3v-3c0-2.9-2.35-5.25-5.25-5.25Zm3.75 8.25v-3a3.75 3.75 0 1 0-7.5 0v3h7.5Z" clip-rule="evenodd" />
                    // </svg>
                    <img src="/assets/padlock_2061826.png" alt="lock" className='w-8' />

                ) : level.set_number}
                {!isLocked && !hasStars && !isLoading && (
                    <span className="absolute inset-0 rounded-full bg-blue-400 animate-ping opacity-20" />
                )}
            </button>
            {!isLocked && <Stars count={level.stars} size={22} />}
            <span className={`text-sm mt-1 max-w-[100px] text-center leading-tight font-semibold
                ${isLocked ? 'text-gray-600' : 'text-[#363853]/80'}`}>
                {level.set_title}
            </span>
        </motion.div>
    );
};

// ==========================================
// FILL BLANK (click-to-fill)
// ==========================================
const FillBlankQuestion = ({ question, onAnswer, isChecked, correctAnswers }) => {
    const [filledSlots, setFilledSlots] = useState([]);
    const [usedIndices, setUsedIndices] = useState(new Set());
    const wordBank = question.interaction?.word_bank || [];
    const template = question.interaction?.sentence_template || question.prompt;

    const blanks = (template.match(/\[[^\]]+\]/g) || []);

    const handleAddWord = (word, bankIdx) => {
        if (isChecked || usedIndices.has(bankIdx)) return;
        if (filledSlots.length >= blanks.length) return;
        const next = [...filledSlots, word];
        setFilledSlots(next);
        setUsedIndices(prev => new Set([...prev, bankIdx]));
        onAnswer(next);
    };

    const handleRemoveSlot = (slotIdx) => {
        if (isChecked) return;
        const removedWord = filledSlots[slotIdx];
        // Find which bank index was used for this slot
        const newFilled = filledSlots.filter((_, i) => i !== slotIdx);
        setFilledSlots(newFilled);
        setUsedIndices(prev => {
            const next = new Set(prev);
            // Remove one usage of removedWord
            for (const idx of next) {
                if (wordBank[idx] === removedWord) { next.delete(idx); break; }
            }
            return next;
        });
        onAnswer(newFilled);
    };

    const renderTemplate = () => {
        let slotIdx = 0;
        const parts = template.split(/(\[[^\]]+\])/g);
        return (
            <p className="text-[#363853] leading-loose text-base font-medium flex flex-wrap items-center gap-1">
                {parts.map((part, i) => {
                    if (/^\[[^\]]+\]$/.test(part)) {
                        const idx = slotIdx++;
                        const filled = filledSlots[idx];
                        const correctWord = correctAnswers ? correctAnswers[idx] : null;
                        const isCorrect = isChecked && filled && correctWord &&
                            filled.toLowerCase().trim() === correctWord.toLowerCase().trim();
                        const isWrong = isChecked && filled && !isCorrect;
                        return (
                            <button
                                key={i}
                                onClick={() => handleRemoveSlot(idx)}
                                disabled={isChecked}
                                className={`
                                    inline-flex items-center gap-1 min-w-[80px] px-3 py-1 rounded-xl
                                    font-bold text-sm border-2 border-dashed transition-all
                                    ${filled
                                        ? isCorrect
                                            ? 'bg-green-100 border-green-400 text-green-700'
                                            : isWrong
                                                ? 'bg-red-100 border-red-400 text-red-700'
                                                : 'bg-[#EBE9FF] border-[#9BA0E8] text-[#9BA0E8]'
                                        : 'bg-gray-50 border-gray-300 text-gray-300'}
                                `}
                            >
                                {filled || '___'}
                                {isWrong && correctWord && (
                                    <span className="text-green-600 text-xs">→{correctWord}</span>
                                )}
                                {isCorrect && <span>✓</span>}
                            </button>
                        );
                    }
                    return <span key={i}>{part}</span>;
                })}
            </p>
        );
    };

    return (
        <div className="space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                {renderTemplate()}
            </div>
            <div className="flex flex-wrap gap-2">
                {wordBank.map((word, i) => {
                    const used = usedIndices.has(i);
                    return (
                        <button
                            key={i}
                            onClick={() => handleAddWord(word, i)}
                            disabled={used || isChecked}
                            className={`
                                px-4 py-2 rounded-xl font-bold text-sm border-2 transition-all active:scale-95
                                ${used
                                    ? 'bg-gray-100 border-gray-200 text-gray-300 cursor-not-allowed'
                                    : 'bg-white border-gray-200 text-[#363853] hover:border-[#9BA0E8] hover:bg-[#EBE9FF]'}
                            `}
                        >
                            {word}
                        </button>
                    );
                })}
            </div>
            {filledSlots.length > 0 && !isChecked && (
                <button
                    onClick={() => { setFilledSlots([]); setUsedIndices(new Set()); onAnswer([]); }}
                    className="text-xs text-gray-400 underline mt-1"
                >
                    Xóa tất cả
                </button>
            )}
        </div>
    );
};

// ==========================================
// MATCHING (click to pair)
// ==========================================
const MatchingQuestion = ({ question, onAnswer, isChecked, correctPairs }) => {
    const leftItems = question.interaction?.left_items || [];
    const rightItems = question.interaction?.right_items || [];
    const [matches, setMatches] = useState({}); // leftIdx -> rightIdx
    const [selectedLeft, setSelectedLeft] = useState(null);

    const handleLeftClick = (idx) => {
        if (isChecked) return;
        setSelectedLeft(prev => prev === idx ? null : idx);
    };

    const handleRightClick = (rightIdx) => {
        if (isChecked) return;
        if (selectedLeft === null) return;
        const newMatches = { ...matches };
        // Remove old match for this right
        Object.keys(newMatches).forEach(k => {
            if (newMatches[k] === rightIdx) delete newMatches[k];
        });
        // Remove old match for this left if switching
        newMatches[selectedLeft] = rightIdx;
        setMatches(newMatches);
        setSelectedLeft(null);
        const answerArr = Object.entries(newMatches).map(([l, r]) => ({
            left: leftItems[parseInt(l)],
            right: rightItems[parseInt(r)],
        }));
        onAnswer(answerArr);
    };

    const removeMatch = (leftIdx) => {
        if (isChecked) return;
        const newMatches = { ...matches };
        delete newMatches[leftIdx];
        setMatches(newMatches);
        const answerArr = Object.entries(newMatches).map(([l, r]) => ({
            left: leftItems[parseInt(l)],
            right: rightItems[parseInt(r)],
        }));
        onAnswer(answerArr);
    };

    const getPairCorrectness = (leftIdx, rightIdx) => {
        if (!correctPairs) return null;
        const left = leftItems[leftIdx];
        const right = rightItems[rightIdx];
        return correctPairs.some(p =>
            p.left?.toLowerCase() === left?.toLowerCase() &&
            p.right?.toLowerCase() === right?.toLowerCase()
        );
    };

    const usedRights = new Set(Object.values(matches));

    return (
        <div className="space-y-3">
            <p className="text-xs text-center text-gray-400 font-medium">
                Chọn bên trái → Chọn bên phải để ghép đôi
            </p>
            <div className="grid grid-cols-2 gap-3">
                {/* LEFT */}
                <div className="space-y-2">
                    {leftItems.map((item, i) => {
                        const matchedRightIdx = matches[i];
                        const matchedRight = matchedRightIdx !== undefined ? rightItems[matchedRightIdx] : null;
                        const correct = isChecked && matchedRightIdx !== undefined
                            ? getPairCorrectness(i, matchedRightIdx) : null;
                        return (
                            <div key={i}>
                                <button
                                    onClick={() => handleLeftClick(i)}
                                    disabled={isChecked}
                                    className={`
                                        w-full p-3 rounded-xl text-sm font-bold text-center
                                        transition-all border-2 active:scale-95
                                        ${selectedLeft === i
                                            ? 'bg-[#EBE9FF] border-[#9BA0E8] scale-105 shadow-md'
                                            : correct === true
                                                ? 'bg-green-100 border-green-400 text-green-700'
                                                : correct === false
                                                    ? 'bg-red-100 border-red-400 text-red-700'
                                                    : matchedRight
                                                        ? 'bg-[#D6F1FF] border-[#5B9CF5] text-[#363853]'
                                                        : 'bg-[#D6F1FF] border-transparent text-[#363853]'}
                                    `}
                                >
                                    {item}
                                </button>
                                {matchedRight && (
                                    <button
                                        onClick={() => removeMatch(i)}
                                        disabled={isChecked}
                                        className={`
                                            mt-1 w-full p-2 rounded-lg text-xs font-bold
                                            text-center border border-dashed transition-all
                                            ${correct === true
                                                ? 'bg-green-50 border-green-300 text-green-600'
                                                : correct === false
                                                    ? 'bg-red-50 border-red-300 text-red-600'
                                                    : 'bg-[#FFE2E9] border-[#FF7D99] text-[#FF7D99]'}
                                        `}
                                    >
                                        {correct === true ? '✓ ' : correct === false ? '✗ ' : ''}{matchedRight}
                                        {!isChecked && ' ✕'}
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
                {/* RIGHT */}
                <div className="space-y-2">
                    {rightItems.map((item, i) => {
                        const used = usedRights.has(i);
                        return (
                            <button
                                key={i}
                                onClick={() => handleRightClick(i)}
                                disabled={isChecked || used}
                                className={`
                                    w-full p-3 rounded-xl text-sm font-bold
                                    text-center transition-all border-2 active:scale-95
                                    ${used
                                        ? 'bg-gray-100 border-transparent text-gray-300 line-through cursor-not-allowed'
                                        : selectedLeft !== null
                                            ? 'bg-[#FFE2E9] border-[#FF7D99] text-[#363853] hover:scale-105 shadow'
                                            : 'bg-[#FFE2E9] border-transparent text-[#363853]'}
                                `}
                            >
                                {item}
                            </button>
                        );
                    })}
                </div>
            </div>
            {isChecked && correctPairs && (
                <div className="bg-blue-50 rounded-xl p-3 mt-2">
                    <p className="text-xs font-bold text-blue-700 mb-1">💡 Đáp án đúng:</p>
                    {correctPairs.map((p, i) => (
                        <p key={i} className="text-xs text-blue-600">{p.left} → {p.right}</p>
                    ))}
                </div>
            )}
        </div>
    );
};

// ==========================================
// ORDERING (drag to reorder)
// ==========================================
const OrderingQuestion = ({ question, onAnswer, isChecked, correctSequence }) => {
    const initialItems = question.interaction?.items_to_order || [];
    // BUG-005 fix: stable IDs để tránh re-mount khi kéo
    const [orderedItems, setOrderedItems] = useState(() =>
        initialItems.map((item, i) => ({ id: `item-${i}-${item}`, text: item }))
    );
    const [dragIdx, setDragIdx] = useState(null);
    const [dragOverIdx, setDragOverIdx] = useState(null);
    const touchStart = useRef(null);

    const swap = (fromIdx, toIdx) => {
        if (fromIdx === toIdx) return;
        const next = [...orderedItems];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        setOrderedItems(next);
        onAnswer(next.map(it => it.text));
    };

    const handleDragStart = (idx) => { if (!isChecked) setDragIdx(idx); };
    const handleDragOver = (e, idx) => { e.preventDefault(); if (!isChecked) setDragOverIdx(idx); };
    const handleDrop = (toIdx) => {
        if (isChecked || dragIdx === null) return;
        swap(dragIdx, toIdx);
        setDragIdx(null);
        setDragOverIdx(null);
    };

    // BUG-012: Touch swap by tap (simple approach)
    const handleTouchStart = (e, idx) => { touchStart.current = idx; };
    const handleTouchEnd = (e, idx) => {
        if (isChecked || touchStart.current === null || touchStart.current === idx) {
            touchStart.current = null; return;
        }
        swap(touchStart.current, idx);
        touchStart.current = null;
    };

    const isCorrectPos = (item, idx) => {
        if (!correctSequence) return null;
        return correctSequence[idx]?.toLowerCase().trim() === item?.toLowerCase().trim();
    };

    return (
        <div className="space-y-2">
            <p className="text-xs text-center text-gray-400 font-medium">Kéo để sắp xếp đúng thứ tự</p>
            {orderedItems.map((item, idx) => {
                const correct = isChecked ? isCorrectPos(item.text, idx) : null;
                const isDragging = dragIdx === idx;
                const isDragOver = dragOverIdx === idx;
                return (
                    <div
                        key={item.id}  // BUG-005 fix: stable key
                        draggable={!isChecked}
                        onDragStart={() => handleDragStart(idx)}
                        onDragOver={(e) => handleDragOver(e, idx)}
                        onDrop={() => handleDrop(idx)}
                        onTouchStart={(e) => handleTouchStart(e, idx)}
                        onTouchEnd={(e) => handleTouchEnd(e, idx)}
                        className={`
                            flex items-center gap-3 p-3 rounded-2xl border-2
                            font-bold text-sm transition-all select-none
                            ${!isChecked ? 'cursor-grab active:cursor-grabbing' : ''}
                            ${isDragging ? 'opacity-40 scale-95' : ''}
                            ${isDragOver ? 'scale-105 shadow-lg border-[#9BA0E8] bg-[#EBE9FF]'
                                : correct === true ? 'bg-green-100 border-green-400 text-green-700'
                                    : correct === false ? 'bg-red-100 border-red-400 text-red-700'
                                        : 'bg-white border-gray-200 text-[#363853] hover:border-[#9BA0E8]'}
                        `}
                    >
                        <span className={`
                            w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                            ${correct === true ? 'bg-green-500 text-white'
                                : correct === false ? 'bg-red-500 text-white'
                                    : 'bg-gray-100 text-gray-500'}
                        `}>
                            {idx + 1}
                        </span>
                        <span className="flex-1">{item.text}</span>
                        {!isChecked && (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9BA0E8" strokeWidth="2">
                                <circle cx="9" cy="6" r="1.5" fill="#9BA0E8" />
                                <circle cx="15" cy="6" r="1.5" fill="#9BA0E8" />
                                <circle cx="9" cy="12" r="1.5" fill="#9BA0E8" />
                                <circle cx="15" cy="12" r="1.5" fill="#9BA0E8" />
                                <circle cx="9" cy="18" r="1.5" fill="#9BA0E8" />
                                <circle cx="15" cy="18" r="1.5" fill="#9BA0E8" />
                            </svg>
                        )}
                        {isChecked && correct === false && correctSequence && (
                            <span className="text-xs text-green-600 shrink-0">→{correctSequence[idx]}</span>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

// ==========================================
// QUIZ PLAY VIEW
// ==========================================
const QuizPlay = ({ levelData, onSubmit, onBack }) => {
    const [currentIdx, setCurrentIdx] = useState(0);
    const [answers, setAnswers] = useState({});
    const [selectedOption, setSelectedOption] = useState(null);
    const [currentAnswer, setCurrentAnswer] = useState(null);
    const [isChecked, setIsChecked] = useState(false);
    const [correctAnswerData, setCorrectAnswerData] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState(null);
    const startTime = useRef(Date.now());

    const questions = levelData.questions || [];
    const currentQ = questions[currentIdx];
    const total = questions.length;

    if (!currentQ) return null;

    const canCheck = () => {
        if (currentQ.question_type === 'multiple_choice') return selectedOption !== null;
        if (currentQ.question_type === 'fill_blank') {
            // BUG-003 fix: Đếm blank từ template thay vì dùng 'blanks' (không tồn tại)
            const template = currentQ.interaction?.sentence_template || currentQ.prompt || '';
            const blankCount = (template.match(/\[[^\]]+\]/g) || []).length
                || (currentQ.interaction?.sentence_answers || []).length
                || 1;
            return Array.isArray(currentAnswer) && currentAnswer.length >= blankCount;
        }
        if (currentQ.question_type === 'matching') {
            const pairCount = (currentQ.interaction?.left_items || []).length;
            // BUG-008 fix: pairCount > 0 để tránh trường hợp rỗng
            return pairCount > 0 && Array.isArray(currentAnswer) && currentAnswer.length >= pairCount;
        }
        if (currentQ.question_type === 'ordering') {
            return Array.isArray(currentAnswer) && currentAnswer.length > 0;
        }
        return false;
    };

    const handleCheck = () => {
        if (!canCheck()) return;
        // Lấy đáp án đúng từ data backend
        let correctData = null;
        if (currentQ.question_type === 'multiple_choice') {
            correctData = currentQ.correct_option_id || null;
        } else if (currentQ.question_type === 'fill_blank') {
            correctData = currentQ.interaction?.sentence_answers || [];
        } else if (currentQ.question_type === 'matching') {
            correctData = currentQ.interaction?.correct_pairs || null;
        } else if (currentQ.question_type === 'ordering') {
            correctData = currentQ.interaction?.correct_sequence || [];
        }
        setCorrectAnswerData(correctData);
        setIsChecked(true);
        const ans = currentQ.question_type === 'multiple_choice' ? selectedOption : currentAnswer;
        setAnswers(prev => ({ ...prev, [currentQ.question_id]: ans }));
    };

    const handleNext = () => {
        // BUG-015 fix: chỉ dùng answer nếu không null
        const ans = currentQ.question_type === 'multiple_choice' ? selectedOption : currentAnswer;
        // Chỉ lưu nếu có answer hợp lệ
        const savedAnswers = ans !== null && ans !== undefined
            ? { ...answers, [currentQ.question_id]: ans }
            : { ...answers };

        if (currentIdx < total - 1) {
            setCurrentIdx(prev => prev + 1);
            setSelectedOption(null);
            setCurrentAnswer(null);
            setIsChecked(false);
            setCorrectAnswerData(null);
        } else {
            const duration = Math.round((Date.now() - startTime.current) / 1000);
            const answerList = Object.entries(savedAnswers).map(([qid, answer]) => ({
                question_id: qid,
                answer,
            }));
            submitAnswers(answerList, duration);
        }
    };

    const submitAnswers = async (answerList, duration) => {
        if (submitting) return;
        setSubmitting(true);
        setSubmitError(null);
        const result = await onSubmit(answerList, duration);
        setSubmitting(false);
        // Answers stay in state, so pressing the button again resubmits them
        if (!result?.success) setSubmitError('Chưa nộp được bài. Bạn kiểm tra mạng rồi bấm lại nhé.');
    };

    // Render multiple choice
    const renderMultipleChoice = () => (
        <div className="space-y-3">
            {(currentQ.options || []).map((opt) => {
                let style = 'bg-white border-transparent';
                let textStyle = 'text-[#363853]';
                if (isChecked && correctAnswerData) {
                    if (opt.id === correctAnswerData) {
                        style = 'bg-green-50 border-green-500'; textStyle = 'text-green-700';
                    } else if (opt.id === selectedOption) {
                        style = 'bg-red-50 border-red-500'; textStyle = 'text-red-700';
                    } else {
                        style = 'bg-white/50 border-transparent'; textStyle = 'text-gray-400';
                    }
                } else if (isChecked && !correctAnswerData) {
                    // Không có đáp án → không highlight
                } else if (selectedOption === opt.id) {
                    style = 'bg-[#EBE9FF] border-[#9BA0E8]';
                }
                return (
                    <button
                        key={opt.id}
                        onClick={() => { if (!isChecked) setSelectedOption(opt.id); }}
                        disabled={isChecked}
                        className={`w-full p-4 rounded-2xl font-bold border-2 ${style} ${textStyle}
                            transition-all shadow-sm text-left relative`}
                    >
                        <span className="mr-3 inline-flex w-7 h-7 rounded-full bg-gray-100 items-center justify-center text-sm font-bold text-gray-500">
                            {opt.id}
                        </span>
                        {opt.text}
                        {isChecked && correctAnswerData && opt.id === correctAnswerData && (
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-green-500 text-xl">✓</span>
                        )}
                        {isChecked && opt.id === selectedOption && opt.id !== correctAnswerData && (
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-red-500 text-xl">✗</span>
                        )}
                    </button>
                );
            })}
        </div>
    );

    const typeLabel = {
        multiple_choice: { icon: '🔘', text: 'Chọn đáp án', color: 'bg-[#EBE9FF] text-[#9BA0E8]' },
        fill_blank: { icon: '✏️', text: 'Điền vào chỗ trống', color: 'bg-[#D6F1FF] text-[#5B9CF5]' },
        matching: { icon: '🔗', text: 'Ghép đôi', color: 'bg-[#FFE2E9] text-[#FF7D99]' },
        ordering: { icon: '↕️', text: 'Sắp xếp', color: 'bg-[#FFF3CD] text-[#F59E0B]' },
    }[currentQ.question_type] || { icon: '❓', text: 'Câu hỏi', color: 'bg-gray-100 text-gray-500' };

    return (
        <div className="flex flex-col h-full pb-4">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
                <button onClick={onBack} className="w-10 h-10 bg-white/50 rounded-full flex items-center justify-center">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2">
                        <path d="M15 18l-6-6 6-6" />
                    </svg>
                </button>
                <div className="text-sm font-bold text-[#9BA0E8]">Câu {currentIdx + 1}/{total}</div>
                <div className="w-10" />
            </div>

            {/* Progress */}
            <div className="flex gap-1 mb-6">
                {questions.map((_, i) => (
                    <div key={i} className={`h-2 rounded-full flex-1 transition-all
                        ${i < currentIdx ? 'bg-green-400' : i === currentIdx ? 'bg-[#FF7D99]' : 'bg-gray-200'}`}
                    />
                ))}
            </div>

            {/* Question */}
            <div className="bg-white rounded-[24px] p-5 shadow-sm mb-20">
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold mb-2 inline-block ${typeLabel.color}`}>
                    {typeLabel.icon} {typeLabel.text}
                </span>
                <h3 className="text-base font-bold text-[#363853] leading-relaxed">{currentQ.prompt}</h3>
            </div>

            {/* Answers */}
            <div className="flex-1 overflow-y-auto scrollbar-hide">
                {currentQ.question_type === 'multiple_choice' && renderMultipleChoice()}
                {currentQ.question_type === 'fill_blank' && (
                    <FillBlankQuestion
                        question={currentQ}
                        onAnswer={setCurrentAnswer}
                        isChecked={isChecked}
                        correctAnswers={correctAnswerData}
                    />
                )}
                {currentQ.question_type === 'matching' && (
                    <MatchingQuestion
                        question={currentQ}
                        onAnswer={setCurrentAnswer}
                        isChecked={isChecked}
                        correctPairs={correctAnswerData}
                    />
                )}
                {currentQ.question_type === 'ordering' && (
                    <OrderingQuestion
                        question={currentQ}
                        onAnswer={setCurrentAnswer}
                        isChecked={isChecked}
                        correctSequence={correctAnswerData}
                    />
                )}
            </div>

            {/* Action */}
            <div className="mt-4">
                {!isChecked ? (
                    <button
                        onClick={handleCheck}
                        disabled={!canCheck()}
                        className={`w-full py-4 rounded-2xl font-bold text-white transition-all
                            ${canCheck()
                                ? 'bg-[#FF7D99] shadow-lg shadow-pink-500/30 active:scale-95'
                                : 'bg-gray-300 cursor-not-allowed'}`}
                    >
                        Kiểm tra
                    </button>
                ) : (
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                    >
                        {submitError && (
                            <p role="alert" className="mb-3 text-sm font-medium text-red-500 text-center">{submitError}</p>
                        )}
                        <button
                            onClick={handleNext}
                            disabled={submitting}
                            className="w-full py-4 bg-[#363853] text-white rounded-2xl font-bold shadow-lg active:scale-95 transition-transform disabled:opacity-60"
                        >
                            {currentIdx < total - 1 ? 'Câu tiếp theo →' : (submitting ? 'Đang nộp bài...' : 'Xem kết quả')}
                        </button>
                    </motion.div>
                )}
            </div>
        </div>
    );
};

// ==========================================
// QUIZ RESULT VIEW
// ==========================================
const QuizResult = ({ result, onRetry, onBack }) => {
    const rewardImage = result.stars === 3 ? '/assets/gold.png'
        : result.stars === 2 ? '/assets/sliver.png'
            : result.stars >= 1 ? '/assets/brone.png'
                : '/assets/iron.png';

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center text-center h-full py-8"
        >
            <motion.div
                initial={{ y: -50 }} animate={{ y: 0 }}
                transition={{ type: 'spring', stiffness: 200 }}
                className="w-28 h-28 bg-white rounded-full flex items-center justify-center shadow-xl mb-6 p-5"
            >
                <img src={rewardImage} alt="Reward" className="w-full h-full object-contain drop-shadow-md" />
            </motion.div>
            <Stars count={result.stars} size={32} />
            <h2 className="text-2xl font-bold text-[#363853] mt-4 mb-2">
                {result.stars >= 3 ? 'Tuyệt vời! Hoàn hảo!'
                    : result.stars >= 2 ? 'Rất giỏi!'
                        : result.stars >= 1 ? 'Tốt lắm!' : 'Cố gắng lên!'}
            </h2>
            <p className="text-[#363853]/60 mb-1">
                Điểm: <span className="text-[#FF7D99] font-bold text-xl">{result.score}%</span>
            </p>
            <p className="text-[#363853]/60 mb-4">
                Đúng <span className="font-bold">{result.correct_count}</span>/{result.total_questions} câu
            </p>
            {result.is_new_best && (
                <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 }}
                    className="bg-yellow-50 border border-yellow-200 px-4 py-2 rounded-2xl mb-3 flex items-center gap-2">
                    <span></span><span className="text-yellow-700 font-bold text-sm">Kỷ lục mới!</span>
                </motion.div>
            )}
            {result.next_level_unlocked && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="bg-green-50 border border-green-200 px-4 py-3 rounded-2xl mb-6 flex items-center gap-2">
                    <span className="text-xl"></span>
                    <span className="text-green-700 font-bold text-sm">Đã mở khóa level tiếp theo!</span>
                </motion.div>
            )}
            {/* Hiển thị khi 0 sao: cần bao nhiêu để mở khóa */}
            {result.stars === 0 && !result.next_level_unlocked && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.4 }}
                    className="bg-orange-50 border border-orange-200 px-4 py-3 rounded-2xl mb-4 text-left w-full max-w-xs">
                    <p className="text-orange-700 font-bold text-sm mb-1">🎯 Cần để mở level tiếp:</p>
                    <p className="text-orange-600 text-xs">Đạt ≥ 50% (1 sao) để mở khóa</p>
                    <p className="text-orange-600 text-xs mt-1">
                        Bạn cần đúng thêm <span className="font-bold">
                            {Math.max(0, Math.ceil(result.total_questions * 0.5) - result.correct_count)}
                        </span> câu nữa
                    </p>
                </motion.div>
            )}
            <div className="flex gap-3 w-full max-w-xs mt-2">
                <button onClick={onRetry}
                    className="flex-1 py-4 bg-white text-[#363853] rounded-2xl font-bold border border-gray-200 active:scale-95 transition-transform">
                    Làm lại
                </button>
                <button onClick={onBack}
                    className="flex-1 py-4 bg-[#FF7D99] text-white rounded-2xl font-bold shadow-lg shadow-pink-500/30 active:scale-95 transition-transform">
                    Tiếp tục
                </button>
            </div>
        </motion.div>
    );
};

// ==========================================
// MAIN QUIZ MAP PAGE
// ==========================================
const QuizMap = ({ onBack }) => {
    const [levels, setLevels] = useState([]);
    const [progress, setProgress] = useState(null);
    const [loading, setLoading] = useState(true);
    const [levelLoading, setLevelLoading] = useState(false); // BUG-014 fix: loading per level
    const [view, setView] = useState('map');
    const [selectedLevel, setSelectedLevel] = useState(null);
    const [levelData, setLevelData] = useState(null);
    const [quizResult, setQuizResult] = useState(null);
    const [loadError, setLoadError] = useState(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const [mapData, progressData] = await Promise.all([getLevelMap(), getProgress()]);
            setLevels(mapData.levels);
            setProgress(progressData);
        } catch (err) {
            console.error('Load quiz map error:', err);
            setLoadError('Chưa tải được bài quiz. Bạn kiểm tra mạng rồi thử lại nhé.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    const handlePlayLevel = async (level) => {
        // BUG-014 fix: ngăn double-click
        if (levelLoading) return;
        setLevelLoading(true);
        setSelectedLevel(level); // Set sớm để spinner hiển thị đúng node
        try {
            setLoadError(null);
            const detail = await getLevelDetail(level.id);
            setLevelData(detail);
            setView('play');
        } catch (err) {
            console.error('Load level error:', err);
            setLoadError('Chưa mở được level này. Bạn thử lại nhé.');
        }
        finally { setLevelLoading(false); }
    };

    const handleSubmitQuiz = async (answers, duration) => {
        const result = await submitQuiz(selectedLevel.id, answers, duration);
        if (result.success) {
            setQuizResult(result);
            setView('result');
        }
        return result;
    };

    const handleRetry = async () => {
        try {
            const detail = await getLevelDetail(selectedLevel.id);
            setLevelData(detail);
            setQuizResult(null);
            setView('play');
        } catch (err) { console.error(err); }
    };

    const handleBackToMap = () => {
        setView('map');
        setSelectedLevel(null);
        setLevelData(null);
        setQuizResult(null);
        loadData();
    };
    useBackHandler(view !== 'map', handleBackToMap);

    return (
        <div className="flex flex-col h-full bg-gradient-to-b from-[#EBE9FF] to-[#D6F1FF] relative overflow-hidden animate-slide-in">
            <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[60%] bg-white rounded-[50%] blur-3xl pointer-events-none opacity-40" />
            <AnimatePresence mode="wait">
                {/* MAP VIEW */}
                {view === 'map' && (
                    <motion.div key="map" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="flex flex-col h-full">
                        <div className="px-6 py-5 flex items-center gap-4 relative z-10">
                            <button onClick={onBack}
                                className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round">
                                    <path d="M15 18l-6-6 6-6" />
                                </svg>
                            </button>
                            <div>
                                <h1 className="text-xl font-bold text-[#363853]">Bài tập Quiz</h1>
                                <p className="text-xs text-[#363853]/50 font-medium">Hoàn thành để mở khóa level tiếp theo</p>
                            </div>
                        </div>
                        {progress && (
                            <div className="mx-6 mb-4 bg-white/80 backdrop-blur rounded-2xl p-4 shadow-sm flex items-center justify-between relative z-10">
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 bg-gradient-to-br from-[#f5ecd5] to-[#eccfa2] rounded-xl flex items-center justify-center text-2xl shadow-sm">
                                        <img src="/assets/star_276020.png" alt="" className='w-[60%]' />
                                    </div>
                                    <div>
                                        <div className="text-lg font-bold text-[#363853]">{progress.total_stars} / {progress.max_possible_stars}</div>
                                        <div className="text-xs text-gray-500">tổng số sao</div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-lg font-bold text-[#9BA0E8]">{progress.completion_percent}%</div>
                                    <div className="text-xs text-gray-500">{progress.completed_levels}/{progress.total_levels} levels</div>
                                </div>
                            </div>
                        )}
                        <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10">
                            {loadError && (
                                <div role="alert" className="mb-4 bg-white rounded-2xl p-4 text-center shadow-sm">
                                    <p className="text-sm text-red-500 mb-3">{loadError}</p>
                                    <button onClick={loadData} className="px-5 py-2 rounded-xl bg-[#363853] text-white text-sm font-bold active:scale-95 transition-transform">
                                        Thử lại
                                    </button>
                                </div>
                            )}
                            {loading ? (
                                <div className="flex items-center justify-center h-40">
                                    <div className="w-10 h-10 border-4 border-[#9BA0E8] border-t-transparent rounded-full animate-spin" />
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-8 gap-y-16 py-4">
                                    {levels.map((level, index) => (
                                        <LevelNode
                                            key={level.id}
                                            level={level}
                                            index={index}
                                            onPlay={handlePlayLevel}
                                            isLoading={levelLoading && selectedLevel?.id === level.id}
                                        />
                                    ))}

                                    <div className="w-16 h-16 bg-gradient-to-br from-yellow-200 to-yellow-400 rounded-full flex items-center justify-center text-2xl opacity-50 border-b-8 border-[#9BA0E8]">
                                        <img src="/assets/medal_2282550.png" alt="lock" className='w-12' />
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}

                {/* PLAY VIEW */}
                {view === 'play' && levelData && (
                    <motion.div key="play" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -50 }}
                        className="absolute inset-0 px-6 py-5 z-10 flex flex-col">
                        <QuizPlay levelData={levelData} onSubmit={handleSubmitQuiz} onBack={handleBackToMap} />
                    </motion.div>
                )}

                {/* RESULT VIEW */}
                {view === 'result' && quizResult && (
                    <motion.div key="result" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 px-6 py-5 z-10 flex flex-col">
                        <QuizResult result={quizResult} onRetry={handleRetry} onBack={handleBackToMap} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default QuizMap;
