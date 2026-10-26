import React, { useEffect, useState } from 'react';
import { authAPI } from '../api/auth';
import { clearSession } from '../api/client';

export default function AccountRecovery({ mode, token, onBack }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    useEffect(() => {
        if (token) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }, [token]);
    const titles = { forgot: 'Quên mật khẩu', resend: 'Gửi lại email xác thực', reset: 'Đặt lại mật khẩu', verify: 'Xác thực email' };
    async function submit(event) {
        event.preventDefault();
        if (mode === 'reset' && (password !== confirm || new TextEncoder().encode(password).length > 72)) {
            setMessage('Hai mật khẩu cần trùng nhau và không quá 72 byte UTF-8.'); return;
        }
        setBusy(true); setMessage('');
        try {
            const response = mode === 'forgot' ? await authAPI.forgotPassword(email)
                : mode === 'resend' ? await authAPI.resendVerification(email)
                : mode === 'reset' ? await authAPI.resetPassword(token, password)
                : await authAPI.verifyEmail(token);
            if (mode === 'reset') clearSession();
            setDone(true); setPassword(''); setConfirm('');
            setMessage(response.message || 'Đã xử lý yêu cầu.');
        } catch (error) { setMessage(error.message); }
        finally { setBusy(false); }
    }
    return <main className="min-h-screen bg-[#EBE9FF] flex items-center justify-center p-6">
        <section className="bg-white rounded-3xl p-6 w-full max-w-md space-y-5">
            <h1 className="text-xl font-bold">{titles[mode]}</h1>
            <form onSubmit={submit} className="space-y-4">
                {['forgot', 'resend'].includes(mode) && <label className="block">Email đăng ký<input className="border rounded-xl p-3 w-full mt-2" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
                {mode === 'reset' && <>
                    <label className="block">Mật khẩu mới (ít nhất 8 ký tự)<input className="border rounded-xl p-3 w-full mt-2" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={password} onChange={e => setPassword(e.target.value)} /></label>
                    <label className="block">Nhập lại mật khẩu<input className="border rounded-xl p-3 w-full mt-2" type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
                </>}
                {mode === 'verify' && <p>Nhấn xác nhận để xác thực địa chỉ email của bạn.</p>}
                {!done && <button disabled={busy} className="rounded-xl bg-[#6C7AC9] text-white p-3 w-full">{busy ? 'Đang xử lý…' : 'Xác nhận'}</button>}
            </form>
            {message && <p role="status" className="text-sm">{message}</p>}
            <button className="underline" onClick={onBack}>Về đăng nhập</button>
        </section>
    </main>;
}
