import React, { useState } from 'react';
import AccountSecurity from '../components/AccountSecurity';
import ConfirmModal from '../components/ConfirmModal';
import { getFromStorage } from '../services/storage';

const AccountSettings = ({ onBack, onLogout }) => {
    const user = getFromStorage('user');

    const [modalConfig, setModalConfig] = useState({
        isOpen: false,
        type: 'danger',
        title: '',
        message: '',
        onConfirm: () => { }
    });

    const handleLogout = () => {
        setModalConfig({
            isOpen: true,
            type: 'default',
            title: 'Đăng xuất',
            message: 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản không?',
            onConfirm: () => {
                // Clear chat session when logging out
                localStorage.removeItem('calmi_session_id');
                localStorage.removeItem('calmi_chat_history');
                // Call the actual logout handler
                if (onLogout) {
                    onLogout();
                }
            }
        });
    };

    const handleDeleteAccount = () => {
        setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Xoá tài khoản',
            message: 'Hành động này không thể hoàn tác. Mọi dữ liệu của bạn sẽ bị xoá vĩnh viễn.',
            confirmText: 'Xoá vĩnh viễn',
            onConfirm: () => console.log('Deleting account...')
        });
    };

    const closeModal = () => {
        setModalConfig(prev => ({ ...prev, isOpen: false }));
    };

    return (
        <div className="flex flex-col h-full bg-[#F8F9FD] relative overflow-hidden animate-slide-in">
            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10 bg-white shadow-sm">
                <button onClick={onBack} className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center hover:bg-gray-200 transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-xl font-bold text-[#363853]">Tài khoản</h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 scrollbar-hide space-y-6">

                {/* Profile Section */}
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
                    <div className="flex items-center gap-4 mb-4">
                        <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-purple-200 bg-gradient-to-tr from-[#96A0DF] to-[#D6F1FF] flex items-center justify-center shadow-sm shrink-0">
                            <span className="text-2xl font-bold text-white uppercase">
                                {user?.full_name ? user.full_name.split(' ').pop().charAt(0) : 'U'}
                            </span>
                        </div>
                        <div className="flex-1 min-w-0">
                            <h3 className="font-bold text-lg text-[#363853] truncate">{user?.full_name || 'Người dùng'}</h3>
                            <p className="text-sm text-gray-500 truncate">{user?.email || 'Chưa cung cấp email'}</p>
                        </div>
                    </div>
                    <button className="w-full py-3 bg-[#EEF2FF] text-[#6C7AC9] rounded-xl font-bold text-sm hover:bg-[#E0E7FF] transition-colors">
                        Chỉnh sửa thông tin
                    </button>
                </div>

                <AccountSecurity />
                {/* Account Actions */}
                <div className="space-y-3">
                    <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider ml-1">Cài đặt chung</h3>

                    <button onClick={handleLogout} className="w-full p-4 bg-white rounded-2xl flex items-center justify-between shadow-sm border border-gray-100 active:scale-[0.98] transition-transform">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center text-xl text-gray-600">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
                            </div>
                            <span className="text-[#363853] font-bold">Đăng xuất</span>
                        </div>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                    </button>

                    <button onClick={handleDeleteAccount} className="w-full p-4 bg-white rounded-2xl flex items-center justify-between shadow-sm border border-gray-100 active:scale-[0.98] transition-transform">
                        <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-red-50 rounded-full flex items-center justify-center text-xl text-red-500">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="10" y1="11" x2="10" y2="17" /><line x1="14" y1="11" x2="14" y2="17" /></svg>
                            </div>
                            <span className="text-red-500 font-bold">Xoá tài khoản</span>
                        </div>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2"><path d="M9 18l6-6-6-6" /></svg>
                    </button>
                </div>

                <div className="text-center text-xs text-gray-400 mt-8">
                    Nobul Version 2.0.0
                </div>
            </div>

            <ConfirmModal
                isOpen={modalConfig.isOpen}
                onClose={closeModal}
                onConfirm={modalConfig.onConfirm}
                title={modalConfig.title}
                message={modalConfig.message}
                type={modalConfig.type}
                confirmText={modalConfig.confirmText || 'Xác nhận'}
            />
        </div>
    );
};

export default AccountSettings;
