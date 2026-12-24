import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { checkAnswer, submitExercise } from '../services/educationService';
import { ListState } from './ui';

const HEARTS = 5;
const big = 'w-full py-4 rounded-2xl font-bold text-lg';

/** One quiz: the server marks every answer, and stores the score at the end. */
const DuolingoQuiz = ({ quiz, questions, onFinished, onExit }) => {
    const [index, setIndex] = useState(0);
    const [selected, setSelected] = useState(null);
    const [mark, setMark] = useState(null); // { correct, correct_answer, explanation }
    const [hearts, setHearts] = useState(HEARTS);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const answers = useRef([]);
    const startedAt = useRef(Date.now());
    const question = questions[index];

    const restart = () => {
        answers.current = [];
        startedAt.current = Date.now();
        setIndex(0); setSelected(null); setMark(null); setHearts(HEARTS); setResult(null); setError('');
    };
    const attempt = async (action, message) => {
        setBusy(true);
        setError('');
        try { await action(); } catch { setError(message); } finally { setBusy(false); }
    };
    const check = () => attempt(async () => {
        const answer = question.options[selected];
        const next = await checkAnswer(quiz.id, question.id, answer);
        answers.current[index] = answer;
        setMark(next);
        if (!next.correct) setHearts(h => h - 1);
    }, 'Chưa kiểm tra được câu trả lời. Bạn thử lại nhé.');
    const next = () => {
        if (hearts <= 0) { setResult({ lost: true }); return; }
        if (index < questions.length - 1) { setIndex(index + 1); setSelected(null); setMark(null); return; }
        attempt(async () => {
            const saved = await submitExercise(quiz.id, answers.current, startedAt.current);
            setResult(saved);
            onFinished?.();
        }, 'Chưa lưu được kết quả. Bạn thử lại nhé.');
    };

    if (!questions.length) return (
        <div className="h-full p-6 space-y-4"><ListState empty emptyText="Bài này chưa có câu hỏi." /><button onClick={onExit} className={`${big} bg-gray-100`}>Quay lại</button></div>
    );

    if (result) return (
        <div className="flex flex-col h-full items-center justify-center text-center p-6 bg-white text-[#363853]">
            <div className="text-7xl mb-5" aria-hidden="true">{result.lost ? '💔' : result.score >= 70 ? '🏆' : '🌱'}</div>
            <h2 className="text-2xl font-bold mb-2">{result.lost ? 'Hết tim rồi!' : result.score >= 70 ? 'Tuyệt vời!' : 'Bạn đã làm xong'}</h2>
            <p className="text-gray-600 mb-8">{result.lost ? 'Đọc kỹ phần giải thích rồi thử lại nhé.' : `Bạn đúng ${result.correct_answers}/${result.total_questions} câu (${result.score}%).`}</p>
            <div className="w-full max-w-xs space-y-3">
                {(result.lost || result.score < 100) && <button onClick={restart} className={`${big} bg-[#3F8F00] text-white`}>Làm lại</button>}
                <button onClick={onExit} className={`${big} ${result.lost || result.score < 100 ? 'bg-gray-100' : 'bg-[#3F8F00] text-white'}`}>Xong</button>
            </div>
        </div>
    );

    const last = index === questions.length - 1;
    return (
        <div className="flex flex-col h-full bg-white text-[#363853]">
            <div className="px-4 py-3 flex items-center gap-3">
                <button onClick={onExit} aria-label="Thoát bài kiểm tra" className="w-11 h-11 text-gray-500">✕</button>
                <div className="flex-1 h-3 bg-gray-200 rounded-full overflow-hidden" role="progressbar" aria-valuenow={index + 1} aria-valuemin={1} aria-valuemax={questions.length}>
                    <div className="h-full bg-[#58CC02] rounded-full transition-all" style={{ width: `${((index + (mark ? 1 : 0)) / questions.length) * 100}%` }} />
                </div>
                <span className="font-bold text-sm" aria-label={`Còn ${hearts} tim`}>❤️ {hearts}</span>
            </div>
            <div className="flex-1 px-6 py-4 overflow-y-auto">
                <p className="text-sm text-gray-500 mb-1">Câu {index + 1}/{questions.length}</p>
                <h2 className="text-xl font-bold mb-5">{question.text}</h2>
                <div className="space-y-3">
                    {question.options.map((option, i) => {
                        let style = 'border-gray-200 bg-white';
                        if (mark) {
                            if (option === mark.correct_answer) style = 'border-[#58CC02] bg-[#E9FBD9]';
                            else if (i === selected) style = 'border-[#FF4B4B] bg-[#FFE9EA]';
                            else style = 'border-gray-100 bg-gray-50 text-gray-500';
                        } else if (i === selected) style = 'border-[#1CB0F6] bg-[#DDF4FF]';
                        return (
                            <button key={i} onClick={() => setSelected(i)} disabled={!!mark || busy} aria-pressed={i === selected} className={`w-full p-4 rounded-xl border-2 font-bold text-left flex gap-3 ${style}`}>
                                <span className="text-gray-500">{i + 1}</span><span className="flex-1">{option}</span>
                                {mark && option === mark.correct_answer && <span className="text-[#3F8F00]">✓</span>}
                                {mark && !mark.correct && i === selected && <span className="text-red-600">✗</span>}
                            </button>
                        );
                    })}
                </div>
            </div>
            <AnimatePresence>
                {mark && (
                    <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={`px-5 pt-4 ${mark.correct ? 'bg-[#E9FBD9]' : 'bg-[#FFE9EA]'}`} role="status">
                        <h3 className={`font-bold ${mark.correct ? 'text-[#2F6B00]' : 'text-red-700'}`}>{mark.correct ? 'Chính xác!' : 'Chưa đúng rồi'}</h3>
                        <p className="text-sm mt-1">{mark.explanation || `Đáp án đúng: ${mark.correct_answer}`}</p>
                    </motion.div>
                )}
            </AnimatePresence>
            <div className={`p-4 ${mark ? (mark.correct ? 'bg-[#E9FBD9]' : 'bg-[#FFE9EA]') : ''}`}>
                {error && <p role="alert" className="text-sm text-red-700 mb-2">{error}</p>}
                <button onClick={mark ? next : check} disabled={busy || selected === null} className={`${big} text-white ${busy || selected === null ? 'bg-gray-400' : 'bg-[#3F8F00]'}`}>
                    {busy ? 'Đang xử lý…' : !mark ? 'Kiểm tra' : last && hearts > 0 ? 'Xem kết quả' : 'Tiếp tục'}
                </button>
            </div>
        </div>
    );
};

export default DuolingoQuiz;
