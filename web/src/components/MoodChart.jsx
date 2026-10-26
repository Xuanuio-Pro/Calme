import React from 'react';
import { moodOptions } from '../services/moodService';
import { useMood } from '../contexts/MoodContext.jsx';

const MoodChart = ({ onCheckIn, variant = 'default', onClick }) => {
    const { moodStats } = useMood();

    const isHome = variant === 'home';

    const containerClasses = `
        ${isHome
            ? "bg-[#FFFBF0] rounded-[32px] p-6 border-[2px] border-[#363853] mb-6 relative overflow-hidden"
            : "bg-white rounded-[32px] p-6 shadow-sm border border-[#363853]/10 mb-6"}
        ${onClick ? "cursor-pointer active:scale-[0.99] transition-transform" : ""}
    `;

    return (
        <div className={containerClasses} onClick={onClick}>
            {isHome && (
                /* Decor for Home variant similar to feature card */
                <>
                    <img src="/assets/fi-sr-smile.svg" className="absolute right-[-10px] top-[-10px] w-24 h-24 opacity-10 rotate-12 pointer-events-none" alt="decor" />
                </>
            )}

            <div className="flex justify-between items-center mb-4 relative z-10">
                <h3 className="text-lg font-bold text-[#363853]">Cảm xúc tuần này</h3>
                {onCheckIn && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onCheckIn();
                        }}
                        className={`text-xs font-bold px-3 py-1 rounded-full shadow-md active:scale-95 transition-transform ${isHome ? 'bg-[#363853] text-white' : 'bg-[#FF7D99] text-white'}`}
                    >
                        + Check-in
                    </button>
                )}
            </div>
            <div className={`flex justify-between items-end h-28 px-2 gap-2 border-b ${isHome ? 'border-[#363853]/10' : 'border-gray-100'} pb-2 relative z-10`}>
                {moodStats.map((stat, i) => (
                    <div key={i} className="flex flex-col items-center gap-2 w-full h-full justify-end">
                        <div
                            className={`w-full rounded-t-lg relative group transition-all duration-500 hover:opacity-80 flex items-start justify-center pt-1 ${stat.value > 0 ? 'bg-gradient-to-t from-white/30' : 'bg-[#363853]/5'}`}
                            style={{
                                height: `${Math.max(stat.value, 15)}%`,
                                backgroundColor: stat.value > 0 ? (moodOptions.find(o => o.value === stat.value)?.color || '#FFE2E9') : undefined
                            }}
                        >
                            {stat.value > 0 && (
                                (() => {
                                    const emojiStr = moodOptions.find(o => o.value === stat.value)?.emoji;
                                    if (emojiStr === 'excellent') return <img src="/assets/e9.png" alt="excellent" className="w-10 object-contain" />;
                                    if (emojiStr === 'happy') return <img src="/assets/e2.png" alt="happy" className="w-10 object-contain" />;
                                    if (emojiStr === 'normal') return <img src="/assets/e8.png" alt="normal" className="w-10 object-contain" />;
                                    if (emojiStr === 'sad') return <img src="/assets/e5.png" alt="sad" className="w-10 object-contain" />;
                                    if (emojiStr === 'angry') return <img src="/assets/e7.png" alt="angry" className="w-10 object-contain" />;
                                    return <span className="text-xs">{emojiStr}</span>;
                                })()
                            )}
                        </div>
                        <span className={`text-[10px] font-bold ${isHome ? 'text-[#363853]/60' : 'text-gray-400'}`}>{stat.dayName}</span>
                    </div>
                ))}
            </div>

            {/* Color Legend */}
            {/* <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-2 justify-items-start px-4 relative z-10">
                {moodOptions.map((option) => (
                    <div key={option.value} className="flex items-center gap-1.5">
                        {option.emoji === 'excellent' ? <img src="/assets/e9.png" alt="excellent" className="w-8 object-contain" /> :
                            option.emoji === 'happy' ? <img src="/assets/e2.png" alt="happy" className="w-8 object-contain" /> :
                                option.emoji === 'normal' ? <img src="/assets/e8.png" alt="normal" className="w-8 object-contain" /> :
                                    option.emoji === 'sad' ? <img src="/assets/e5.png" alt="sad" className="w-8 object-contain" /> :
                                        option.emoji === 'angry' ? <img src="/assets/e7.png" alt="angry" className="w-8 object-contain" /> :
                                            <div className="w-4 h-4 rounded-full" style={{ backgroundColor: option.color }}></div>
                        }
                        <span className={`text-[10px] font-medium whitespace-nowrap ${isHome ? 'text-[#363853]/70' : 'text-gray-500'}`}>{option.label}</span>
                    </div>
                ))}
            </div> */}
        </div >
    );
};

export default MoodChart;
