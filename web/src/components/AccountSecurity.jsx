import React, { useState } from 'react';
import { authAPI } from '../api/auth';
import { clearSession } from '../api/client';
export default function AccountSecurity() {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    async function change(event) {
        event.preventDefault();
        if (next !== confirm || new TextEncoder().encode(next).length > 72) { setMessage('Mật khẩu xác nhận chưa khớp hoặc vượt 72 byte.'); return; }
        setBusy(true);
        try {
            await authAPI.changePassword(current, next);
            clearSession();
            window.alert('Đã đổi mật khẩu. Bạn hãy đăng nhập lại nhé.');
        } catch (error) { setMessage(error.message); }
        finally { setBusy(false); }
    }
    return <section className="bg-white rounded-2xl p-4 space-y-3">
        <h2 className="font-bold">Đổi mật khẩu</h2>
        <form onSubmit={change} className="space-y-3">
            <label className="block text-sm">Mật khẩu hiện tại<input className="border rounded-xl p-3 w-full" required type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></label>
            <label className="block text-sm">Mật khẩu mới<input className="border rounded-xl p-3 w-full" required minLength={8} maxLength={72} type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></label>
            <label className="block text-sm">Nhập lại mật khẩu<input className="border rounded-xl p-3 w-full" required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
            <p className="text-xs text-gray-500">Đổi mật khẩu sẽ kết thúc phiên đăng nhập trên mọi thiết bị.</p>
            <button disabled={busy} className="rounded-xl bg-[#6C7AC9] text-white p-3 w-full">{busy ? 'Đang xử lý…' : 'Lưu mật khẩu'}</button>
        </form>
        {message && <p role="status" className="text-sm">{message}</p>}
    </section>;
}
