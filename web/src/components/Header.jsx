import React, { useContext } from 'react';
import { NavigationContext } from '../contexts/NavigationContext';
import { getFromStorage } from '../services/storage';

const Header = () => {
    const setView = useContext(NavigationContext);
    const user = getFromStorage('user');
    // console.log(user);


    return (
        <div className="flex items-center justify-between px-6 py-4 bg-white">
            <div
                onClick={() => setView('profile')}
                className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
            >
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-purple-200 bg-gradient-to-tr from-[#96A0DF] to-[#D6F1FF] flex items-center justify-center shadow-sm">
                    <span className="text-xl font-bold text-white uppercase">
                        {user?.full_name ? user.full_name.split(' ').pop().charAt(0) : 'U'}
                    </span>
                </div>
                <div>
                    <p className="text-sm text-gray-500 font-medium">Xin chào</p>
                    <p className="text-lg font-bold text-gray-800">{user?.full_name}</p>
                </div>
            </div>
            <div className="flex items-center gap-4">
                <button
                    onClick={() => setView('notifications')}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-gray-50 hover:bg-gray-100 transition-colors shadow-sm active:scale-95"
                >
                    <img src="/assets/COCO/Bold/Notification%20-%202.svg" alt="Thông báo" className="w-6 h-6" />
                </button>
                <button
                    onClick={() => setView('account-settings')}
                    className="w-10 h-10 flex items-center justify-center rounded-full bg-gray-50 hover:bg-gray-100 transition-colors shadow-sm active:scale-95"
                >
                    <img src="/assets/COCO/Bold/Setting%20-%203.svg" alt="Cài đặt" className="w-6 h-6" />
                </button>
            </div>
        </div>
    );
};

export default Header;
