import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Book Reader Component with Page Flip Animation
 * Features: Swipe to flip, Page curl effect, Progress tracking
 */
const BookReader = ({ book, onClose, onProgressUpdate }) => {
    // Continue where the student stopped; a finished book starts again.
    const [currentPage, setCurrentPage] = useState(() => {
        const pages = book?.chapters?.length || 1;
        const read = Math.round(((book?.progress || 0) / 100) * pages);
        return read >= pages ? 0 : Math.max(0, read - 1);
    });
    const [isFlipping, setIsFlipping] = useState(false);
    const [flipDirection, setFlipDirection] = useState(null);

    const chapters = book?.chapters || [];
    const totalPages = chapters.length;

    useEffect(() => {
        if (totalPages) onProgressUpdate?.(book.id, Math.round(((currentPage + 1) / totalPages) * 100));
    }, [currentPage]); // eslint-disable-line react-hooks/exhaustive-deps

    // Convert markdown-like content to JSX
    const renderContent = (content) => {
        if (!content) return null;

        return content.split('\n').map((line, index) => {
            // Headers
            if (line.startsWith('**') && line.endsWith('**')) {
                return (
                    <h3 key={index} className="text-lg font-bold text-[#363853] mt-4 mb-2">
                        {line.replace(/\*\*/g, '')}
                    </h3>
                );
            }

            // Emoji headers
            if (line.match(/^(?:🔐|👤|💔|🖐|👥|🩱|🎭|🌊|💬|🌟|👋|🐢|🎨|⚠|❤|📱|💡|⭐|🚨|🔔|📝|🤝)/u)) {
                return (
                    <h3 key={index} className="text-xl font-bold text-[#363853] mt-4 mb-3 flex items-center gap-2">
                        {line.replace(/\*\*/g, '')}
                    </h3>
                );
            }

            // Bullet points with emoji
            if (line.match(/^(?:✅|❌|🚫|➡)/u)) {
                return (
                    <p key={index} className="text-[#363853]/90 leading-relaxed pl-2 py-1">
                        {line}
                    </p>
                );
            }

            // Divider
            if (line === '---') {
                return <hr key={index} className="my-4 border-gray-200" />;
            }

            // Empty lines
            if (line.trim() === '') {
                return <div key={index} className="h-2" />;
            }

            // Regular text
            return (
                <p key={index} className="text-[#363853]/80 leading-relaxed text-[15px]">
                    {line.replace(/\*\*/g, '')}
                </p>
            );
        });
    };

    const goToNextPage = () => {
        if (currentPage < totalPages - 1 && !isFlipping) {
            setFlipDirection('next');
            setIsFlipping(true);
            setTimeout(() => {
                setCurrentPage(prev => prev + 1);
                setIsFlipping(false);
            }, 300);
        }
    };

    const goToPrevPage = () => {
        if (currentPage > 0 && !isFlipping) {
            setFlipDirection('prev');
            setIsFlipping(true);
            setTimeout(() => {
                setCurrentPage(prev => prev - 1);
                setIsFlipping(false);
            }, 300);
        }
    };

    // Swipe handling
    const handleDragEnd = (event, info) => {
        if (info.offset.x < -50) {
            goToNextPage();
        } else if (info.offset.x > 50) {
            goToPrevPage();
        }
    };

    if (!book || !chapters.length) {
        return (
            <div className="fixed inset-0 bg-[#F5F0E6] z-50 flex items-center justify-center">
                <p className="text-gray-500">Không có nội dung để hiển thị</p>
            </div>
        );
    }

    const currentChapter = chapters[currentPage];

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#F5F0E6] z-50 flex flex-col"
        >
            {/* Header */}
            <div className="bg-white/80 backdrop-blur-sm px-4 py-3 flex items-center gap-4 border-b border-gray-200">
                <button
                    onClick={onClose}
                    aria-label="Đóng sách"
                    className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center hover:bg-gray-200 transition-colors"
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2">
                        <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                </button>

                <div className="flex-1 text-center">
                    <h1 className="font-bold text-[#363853] truncate">{book.title}</h1>
                    <p className="text-xs text-gray-500">
                        Trang {currentPage + 1} / {totalPages}
                    </p>
                </div>

                <div className="w-10 h-10 flex items-center justify-center text-2xl">
                    {/* {book.icon} */}
                </div>
            </div>

            {/* Progress bar */}
            <div className="h-1 bg-gray-200">
                <motion.div
                    className="h-full bg-[#58CC02]"
                    initial={{ width: 0 }}
                    animate={{ width: `${((currentPage + 1) / totalPages) * 100}%` }}
                    transition={{ duration: 0.3 }}
                />
            </div>

            {/* Book content area */}
            <div className="flex-1 relative overflow-hidden">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={currentPage}
                        initial={{
                            rotateY: flipDirection === 'next' ? 90 : -90,
                            opacity: 0
                        }}
                        animate={{
                            rotateY: 0,
                            opacity: 1
                        }}
                        exit={{
                            rotateY: flipDirection === 'next' ? -90 : 90,
                            opacity: 0
                        }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        drag="x"
                        dragConstraints={{ left: 0, right: 0 }}
                        dragElastic={0.1}
                        onDragEnd={handleDragEnd}
                        className="absolute inset-0 p-4"
                        style={{ perspective: 1000 }}
                    >
                        {/* Page */}
                        <div className="h-full bg-white rounded-2xl shadow-lg overflow-hidden flex flex-col">
                            {/* Chapter title */}
                            <div className={`${book.coverColor} p-4`}>
                                <h2 className="text-xl font-bold text-white drop-shadow">
                                    {currentChapter.title}
                                </h2>
                            </div>

                            {/* Content */}
                            <div className="flex-1 overflow-y-auto p-5 scrollbar-hide">
                                {renderContent(currentChapter.content)}
                            </div>

                            {/* Page number */}
                            <div className="text-center py-3 text-gray-400 text-sm border-t border-gray-100">
                                — {currentPage + 1} —
                            </div>
                        </div>
                    </motion.div>
                </AnimatePresence>

                {/* Page flip hint overlay */}
                <div className="absolute inset-y-0 left-0 w-16 flex items-center justify-start pl-2 pointer-events-none">
                    {currentPage > 0 && (
                        <motion.div
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 0.3, x: 0 }}
                            className="text-gray-400"
                        >
                            ‹
                        </motion.div>
                    )}
                </div>
                <div className="absolute inset-y-0 right-0 w-16 flex items-center justify-end pr-2 pointer-events-none">
                    {currentPage < totalPages - 1 && (
                        <motion.div
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 0.3, x: 0 }}
                            className="text-gray-400"
                        >
                            ›
                        </motion.div>
                    )}
                </div>
            </div>

            {/* Navigation buttons */}
            <div className="bg-white border-t border-gray-200 p-4 flex gap-3">
                <button
                    onClick={goToPrevPage}
                    disabled={currentPage === 0}
                    className={`flex-1 py-3 rounded-xl font-bold transition-all ${currentPage > 0
                            ? 'bg-gray-100 text-[#363853] active:scale-95'
                            : 'bg-gray-50 text-gray-300 cursor-not-allowed'
                        }`}
                >
                    ← Trang trước
                </button>
                <button
                    onClick={goToNextPage}
                    disabled={currentPage === totalPages - 1}
                    className={`flex-1 py-3 rounded-xl font-bold transition-all ${currentPage < totalPages - 1
                            ? 'bg-[#58CC02] text-white shadow-[0_4px_0_#46a302] active:shadow-none active:translate-y-1'
                            : 'bg-[#58CC02]/50 text-white/50 cursor-not-allowed'
                        }`}
                >
                    Trang sau →
                </button>
            </div>

            {/* Completion modal */}
            <AnimatePresence>
                {currentPage === totalPages - 1 && (
                    <motion.div
                        initial={{ opacity: 0, y: 50 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 50 }}
                        className="absolute bottom-24 left-4 right-4 bg-gradient-to-r from-yellow-400 to-orange-400 rounded-2xl p-4 shadow-lg"
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-3xl">🎉</span>
                            <div className="flex-1">
                                <h3 className="font-bold text-white">Hoàn thành!</h3>
                                <p className="text-white/80 text-sm">Bạn đã đọc xong cuốn sách này</p>
                            </div>
                            <button
                                onClick={onClose}
                                className="bg-white/20 px-4 py-2 rounded-xl text-white font-bold text-sm"
                            >
                                Đóng
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default BookReader;
