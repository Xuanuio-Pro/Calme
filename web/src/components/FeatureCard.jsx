import React from 'react';

const FeatureCard = ({ title, subtitle, icon, bgIcon, bgColor, iconColor }) => {
    return (
        <div className={`${bgColor} rounded-[32px] p-5 aspect-square border-[2px] border-[#363853] relative overflow-hidden flex flex-col transition-transform active:scale-95 duration-200`}>
            <div className="flex justify-between items-start mb-auto">
                <div className="w-14 h-14 bg-white rounded-[20px] flex items-center justify-center border-[1.5px] border-[#EBEBF0] shadow-sm">
                    {/* If icon is string, img. If component, render. */}
                    <img src={icon} className="w-8 h-8" alt="icon" />
                </div>
                {/* Background Decoration Icon */}
                <img src={bgIcon} className="w-8 h-8 opacity-100 mix-blend-multiply absolute right-6 top-6" alt="decor" />
            </div>

            <div className="mt-2">
                <h3 className="text-[#363853] text-[18px] font-bold leading-tight">{title}</h3>
                <p className="text-[#363853]/60 text-[14px] font-medium mt-1">{subtitle}</p>
            </div>
        </div>
    );
};

export default FeatureCard;
