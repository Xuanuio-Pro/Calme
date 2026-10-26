import React from 'react';

const DailyMessage = () => {
    return (
        <div className="px-6 mt-6">
            <h2 className="text-[#363853] font-bold text-[20px] mb-4">Thông điệp mỗi ngày</h2>
            <div className="relative p-6 bg-[#D6F1FF] rounded-[24px] border-[1.5px] border-[#363853] overflow-hidden">
                {/* Simple decorative blur */}
                <div className="absolute top-[-20px] right-[-20px] w-48 h-48 bg-[#BCE4FF] rounded-full blur-2xl opacity-60 pointer-events-none"></div>

                <div className="relative z-10">
                    {/* Quote mark - using a text fallback or the svg if it matches color */}
                    <div className="mb-2">
                        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M10 11L8 11C7.44772 11 7 11.4477 7 12V15C7 15.5523 7.44772 16 8 16H10C10.5523 16 11 15.5523 11 15V12C11 11.4477 10.5523 11 10 11Z" stroke="#8FBFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M17 11L15 11C14.4477 11 14 11.4477 14 12V15C14 15.5523 14.4477 16 15 16H17C17.5523 16 18 15.5523 18 15V12C18 11.4477 17.5523 11 17 11Z" stroke="#8FBFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M8 11V9C8 7.89543 8.89543 7 10 7" stroke="#8FBFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M15 11V9C15 7.89543 15.8954 7 17 7" stroke="#8FBFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </div>

                    <p className="text-[#363853] text-[20px] font-bold leading-relaxed">
                        Không ai có quyền làm bạn tổn thương, kể cả bằng lời nói.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default DailyMessage;
