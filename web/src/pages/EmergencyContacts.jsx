import React, { useState, useEffect } from 'react';
import apiClient from '../api/client';
import { addContact, deleteContact, getContacts, isValidPhone, phoneLink, refreshContacts } from '../services/contactService';

import ConfirmModal from '../components/ConfirmModal';

const EmergencyContacts = ({ onBack }) => {
    const [contacts, setContacts] = useState(getContacts);
    const [error, setError] = useState('');
    const [isAdding, setIsAdding] = useState(false);
    const [newContact, setNewContact] = useState({ name: '', phone: '', avatar: '👤' });
    const [modalConfig, setModalConfig] = useState({
        isOpen: false,
        type: 'danger',
        title: '',
        message: '',
        onConfirm: () => { }
    });

    useEffect(() => {
        // The saved numbers are already on screen, so a failed refresh needs no message.
        refreshContacts(() => apiClient.get('/api/v1/emergency-contacts/for-location')).then(setContacts).catch(() => {});
    }, []);

    const handleAdd = () => {
        if (!newContact.name.trim() || !isValidPhone(newContact.phone)) {
            setError('Hãy nhập tên và số điện thoại đúng.');
            return;
        }
        setContacts(addContact({ ...newContact, name: newContact.name.trim(), phone: newContact.phone.trim() }));
        setNewContact({ name: '', phone: '', avatar: '👤' });
        setError('');
        setIsAdding(false);
    };

    const handleDelete = (id) => {
        setModalConfig({
            isOpen: true,
            type: 'danger',
            title: 'Xóa liên hệ',
            message: 'Bạn có chắc chắn muốn xóa số điện thoại này không?',
            onConfirm: () => setContacts(deleteContact(id))
        });
    };

    const closeModal = () => {
        setModalConfig(prev => ({ ...prev, isOpen: false }));
    };

    return (
        <div className="flex flex-col h-full bg-[#FFE2E9] relative overflow-hidden animate-slide-in">
            {/* Background */}
            <div className="absolute top-[-50px] right-[-50px] w-64 h-64 bg-white/30 rounded-full blur-3xl pointer-events-none"></div>

            {/* Header */}
            <div className="px-6 py-6 flex items-center gap-4 relative z-10">
                <button onClick={onBack} className="w-10 h-10 bg-white/50 backdrop-blur rounded-full flex items-center justify-center hover:bg-white transition-colors">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold text-[#363853]">Danh bạ khẩn cấp</h1>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-32 scrollbar-hide relative z-10 space-y-4">
                <div className="bg-white/60 p-4 rounded-xl text-sm text-[#363853] border border-pink-200">
                    🆘 Bấm nút gọi để liên lạc ngay khi bạn gặp nguy hiểm. Số bạn tự thêm chỉ lưu trên điện thoại này.
                </div>

                {contacts.map((contact) => (
                    <div key={contact.id} className="bg-white rounded-[24px] p-4 flex items-center justify-between shadow-sm animate-slide-up">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-[#FFE2E9] rounded-full flex items-center justify-center text-2xl border-2 border-white shadow-sm">
                                {contact.avatar}
                            </div>
                            <div>
                                <h3 className="text-[#363853] font-bold text-lg">{contact.name}</h3>
                                <p className="text-[#363853]/60 font-bold">{contact.phone}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {contact.type !== 'hotline' && (
                                <button onClick={() => handleDelete(contact.id)} aria-label={`Xóa ${contact.name}`} className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-red-500">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                                </button>
                            )}
                            <a href={phoneLink(contact.phone)} aria-label={`Gọi ${contact.name}`} className="w-12 h-12 bg-[#FF7D99] rounded-full flex items-center justify-center text-white shadow-lg shadow-pink-300 active:scale-95 transition-transform animate-pulse">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                            </a>
                        </div>
                    </div>
                ))}

                {isAdding ? (
                    <div className="bg-white rounded-[24px] p-4 border-2 border-dashed border-pink-300 animate-slide-up">
                        <input
                            type="text"
                            placeholder="Tên (Ví dụ: Chị gái)"
                            className="w-full p-3 bg-[#F8F9FD] rounded-xl mb-3 outline-none focus:ring-2 focus:ring-pink-200"
                            value={newContact.name}
                            onChange={e => setNewContact({ ...newContact, name: e.target.value })}
                        />
                        <input
                            type="tel"
                            placeholder="Số điện thoại"
                            className="w-full p-3 bg-[#F8F9FD] rounded-xl mb-3 outline-none focus:ring-2 focus:ring-pink-200"
                            value={newContact.phone}
                            onChange={e => setNewContact({ ...newContact, phone: e.target.value })}
                        />
                        {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}
                        <div className="flex gap-2">
                            <button onClick={() => { setIsAdding(false); setError(''); }} className="flex-1 py-3 text-[#363853] font-bold bg-gray-100 rounded-xl">Hủy</button>
                            <button onClick={handleAdd} className="flex-1 py-3 text-white font-bold bg-[#FF7D99] rounded-xl shadow-lg shadow-pink-200">Lưu</button>
                        </div>
                    </div>
                ) : (
                    <button onClick={() => setIsAdding(true)} className="w-full py-4 border-2 border-dashed border-pink-300 text-pink-400 font-bold rounded-[24px] hover:bg-white/40 transition-colors flex items-center justify-center gap-2">
                        <span className="text-xl">+</span> Thêm số liên lạc
                    </button>
                )}

            </div>

            <ConfirmModal
                isOpen={modalConfig.isOpen}
                onClose={closeModal}
                onConfirm={modalConfig.onConfirm}
                title={modalConfig.title}
                message={modalConfig.message}
                type={modalConfig.type}
                confirmText="Xóa"
            />
        </div>
    );
};

export default EmergencyContacts;
