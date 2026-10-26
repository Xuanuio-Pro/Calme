import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getCurrentUser } from '../api/auth';
import notificationsAPI from '../api/notifications';

const NOTIFICATION_STYLES = {
    REPORT_RECEIVED: { icon: '💌', color: 'bg-pink-100 text-pink-500' },
};
const DEFAULT_STYLE = { icon: '🔔', color: 'bg-blue-100 text-blue-500' };

const formatTime = (iso) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
        ? ''
        : date.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
};

const toViewModel = (n) => ({
    ...(NOTIFICATION_STYLES[n.type] || DEFAULT_STYLE),
    id: n.id,
    title: n.title || 'Thông báo',
    message: n.content || '',
    time: formatTime(n.created_at),
    unread: !n.is_read,
});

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
                        <div className="bg-gray-50 rounded-2xl p-4 mb-6 text-gray-600 leading-relaxed text-sm whitespace-pre-line max-h-[50vh] overflow-y-auto">
                            {notification.message}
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
    const [selectedNotification, setSelectedNotification] = useState(null);
    const [notifications, setNotifications] = useState([]);
    const [status, setStatus] = useState('loading'); // loading | ready | error
    const userId = getCurrentUser()?.id;

    const load = useCallback(async () => {
        setStatus('loading');
        try {
            const response = await notificationsAPI.list(userId);
            setNotifications((response.data || []).map(toViewModel));
            setStatus('ready');
        } catch (error) {
            console.error('Load notifications failed:', error);
            setStatus('error');
        }
    }, [userId]);

    useEffect(() => { load(); }, [load]);

    const handleNotificationClick = async (notif) => {
        setSelectedNotification(notif);
        if (!notif.unread) return;
        try {
            await notificationsAPI.markRead(userId, [notif.id]);
            setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, unread: false } : n));
        } catch (error) {
            // Reading still works; the badge just stays until the next successful sync
            console.error('Mark notification read failed:', error);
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
                {status === 'loading' && (
                    <div className="space-y-4">
                        {[0, 1, 2].map(i => <div key={i} className="h-20 rounded-2xl bg-white animate-pulse" />)}
                    </div>
                )}

                {status === 'error' && (
                    <div className="text-center py-12">
                        <p className="text-sm text-gray-500 mb-4">Chưa tải được thông báo. Bạn kiểm tra mạng rồi thử lại nhé.</p>
                        <button onClick={load} className="px-6 py-3 rounded-xl bg-[#363853] text-white font-bold text-sm active:scale-95 transition-transform">
                            Thử lại
                        </button>
                    </div>
                )}

                {status === 'ready' && notifications.length === 0 && (
                    <div className="text-center py-12">
                        <p className="text-sm text-gray-400">Bạn chưa có thông báo nào.</p>
                    </div>
                )}

                {status === 'ready' && notifications.length > 0 && (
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
                                <div className="flex-1 min-w-0">
                                    <div className="flex justify-between items-start gap-2 mb-1">
                                        <h3 className={`font-bold ${notif.unread ? 'text-[#363853]' : 'text-gray-500'}`}>{notif.title}</h3>
                                        <span className="text-xs text-gray-400 shrink-0">{notif.time}</span>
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
                )}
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
