import React, { useState, useEffect, useContext } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getTopics, getFeaturedContent, mockQuizzes, mockBooks } from '../services/educationService';
import DuolingoQuiz from '../components/DuolingoQuiz';
import BookReader from '../components/BookReader';
import ManualBreathingExercise from '../components/ManualBreathingExercise';
import PoemExercise from '../components/PoemExercise';
import { NavigationContext } from '../contexts/NavigationContext';
import {
    IoBookOutline,
    IoSchoolOutline,
    IoRocketOutline,
    IoHeartOutline,
    IoSparklesOutline,
    IoLeafOutline
} from 'react-icons/io5';
import {
    HiOutlineSparkles,
    HiOutlineHeart,
    HiOutlineLightBulb
} from 'react-icons/hi2';
import { PiExamDuotone, PiBookOpenTextDuotone, PiFlowerLotusDuotone } from 'react-icons/pi';
import { LuBookOpen, LuPencilLine, LuBrain, LuWind } from 'react-icons/lu';

const Education = ({ onBack }) => {
    const navigate = useContext(NavigationContext);
    const [selectedTopic, setSelectedTopic] = useState(null);
    const [showQuiz, setShowQuiz] = useState(false);
    const [showBreathing, setShowBreathing] = useState(false);
    const [showPoem, setShowPoem] = useState(false);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [selectedBook, setSelectedBook] = useState(null);

    // Data States
    const [topics, setTopics] = useState([]);
    const [featuredContent, setFeaturedContent] = useState([]);
    const [books, setBooks] = useState(mockBooks);

    useEffect(() => {
        getTopics().then(setTopics);
        getFeaturedContent().then(setFeaturedContent);
    }, []);

    useEffect(() => {
        const timer = setInterval(() => {
            if (featuredContent.length > 0) {
                setCurrentSlide((prev) => (prev + 1) % featuredContent.length);
            }
        }, 5000);
        return () => clearInterval(timer);
    }, [featuredContent]);

    const handleBack = () => {
        if (showPoem) {
            setShowPoem(false);
        } else if (showBreathing) {
            setShowBreathing(false);
        } else if (showQuiz) {
            setShowQuiz(false);
        } else if (selectedTopic) {
            setSelectedTopic(null);
        } else {
            onBack();
        }
    };

    const handleStartQuiz = (topic) => {
        setSelectedTopic(topic);
        setShowQuiz(true);
    };

    const handleQuizComplete = (result) => {
        console.log('Quiz completed:', result);
        setShowQuiz(false);
        setSelectedTopic(null);
        // Could save result to API here
    };

    const handleBookProgressUpdate = (bookId, progressPercent) => {
        setBooks(prev => prev.map(book =>
            book.id === bookId
                ? { ...book, readPages: Math.round((progressPercent / 100) * book.pages) }
                : book
        ));
    };

    const getQuizQuestions = (topic) => {
        const quizType = topic?.quizType || 'bullying';
        return mockQuizzes[quizType] || mockQuizzes.bullying;
    };

    const getTitle = () => {
        if (showPoem) return "Bài tập viết thơ";
        if (showBreathing) return "Bài tập thở";
        if (showQuiz) return "Kiểm tra kiến thức";
        if (selectedTopic) return selectedTopic.title;
        return "Góc học tập";
    };

    // Show Book Reader
    if (selectedBook) {
        return (
            <BookReader
                book={selectedBook}
                onClose={() => setSelectedBook(null)}
                onProgressUpdate={handleBookProgressUpdate}
            />
        );
    }

    // Show Poem Exercise
    if (showPoem) {
        return (
            <PoemExercise
                onComplete={(result) => {
                    console.log('Poem completed:', result);
                    setShowPoem(false);
                }}
                onExit={() => setShowPoem(false)}
            />
        );
    }

    // Show Breathing Exercise
    if (showBreathing) {
        return (
            <ManualBreathingExercise
                onComplete={(result) => {
                    console.log('Breathing completed:', result);
                }}
                onClose={() => setShowBreathing(false)}
            />
        );
    }

    // Show Duolingo Quiz
    if (showQuiz && selectedTopic) {
        return (
            <DuolingoQuiz
                questions={getQuizQuestions(selectedTopic)}
                onComplete={handleQuizComplete}
                onExit={() => {
                    setShowQuiz(false);
                    setSelectedTopic(null);
                }}
            />
        );
    }

    return (
        <div className="flex flex-col h-full bg-[#D6F1FF] relative overflow-hidden animate-slide-in">
            <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[60%] bg-white rounded-[50%] blur-3xl pointer-events-none opacity-60"></div>

            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10">
                <button
                    onClick={handleBack}
                    className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold text-[#363853] truncate">
                    {getTitle()}
                </h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10">
                <AnimatePresence mode="wait">
                    {/* View 1: Topics List */}
                    {!selectedTopic && (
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
                                        {featuredContent.length > 0 && (
                                            <motion.div
                                                key={currentSlide}
                                                initial={{ opacity: 0, x: 50 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0, x: -50 }}
                                                transition={{ duration: 0.5, ease: "easeInOut" }}
                                                className="absolute inset-0 bg-white rounded-[32px] p-6 shadow-sm border border-[#D6F1FF] flex items-center justify-between overflow-hidden"
                                            >
                                                <div className="z-10 max-w-[60%]">
                                                    <span className={`${featuredContent[currentSlide].tagColor || 'bg-blue-100'} text-[#363853] text-xs font-bold px-3 py-1 rounded-full`}>
                                                        {featuredContent[currentSlide].tag || 'MỚI'}
                                                    </span>
                                                    <h3 className="text-xl font-bold text-[#363853] mt-2 leading-tight">
                                                        {featuredContent[currentSlide].title}
                                                    </h3>
                                                    <button className={`mt-3 text-sm text-[#363853] font-bold underline decoration-wavy ${featuredContent[currentSlide].btnColor || 'decoration-blue-400'}`}>
                                                        {featuredContent[currentSlide].subtitle || 'Đọc ngay'}
                                                    </button>
                                                </div>
                                                <div className={`absolute right-[-20px] bottom-[-20px] w-32 h-32 ${featuredContent[currentSlide].decorColor || 'bg-blue-50'} rounded-full blur-2xl`}></div>
                                                <div className="text-6xl animate-bob relative z-10">
                                                    {/* {featuredContent[currentSlide].icon} */}
                                                    <img src={featuredContent[currentSlide].image} alt="" className='w-20' />
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>
                                </div>
                                <div className="flex justify-center gap-2 mt-4">
                                    {featuredContent.map((_, idx) => (
                                        <button
                                            key={idx}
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
                                <div className="grid gap-3">
                                    {topics.map((t) => (
                                        <motion.button
                                            key={t.id}
                                            onClick={() => handleStartQuiz(t)}
                                            whileTap={{ scale: 0.98 }}
                                            className={`${t.color} rounded-[20px] p-4 border-2 ${t.borderColor} flex items-center gap-4 w-full text-left shadow-sm hover:shadow-md transition-shadow`}
                                        >
                                            <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center text-3xl shadow-sm shrink-0 text-[#96A0DF]">
                                                <LuBrain />
                                            </div>
                                            <div className="flex-1">
                                                <h3 className="text-[#363853] font-bold text-base">{t.title}</h3>
                                                <p className="text-[#363853]/60 text-sm">{t.desc}</p>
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
                                    onClick={() => setShowPoem(true)}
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
                                    onClick={() => setShowBreathing(true)}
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
                                        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-device-gamepad-2"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M12 5h3.5a5 5 0 0 1 0 10h-5.5l-4.015 4.227a2.3 2.3 0 0 1 -3.923 -2.035l1.634 -8.173a5 5 0 0 1 4.904 -4.019h3.4" /><path d="M14 15l4.07 4.284a2.3 2.3 0 0 0 3.925 -2.023l-1.6 -8.232" /><path d="M8 9v2" /><path d="M7 10h2" /><path d="M14 10h2" /></svg>
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-[#1B5E20] font-bold text-base">Quiz Candy Crush</h3>
                                        <p className="text-[#1B5E20]/70 text-sm">Chinh phục các cấp độ kiến thức</p>
                                    </div>
                                    {/* <div className="w-10 h-10 bg-[#58CC02] rounded-full flex items-center justify-center text-white shadow-[0_3px_0_#46a302]">
                                        <IoRocketOutline className="text-xl" />
                                    </div> */}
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
                                            onClick={() => setSelectedBook(book)}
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
                                                        <span className="text-gray-400">{book.pages} trang</span>
                                                        <span className="text-[#58CC02] font-bold">
                                                            {Math.round((book.readPages / book.pages) * 100)}%
                                                        </span>
                                                    </div>
                                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                                        <motion.div
                                                            className="h-full bg-[#58CC02] rounded-full"
                                                            initial={{ width: 0 }}
                                                            animate={{ width: `${(book.readPages / book.pages) * 100}%` }}
                                                            transition={{ duration: 0.5 }}
                                                        />
                                                    </div>
                                                </div>

                                                {/* Read button */}
                                                <div className="mt-3 flex items-center text-[#1CB0F6] text-sm font-bold">
                                                    {book.readPages === 0 ? 'Bắt đầu đọc' : 'Đọc tiếp'}
                                                    <span className="ml-1">→</span>
                                                </div>
                                            </div>
                                        </motion.button>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* Topic Detail View (before starting quiz) */}
                    {selectedTopic && !showQuiz && (
                        <motion.div
                            key="topic-detail"
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 20 }}
                            transition={{ duration: 0.3 }}
                            className="space-y-6"
                        >
                            {/* Topic Info Card */}
                            <div className={`${selectedTopic.color} rounded-[32px] p-6 border-2 ${selectedTopic.borderColor}`}>
                                <div className="flex items-center gap-4 mb-4">
                                    <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center text-5xl shadow-sm">
                                        {selectedTopic.icon}
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-bold text-[#363853]">{selectedTopic.title}</h2>
                                        <p className="text-[#363853]/60">{selectedTopic.desc}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Quiz Info */}
                            <div className="bg-white rounded-[24px] p-6 shadow-sm">
                                <h3 className="font-bold text-lg text-[#363853] mb-4">Thông tin bài kiểm tra</h3>

                                <div className="grid grid-cols-3 gap-4 mb-6">
                                    <div className="text-center p-3 bg-gray-50 rounded-xl">
                                        <div className="text-2xl mb-1">❓</div>
                                        <div className="text-xl font-bold text-[#363853]">5</div>
                                        <div className="text-xs text-gray-500">Câu hỏi</div>
                                    </div>
                                    <div className="text-center p-3 bg-gray-50 rounded-xl">
                                        <div className="text-2xl mb-1">❤️</div>
                                        <div className="text-xl font-bold text-[#363853]">5</div>
                                        <div className="text-xs text-gray-500">Mạng</div>
                                    </div>
                                    <div className="text-center p-3 bg-gray-50 rounded-xl">
                                        <div className="text-2xl mb-1">⭐</div>
                                        <div className="text-xl font-bold text-[#363853]">+50</div>
                                        <div className="text-xs text-gray-500">XP</div>
                                    </div>
                                </div>

                                <div className="bg-[#FFF7E6] p-4 rounded-xl border border-[#FFE4B5] mb-6">
                                    <div className="flex gap-3">
                                        <span className="text-xl">💡</span>
                                        <p className="text-sm text-[#B8860B]">
                                            Trả lời sai sẽ mất 1 tim. Hết tim thì phải làm lại từ đầu nhé!
                                        </p>
                                    </div>
                                </div>

                                <button
                                    onClick={() => setShowQuiz(true)}
                                    className="w-full py-4 bg-[#58CC02] text-white rounded-2xl font-bold text-lg shadow-[0_4px_0_#46a302] active:shadow-none active:translate-y-1 transition-all flex items-center justify-center gap-2"
                                >
                                    <span>Bắt đầu</span>
                                    <span className="text-xl">🚀</span>
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
};

export default Education;
