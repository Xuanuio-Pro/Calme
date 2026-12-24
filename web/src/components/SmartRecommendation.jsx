import React, { useContext } from 'react';
import { moodsAPI } from '../api/moods';
import { NavigationContext } from '../contexts/NavigationContext';
import { useLoad } from '../hooks/useLoad';
import { recommend } from '../utils/recommend';

/** One suggestion from this week's moods. Hidden until the student has recorded some. */
const SmartRecommendation = () => {
    const navigate = useContext(NavigationContext);
    const { data } = useLoad(async () => recommend((await moodsAPI.getStats(7)).data?.stats), []);
    if (!data) return null;
    return (
        <button onClick={() => navigate(data.view)} className={`w-full rounded-[24px] p-5 flex items-center gap-4 text-left text-[#363853] ${data.color}`}>
            <span className="w-14 h-14 bg-white/60 rounded-2xl flex items-center justify-center text-2xl shrink-0" aria-hidden="true">{data.icon}</span>
            <span className="flex-1 min-w-0">
                <span className="block text-xs font-bold text-[#363853]/70">Gợi ý cho bạn</span>
                <span className="block font-bold text-lg">{data.title}</span>
                <span className="block text-sm text-[#363853]/80">{data.reason}</span>
            </span>
        </button>
    );
};

export default SmartRecommendation;
