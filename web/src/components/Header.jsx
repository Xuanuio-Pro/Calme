import React, { useContext } from 'react';
import { NavigationContext } from '../contexts/NavigationContext';
import { getFromStorage } from '../services/storage';
import { useLoad } from '../hooks/useLoad';
import notificationsAPI from '../api/notifications';

const Header = () => {
    const setView = useContext(NavigationContext);
    const user = getFromStorage('user');
    const { data: unread } = useLoad(async () => (await notificationsAPI.unreadCount(user.id)).data.unread_count, []);

    return (
        <div className="flex items-center justify-between px-6 py-4 bg-white">
            <button
                onClick={() => setView('profile')}
                className="flex items-center gap-3 text-left min-w-0"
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
            </button>
            <div className="flex items-center gap-4 shrink-0">
                <button
                    onClick={() => setView('notifications')}
                    aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
                    className="relative w-10 h-10 flex items-center justify-center rounded-full bg-gray-50 hover:bg-gray-100 transition-colors shadow-sm active:scale-95"
                >
                    <img src="/assets/COCO/Bold/Notification%20-%202.svg" alt="" className="w-6 h-6" />
                    {unread > 0 && <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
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
