import React, { useContext } from 'react';
import { motion } from 'framer-motion';
import { NavigationContext } from '../contexts/NavigationContext';

const News = ({ onBack }) => {
    const navigate = useContext(NavigationContext);

    return (
        <div className="flex flex-col h-full bg-[#fae8f3] relative overflow-hidden animate-slide-in">
            <div className="absolute top-[-20%] left-[-20%] w-[140%] h-[60%] bg-white rounded-[50%] blur-3xl pointer-events-none opacity-60"></div>

            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10">
                <button
                    onClick={onBack}
                    className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors"
                >
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold text-[#363853] truncate">
                    Tin tức
                </h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10 space-y-4">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[24px] p-6 shadow-sm flex flex-col items-center justify-center text-center mt-10"
                >
                    <div className="text-6xl mb-4 flex items-center justify-center">
                        <img src="/assets/newspaper_1023053.png" alt="news" className='w-28' />
                    </div>
                    <h2 className="text-xl font-bold text-[#363853] mb-2">Góc tin tức và kỹ năng</h2>
                    <p className="text-[#363853]/70 text-sm">
                        Những bài viết, tính năng mới và chia sẻ bổ ích sẽ sớm được cập nhật tại đây. Cùng đón chờ nhé!
                    </p>
                </motion.div>

                {/* Placeholder cho bài viết tương lai */}
                <div className="pt-4 space-y-3">
                    <h3 className="font-bold text-[#363853] text-sm ml-2">Đang tải tin tức...</h3>
                    {[1, 2, 3].map((item, index) => (
                        <motion.div
                            key={item}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className="bg-white/60 backdrop-blur border border-white/40 rounded-2xl p-4 flex gap-4 animate-pulse"
                        >
                            <div className="w-16 h-16 bg-[#e0e0e0]/50 rounded-xl shrink-0"></div>
                            <div className="flex-1 flex flex-col justify-center gap-2">
                                <div className="h-4 bg-[#e0e0e0]/50 rounded w-full"></div>
                                <div className="h-3 bg-[#e0e0e0]/50 rounded w-2/3"></div>
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default News;
