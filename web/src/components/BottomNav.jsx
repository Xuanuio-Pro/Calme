import React, { useContext } from 'react';
import { NavigationContext } from '../contexts/NavigationContext';

const BottomNav = ({ currentView }) => {
    const setView = useContext(NavigationContext);

    return (
        <div className="bg-white rounded-[30px] shadow-[0_10px_40px_rgba(0,0,0,0.08)] px-4 py-3 flex items-center justify-between z-50">
            <NavItem
                icon={currentView === 'home' ? "/assets/COCO/Bold/Home.svg" : "/assets/COCO/Line/Home.svg"}
                label="Trang chủ"
                isActive={currentView === 'home'}
                onClick={() => setView('home')}
            />
            <NavItem
                icon={currentView === 'calmi-chat' ? "/assets/COCO/Bold/Mobile.svg" : "/assets/COCO/Line/Mobile.svg"}
                label="Calmi AI"
                isActive={currentView === 'calmi-chat'}
                onClick={() => setView('calmi-chat')}
            />

            {/* Floating Action Center Button - SOS */}
            <div className="relative group">
                <button
                    onClick={() => setView('emergency-contacts')}
                    className={`w-[72px] h-[72px] rounded-full flex items-center justify-center shadow-[0_8px_20px_rgba(255,107,107,0.4)] border-[6px] border-[#F8F9FD] active:scale-95 transition-transform ${currentView === 'emergency-contacts' ? 'bg-[#FF6B6B]' : 'bg-[#FF6B6B]'}`}
                >
                    <img src="/assets/sos_2760493.svg" className="w-10 h-10 object-contain brightness-0 invert" alt="SOS" />
                </button>
            </div>

            <NavItem
                icon={currentView === 'education' ? "/assets/COCO/Bold/Star.svg" : "/assets/COCO/Line/Star.svg"}
                label="Học tập"
                isActive={currentView === 'education'}
                onClick={() => setView('education')}
            />
            <NavItem
                icon={currentView === 'profile' ? "/assets/COCO/Bold/User.svg" : "/assets/COCO/Line/User.svg"}
                label="Hồ sơ"
                isActive={currentView === 'profile'}
                onClick={() => setView('profile')}
            />
        </div>
    );
};

const NavItem = ({ icon, label, onClick, isActive }) => (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 w-14 active:scale-95 transition-transform group relative">
        <div className={`transition-all duration-300 ${isActive ? 'opacity-100 scale-110' : 'opacity-50 group-hover:opacity-80'}`}>
            <img src={icon} className="w-7 h-7" alt={label} />
        </div>
        <span className={`whitespace-nowrap text-[11px] font-bold transition-all duration-300 ${isActive ? 'text-[#363853] opacity-100' : 'text-[#363853] opacity-60'}`}>
            {label}
        </span>
        {isActive && (
            <div className="absolute -bottom-2 w-1 h-1 bg-[#363853] rounded-full animate-bounce"></div>
        )}
    </button>
);

export default BottomNav;
