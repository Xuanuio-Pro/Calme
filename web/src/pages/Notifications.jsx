import React, { useState, useContext } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { NavigationContext } from '../contexts/NavigationContext';

const NotificationModal = ({ isOpen, onClose, notification }) => {
    if (!notification) return null;

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={{ scale: 0.9, opacity: 0, y: 20 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        exit={{ scale: 0.9, opacity: 0, y: 20 }}
                        className="bg-white rounded-[32px] p-6 w-full max-w-sm relative z-10 shadow-xl"
                    >
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mb-4 ${notification.color} bg-opacity-20`}>
                            {notification.icon}
                        </div>
                        <h3 className="text-xl font-bold text-[#363853] mb-2">{notification.title}</h3>
                        <p className="text-sm text-gray-400 font-medium mb-4">{notification.time}</p>
                        <div className="bg-gray-50 rounded-2xl p-4 mb-6 text-gray-600 leading-relaxed text-sm">
                            {notification.fullContent || notification.message}
                        </div>
                        <button
                            onClick={onClose}
                            className="w-full py-3 rounded-xl bg-[#363853] text-white font-bold text-sm active:scale-95 transition-transform"
                        >
                            Đóng
                        </button>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
};

const Notifications = ({ onBack }) => {
    const navigate = useContext(NavigationContext);
    const [selectedNotification, setSelectedNotification] = useState(null);

    const notifications = [
        {
            id: 1,
            title: "Check-in cảm xúc",
            message: "Đừng quên ghi lại cảm xúc của mình hôm nay nhé!",
            fullContent: "Việc ghi lại cảm xúc hàng ngày giúp bạn hiểu rõ bản thân hơn. Hãy dành 1 phút để check-in ngay nhé!",
            time: "08:00 Sáng nay",
            unread: true,
            icon: "📝",
            color: "bg-blue-100 text-blue-500",
            type: 'navigation',
            payload: 'mood-detail' // Assuming mood checking is the main chart, or profile. Let's send to mood-history/detail logic or simply 'home' if checkin is there. Currently checkin is on Profile/Home. Let's link to 'profile' for checkin.
        },
        {
            id: 2,
            title: "Bài học mới",
            message: "Có bài học mới 'Kiềm chế nóng giận' đang chờ bạn.",
            time: "Hôm qua",
            unread: false,
            icon: "📚",
            color: "bg-purple-100 text-purple-500",
            type: 'navigation',
            payload: 'education'
        },
        {
            id: 3,
            title: "Phản hồi từ hộp thư",
            message: "Thầy cô đã trả lời thư của bạn. Vào xem ngay nhé!",
            fullContent: "Chào con, thầy cô đã nhận được chia sẻ của con về việc khó hòa nhập với các bạn. Thầy cô rất hiểu cảm giác này...",
            time: "2 ngày trước",
            unread: false,
            icon: "💌",
            color: "bg-pink-100 text-pink-500",
            type: 'detail'
        }
    ];

    const handleNotificationClick = (notif) => {
        if (notif.type === 'navigation' && notif.payload) {
            // Special handling if we need to pass params, but basics first
            // If checking in, usually it's on Profile or Home. Let's send to Profile for now as user requested check-in flow recently there or maybe Home.
            // Actually 'mood-detail' was added recently. Let's try 'profile' where button is.
            const target = notif.payload === 'mood-detail' ? 'profile' : notif.payload;
            navigate(target);
        } else if (notif.type === 'detail') {
            setSelectedNotification(notif);
        }
    };

    return (
        <div className="flex flex-col h-full bg-[#F8F9FD] relative overflow-hidden animate-slide-in">
            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 bg-white shadow-sm sticky top-0 z-10">
                <button onClick={onBack} className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-xl font-bold text-[#363853]">Thông báo</h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="space-y-4">
                    {notifications.map(notif => (
                        <button
                            key={notif.id}
                            onClick={() => handleNotificationClick(notif)}
                            className={`w-full text-left bg-white p-4 rounded-2xl shadow-sm border transition-transform active:scale-95 flex gap-4 ${notif.unread ? 'border-blue-200 bg-blue-50/30' : 'border-gray-100'}`}
                        >
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl shrink-0 ${notif.color}`}>
                                {notif.icon}
                            </div>
                            <div className="flex-1">
                                <div className="flex justify-between items-start mb-1">
                                    <h3 className={`font-bold ${notif.unread ? 'text-[#363853]' : 'text-gray-500'}`}>{notif.title}</h3>
                                    <span className="text-xs text-gray-400">{notif.time}</span>
                                </div>
                                <p className="text-sm text-gray-600 leading-relaxed line-clamp-2">{notif.message}</p>
                            </div>
                            {notif.unread && (
                                <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 shrink-0"></div>
                            )}
                        </button>
                    ))}
                    <div className="text-center py-6">
                        <p className="text-xs text-gray-400">Bạn đã xem hết thông báo</p>
                    </div>
                </div>
            </div>

            <NotificationModal
                isOpen={!!selectedNotification}
                notification={selectedNotification}
                onClose={() => setSelectedNotification(null)}
            />
        </div>
    );
};

export default Notifications;
