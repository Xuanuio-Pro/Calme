import React, { useState } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { Button, ListState, Notice, PageHeader, useAction } from '../components/ui';
import { accountAPI } from '../api/manage';
import { useMood } from '../contexts/MoodContext.jsx';
import { useLoad } from '../hooks/useLoad';

const FACTS = [
    ['Thư ẩn danh', 'Khi bật "Gửi ẩn danh", người nhận không thấy tên bạn. Máy chủ vẫn ghi nhận thư thuộc tài khoản nào để gửi phản hồi về cho bạn. Hãy tránh viết tên mình trong nội dung.'],
    ['Trò chuyện với Calmi', 'Thầy cô và nhà trường không đọc được nội dung. Nội dung được gửi đến dịch vụ AI để tạo câu trả lời.'],
    ['Khi bạn có thể gặp nguy hiểm', 'Nếu tin nhắn cho thấy bạn muốn tự làm đau mình, Calmi báo tên và lớp của bạn cho giáo viên quản lý để có người giúp bạn ngay. Những gì bạn đã viết không được gửi kèm.'],
    ['Đánh giá mức độ của thư', 'Nội dung và ảnh trong thư có thể được AI đọc để giúp người tiếp nhận biết thư nào cần xử lý trước.'],
    ['Nhật ký cảm xúc', 'Chỉ bạn xem được. Ghi chú có thể được gửi đến dịch vụ AI để viết nhận xét tuần cho bạn.'],
    ['Ảnh bạn gửi', 'Vị trí và thông tin máy ảnh ẩn trong ảnh được xóa trước khi lưu. Khuôn mặt và chữ trong ảnh vẫn còn.'],
];

const Privacy = ({ onBack }) => {
    const { data, error, loading, reload } = useLoad(() => accountAPI.dataSummary().then(r => r.data), []);
    const { refreshMoods } = useMood();
    const [confirm, setConfirm] = useState(null);
    const [message, setMessage] = useState('');
    const action = useAction();
    const remove = (name, request, after) => action.run(name, async () => {
        setMessage((await request()).message);
        after();
        reload();
    });

    return (
        <div className="flex flex-col h-full bg-[#F8F9FD] text-[#363853] relative overflow-hidden animate-slide-in">
            <PageHeader title="Quyền riêng tư" onBack={onBack} />
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
                <section className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
                    <h2 className="font-bold">Ai thấy điều gì</h2>
                    {FACTS.map(([title, text]) => <div key={title}><h3 className="text-sm font-bold">{title}</h3><p className="text-sm text-gray-600">{text}</p></div>)}
                </section>
                <section className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
                    <h2 className="font-bold">Dữ liệu đang lưu</h2>
                    {!data ? <ListState loading={loading} error={error} onRetry={reload} /> : (
                        <>
                            <ul className="text-sm space-y-1">
                                <li>{data.chat_sessions} cuộc trò chuyện</li>
                                <li>{data.moods} ngày nhật ký cảm xúc</li>
                                <li>{data.reports} thư đã gửi</li>
                            </ul>
                            <Button kind="light" className="w-full" disabled={!data.chat_sessions} busy={action.busy === 'chat'} onClick={() => setConfirm({
                                title: 'Xóa mọi cuộc trò chuyện?', message: 'Bạn không thể khôi phục lại.', confirmText: 'Xóa',
                                onConfirm: () => remove('chat', accountAPI.deleteChatHistory, () => {
                                    localStorage.removeItem('calmi_session_id');
                                    localStorage.removeItem('calmi_chat_history');
                                }),
                            })}>Xóa lịch sử trò chuyện</Button>
                            <Button kind="light" className="w-full" disabled={!data.moods} busy={action.busy === 'moods'} onClick={() => setConfirm({
                                title: 'Xóa nhật ký cảm xúc?', message: 'Toàn bộ nhật ký và chuỗi ngày của bạn sẽ mất.', confirmText: 'Xóa',
                                onConfirm: () => remove('moods', accountAPI.deleteMoods, refreshMoods),
                            })}>Xóa nhật ký cảm xúc</Button>
                            <p className="text-xs text-gray-600">Thư đã gửi không xóa riêng được vì người tiếp nhận có thể đang xử lý. Khi bạn xóa tài khoản, tên bạn được gỡ khỏi các thư đó.</p>
                        </>
                    )}
                    <Notice kind="error">{action.error}</Notice>
                    <Notice kind="success">{message}</Notice>
                </section>
            </div>
            <ConfirmModal isOpen={!!confirm} onClose={() => setConfirm(null)} {...confirm} />
        </div>
    );
};

export default Privacy;
