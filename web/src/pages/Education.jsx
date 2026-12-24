import React, { useState, useEffect, useContext, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { featured, getLibrary, getQuiz, saveBookProgress, submitExercise } from '../services/educationService';
import { ListState, PageHeader } from '../components/ui';
import { useBackHandler } from '../hooks/useBackHandler';
import { useLoad } from '../hooks/useLoad';
import DuolingoQuiz from '../components/DuolingoQuiz';
import BookReader from '../components/BookReader';
import ManualBreathingExercise from '../components/ManualBreathingExercise';
import PoemExercise from '../components/PoemExercise';
import { NavigationContext } from '../contexts/NavigationContext';
import { IoGameControllerOutline, IoRocketOutline } from 'react-icons/io5';
import { HiOutlineSparkles } from 'react-icons/hi2';
import { PiExamDuotone, PiBookOpenTextDuotone, PiFlowerLotusDuotone } from 'react-icons/pi';
import { LuPencilLine, LuBrain, LuWind } from 'react-icons/lu';

const Education = ({ onBack }) => {
    const navigate = useContext(NavigationContext);
    const library = useLoad(getLibrary, []);
    const [open, setOpen] = useState(null); // { kind: 'quiz' | 'book' | 'breathing' | 'poem', item, startedAt }
    const [currentSlide, setCurrentSlide] = useState(0);
    const saved = useRef(false);
    const questions = useLoad(() => (open?.kind === 'quiz' ? getQuiz(open.item.id) : Promise.resolve(null)), [open]);
    const { quizzes = [], books = [], practice = {} } = library.data || {};

    useEffect(() => {
        const timer = setInterval(() => setCurrentSlide(prev => (prev + 1) % featured.length), 6000);
        return () => clearInterval(timer);
    }, []);

    const start = (kind, item = null) => { saved.current = false; setOpen({ kind, item, startedAt: Date.now() }); };
    const close = () => { setOpen(null); library.reload(); };
    useBackHandler(!!open, close);

    const openSlug = slug => {
        if (slug === 'practice-breathing') { start('breathing'); return; }
        const quiz = quizzes.find(q => q.slug === slug);
        const book = books.find(b => b.slug === slug);
        if (quiz) start('quiz', quiz);
        else if (book) start('book', book);
    };

    // Practice has no score; finishing it is recorded once per visit.
    const recordPractice = contentId => {
        if (!contentId || saved.current) return;
        saved.current = true;
        submitExercise(contentId, [], open.startedAt).catch(error => console.error('Practice not saved:', error));
    };

    if (open?.kind === 'book') return (
        <BookReader book={open.item} onClose={close}
            onProgressUpdate={(id, percent) => saveBookProgress(id, percent).catch(error => console.error('Reading progress not saved:', error))} />
    );
    if (open?.kind === 'poem') return (
        <PoemExercise onExit={close} onComplete={({ poem }) => { if (poem.some(line => line.trim())) recordPractice(practice.poem); close(); }} />
    );
    if (open?.kind === 'breathing') return (
        <ManualBreathingExercise onClose={close} onComplete={() => recordPractice(practice.breathing)} />
    );
    if (open?.kind === 'quiz') return questions.data ? (
        <DuolingoQuiz quiz={open.item} questions={questions.data} onExit={close} />
    ) : (
        <div className="h-full bg-white flex flex-col">
            <PageHeader title={open.item.title} onBack={close} />
            <div className="p-6"><ListState loading={questions.loading} error={questions.error} onRetry={questions.reload} /></div>
        </div>
    );

    const slide = featured[currentSlide];
    return (
        <div className="flex flex-col h-full bg-[#D6F1FF] relative overflow-hidden animate-slide-in">
            <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[60%] bg-white rounded-[50%] blur-3xl pointer-events-none opacity-60"></div>

            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10">
                <button
                    onClick={onBack}
                    aria-label="Quay lại"
                    className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold text-[#363853] truncate">
                    Góc học tập
                </h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10">
                <AnimatePresence mode="wait">
                    <motion.div
                            key="topic-list"
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-6"
                        >
                            {/* Featured Slider */}
                            <div className="relative">
                                <div className="h-[180px] w-full relative">
                                    <AnimatePresence mode="wait">
                                        <motion.button
                                            key={slide.slug}
                                            onClick={() => openSlug(slide.slug)}
                                            initial={{ opacity: 0, x: 50 }}
                                            animate={{ opacity: 1, x: 0 }}
                                            exit={{ opacity: 0, x: -50 }}
                                            transition={{ duration: 0.4, ease: "easeInOut" }}
                                            className="absolute inset-0 w-full text-left bg-white rounded-[32px] p-6 shadow-sm border border-[#D6F1FF] flex items-center justify-between overflow-hidden"
                                        >
                                            <span className="z-10 max-w-[60%]">
                                                <span className="bg-blue-100 text-[#363853] text-xs font-bold px-3 py-1 rounded-full">{slide.tag}</span>
                                                <span className="block text-xl font-bold text-[#363853] mt-2 leading-tight">{slide.title}</span>
                                                <span className="block mt-3 text-sm text-[#363853] font-bold underline decoration-wavy decoration-blue-400">{slide.action}</span>
                                            </span>
                                            <img src={slide.image} alt="" className="w-20 animate-bob relative z-10" />
                                        </motion.button>
                                    </AnimatePresence>
                                </div>
                                <div className="flex justify-center gap-2 mt-4">
                                    {featured.map((item, idx) => (
                                        <button
                                            key={item.slug}
                                            aria-label={`Xem ${item.title}`}
                                            onClick={() => setCurrentSlide(idx)}
                                            className={`w-2 h-2 rounded-full transition-all duration-300 ${idx === currentSlide ? 'bg-[#363853] w-6' : 'bg-[#363853]/20'}`}
                                        />
                                    ))}
                                </div>
                            </div>

                            {/* Quiz Topics */}
                            <div>
                                <h2 className="text-lg font-bold text-[#363853] mb-4 flex items-center gap-2">
                                    <PiExamDuotone className="text-2xl text-[#96A0DF]" /> Bài kiểm tra
                                </h2>
                                <ListState loading={library.loading && !library.data} error={library.error} empty={!quizzes.length} emptyText="Chưa có bài kiểm tra nào." onRetry={library.reload} />
                                <div className="grid gap-3">
                                    {quizzes.map((t) => (
                                        <motion.button
                                            key={t.id}
                                            onClick={() => start('quiz', t)}
                                            whileTap={{ scale: 0.98 }}
                                            className={`${t.color} rounded-[20px] p-4 border-2 ${t.border} flex items-center gap-4 w-full text-left shadow-sm hover:shadow-md transition-shadow`}
                                        >
                                            <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-3xl shadow-sm shrink-0 text-[#96A0DF]">
                                                <LuBrain />
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-[#363853] font-bold text-base">{t.title}</h3>
                                                <p className="text-[#363853]/60 text-sm">{t.desc}</p>
                                                {t.best !== undefined && <p className="text-xs font-bold text-[#2F6B00] mt-1">Điểm cao nhất: {t.best}%</p>}
                                            </div>
                                            <div className="w-10 h-10 bg-[#58CC02] rounded-full flex items-center justify-center text-white shadow-[0_3px_0_#46a302]">
                                                <IoRocketOutline className="text-xl" />
                                            </div>
                                        </motion.button>
                                    ))}
                                </div>
                            </div>

                            {/* Poem Writing Section */}
                            <div>
                                <h2 className="text-lg font-bold text-[#363853] mb-4 flex items-center gap-2">
                                    <LuPencilLine className="text-2xl text-[#EC4899]" /> Bài tập sáng tạo
                                </h2>
                                <motion.button
                                    onClick={() => start('poem')}
                                    whileTap={{ scale: 0.98 }}
                                    className="bg-gradient-to-r from-[#FDE68A] via-[#FCA5A5] to-[#F9A8D4] rounded-[20px] p-4 border-2 border-[#F472B6] flex items-center gap-4 w-full text-left shadow-sm hover:shadow-md transition-shadow"
                                >
                                    <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-3xl shadow-sm shrink-0 text-[#EC4899]">
                                        <HiOutlineSparkles />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-[#831843] font-bold text-base">Viết thơ cảm xúc</h3>
                                        <p className="text-[#831843]/70 text-sm">Thể hiện cảm xúc qua 4 câu thơ ngắn</p>
                                    </div>
                                    <div className="w-10 h-10 bg-white/50 rounded-full flex items-center justify-center text-[#831843] shadow-sm">
                                        <IoRocketOutline className="text-xl" />
                                    </div>
                                </motion.button>
                            </div>

                            {/* Breathing Exercise Section */}
                            <div>
                                <h2 className="text-lg font-bold text-[#363853] mb-4 flex items-center gap-2">
                                    <PiFlowerLotusDuotone className="text-2xl text-[#10B981]" /> Bài tập thư giãn
                                </h2>
                                <motion.button
                                    onClick={() => start('breathing')}
                                    whileTap={{ scale: 0.98 }}
                                    className="bg-gradient-to-r from-[#6EE7B7] to-[#34D399] rounded-[20px] p-4 border-2 border-[#10B981] flex items-center gap-4 w-full text-left shadow-sm hover:shadow-md transition-shadow"
                                >
                                    <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-3xl shadow-sm shrink-0 text-[#10B981]">
                                        <LuWind />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-[#065F46] font-bold text-base">Bài tập hít thở</h3>
                                        <p className="text-[#065F46]/70 text-sm">Nhấn giữ để hít vào, thả ra để thở ra</p>
                                    </div>
                                    <div className="w-10 h-10 bg-white/50 rounded-full flex items-center justify-center text-[#065F46] shadow-sm">
                                        <IoRocketOutline className="text-xl" />
                                    </div>
                                </motion.button>
                            </div>

                            {/* Quiz Map Section */}
                            <div>
                                <h2 className="text-lg font-bold text-[#363853] mb-4 flex items-center gap-2">
                                    <IoRocketOutline className="text-2xl text-[#58CC02]" /> Bài tập
                                </h2>
                                <motion.button
                                    onClick={() => navigate('quiz-map')}
                                    whileTap={{ scale: 0.98 }}
                                    className="bg-gradient-to-r from-[#E8F5E9] to-[#C8E6C9] rounded-[20px] p-4 border-2 border-[#81C784] flex items-center gap-4 w-full text-left shadow-sm hover:shadow-md transition-shadow"
                                >
                                    <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-3xl shadow-sm shrink-0 text-[#58CC02]">
                                        <IoGameControllerOutline />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-[#1B5E20] font-bold text-base">Vượt cấp độ</h3>
                                        <p className="text-[#1B5E20]/70 text-sm">Chinh phục các cấp độ kiến thức</p>
                                    </div>
                                    <div className="w-10 h-10 bg-white/50 rounded-full flex items-center justify-center text-[#065F46] shadow-sm">
                                        <IoRocketOutline className="text-xl" />
                                    </div>
                                </motion.button>
                            </div>

                            {/* Book List Section */}
                            <div>
                                <h2 className="text-lg font-bold text-[#363853] mb-4 flex items-center gap-2">
                                    <PiBookOpenTextDuotone className="text-2xl text-[#F59E0B]" /> Sách hay cho bạn
                                </h2>
                                <div className="grid gap-4">
                                    {books.map((book) => (
                                        <motion.button
                                            key={book.id}
                                            onClick={() => start('book', book)}
                                            whileTap={{ scale: 0.98 }}
                                            className="bg-white p-4 rounded-2xl shadow-sm flex gap-4 items-center text-left hover:shadow-md transition-shadow"
                                        >
                                            {/* Cover */}
                                            <div className={`w-20 h-28 ${book.coverColor} rounded-xl flex items-center justify-center text-4xl shadow-inner shrink-0 relative overflow-hidden`}>
                                                <img src={book.icon} alt={book.title} className="w-2/3 object-cover" />
                                                {/* Book spine effect */}
                                                <div className="absolute left-0 top-0 bottom-0 w-2 bg-black/10"></div>
                                            </div>

                                            {/* Info */}
                                            <div className="flex-1 min-w-0">
                                                <h3 className="text-base font-bold text-[#363853] mb-1 truncate">{book.title}</h3>
                                                <p className="text-xs text-gray-500 mb-2">{book.author}</p>

                                                {/* Progress */}
                                                <div className="space-y-1">
                                                    <div className="flex justify-between text-xs">
                                                        <span className="text-gray-400">{book.chapters.length} chương</span>
                                                        <span className="text-[#58CC02] font-bold">
                                                            {book.progress}%
                                                        </span>
                                                    </div>
                                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                                        <motion.div
                                                            className="h-full bg-[#58CC02] rounded-full"
                                                            initial={{ width: 0 }}
                                                            animate={{ width: `${book.progress}%` }}
                                                            transition={{ duration: 0.5 }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Read button */}
                                                <div className="mt-3 flex items-center text-[#1CB0F6] text-sm font-bold">
                                                    {book.progress === 0 ? 'Bắt đầu đọc' : book.progress === 100 ? 'Đọc lại' : 'Đọc tiếp'}
                                                    <span className="ml-1">→</span>
                                                </div>
                                            </div>
                                        </motion.button>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};

export default Education;
