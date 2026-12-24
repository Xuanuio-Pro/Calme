import React, { useState } from 'react';
import AccountSecurity from '../components/AccountSecurity';
import ConfirmModal from '../components/ConfirmModal';
import ProfileForm from '../components/ProfileForm';
import { Button, Field, ListState, Notice, PageHeader, Sheet, inputClass, useAction } from '../components/ui';
import { accountAPI } from '../api/manage';
import { clearSession } from '../api/client';
import { updateCurrentUser } from '../api/auth';
import { useLoad } from '../hooks/useLoad';
import { ROLES, formatDate, initial } from '../utils/format';

const MEMBER_ROLES = ['STUDENT', 'TEACHER', 'COUNSELOR'];

const School = ({ profile, onChanged }) => {
    const [code, setCode] = useState('');
    const [message, setMessage] = useState('');
    const [confirm, setConfirm] = useState(false);
    const { busy, error, run } = useAction();
    const apply = response => { onChanged(response.data); setMessage(response.message); setCode(''); };
    return (
        <section className="bg-white rounded-2xl p-4 shadow-sm space-y-3">
            <h2 className="font-bold">Trường của bạn</h2>
            {profile.school ? (
                <>
                    <p className="text-sm">{profile.school.name}{profile.class ? `, lớp ${profile.class.name}` : ''}</p>
                    <Button kind="light" busy={busy === 'leave'} onClick={() => setConfirm(true)}>Rời trường</Button>
                </>
            ) : (
                <form className="space-y-3" onSubmit={e => { e.preventDefault(); run('join', async () => apply(await accountAPI.joinSchool(code))); }}>
                    <Field label="Mã trường" hint="Xin mã này từ thầy cô hoặc quản trị viên của trường.">
                        <input className={`${inputClass} uppercase tracking-widest`} required minLength={4} maxLength={32} autoCapitalize="characters" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} />
                    </Field>
                    <Button type="submit" className="w-full" busy={busy === 'join'}>Vào trường</Button>
                </form>
            )}
            <Notice kind="error">{error}</Notice>
            <Notice kind="success">{message}</Notice>
            <ConfirmModal isOpen={confirm} onClose={() => setConfirm(false)} title="Rời trường?" confirmText="Rời trường"
                message={profile.role === 'STUDENT' ? 'Bạn sẽ không gửi thư mới cho nhà trường được nữa. Thư đã gửi vẫn còn.' : 'Bạn sẽ không còn thuộc trường này. Muốn vào lại, bạn cần mã trường.'}
                onConfirm={() => run('leave', async () => apply(await accountAPI.leaveSchool()))} />
        </section>
    );
};

const DeleteAccount = ({ open, student, onClose }) => {
    const [password, setPassword] = useState('');
    const { busy, error, run } = useAction();
    return (
        <Sheet open={open} title="Xóa tài khoản" onClose={onClose}>
            <form className="space-y-4" onSubmit={e => {
                e.preventDefault();
                run('delete', async () => { await accountAPI.deleteAccount(password); clearSession(); });
            }}>
                <p className="text-sm leading-relaxed">
                    {student
                        ? 'Tài khoản, trò chuyện, nhật ký cảm xúc và tiến độ học của bạn sẽ bị xóa vĩnh viễn. Thư đã gửi vẫn ở lại để người tiếp nhận xử lý, nhưng không còn gắn với tên bạn.'
                        : 'Tài khoản của bạn sẽ bị xóa vĩnh viễn. Thư bạn đang xử lý được chuyển lại cho quản trị viên của trường.'}
                </p>
                <Field label="Nhập mật khẩu để xác nhận"><input type="password" required className={inputClass} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></Field>
                <Notice kind="error">{error}</Notice>
                <Button type="submit" kind="danger" className="w-full" busy={!!busy}>Xóa vĩnh viễn</Button>
            </form>
        </Sheet>
    );
};

const AccountSettings = ({ onBack, onLogout, onPrivacy }) => {
    const profile = useLoad(() => accountAPI.profile().then(r => r.data), []);
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [logout, setLogout] = useState(false);
    const [saved, setSaved] = useState(false);
    const data = profile.data;
    const changed = next => {
        profile.setData(next);
        // The header and the letter screen read the signed-in user.
        updateCurrentUser({ full_name: next.full_name, school_id: next.school?.id ?? null });
    };

    return (
        <div className="flex flex-col h-full bg-[#F8F9FD] text-[#363853] relative overflow-hidden animate-slide-in">
            <PageHeader title="Tài khoản" onBack={onBack} />
            <div className="flex-1 overflow-y-auto px-5 py-5 scrollbar-hide space-y-4">
                {!data ? <ListState loading={profile.loading} error={profile.error} onRetry={profile.reload} /> : (
                    <>
                        <section className="bg-white p-4 rounded-2xl shadow-sm space-y-4">
                            <div className="flex items-center gap-4">
                                <span className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#96A0DF] to-[#D6F1FF] flex items-center justify-center text-2xl font-bold text-white shrink-0">{initial(data.full_name)}</span>
                                <div className="min-w-0">
                                    <h2 className="font-bold text-lg break-words">{data.full_name}</h2>
                                    <p className="text-sm text-gray-600">{ROLES[data.role]}{data.position ? ` · ${data.position}` : ''}</p>
                                </div>
                            </div>
                            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                                <dt className="text-gray-500">Đăng nhập</dt><dd className="break-all">{data.username || 'Chưa có'}</dd>
                                <dt className="text-gray-500">Email</dt><dd className="break-all">{data.email || 'Chưa có'}</dd>
                                <dt className="text-gray-500">Điện thoại</dt><dd>{data.phone || 'Chưa có'}</dd>
                                {data.organization && <><dt className="text-gray-500">Tổ chức</dt><dd>{data.organization}</dd></>}
                                {data.role === 'STUDENT' && <><dt className="text-gray-500">Ngày sinh</dt><dd>{formatDate(data.date_of_birth) || 'Chưa có'}</dd></>}
                            </dl>
                            <Button kind="light" className="w-full" onClick={() => { setSaved(false); setEditing(true); }}>Sửa thông tin</Button>
                            <Notice kind="success">{saved && 'Đã lưu thông tin.'}</Notice>
                        </section>
                        {MEMBER_ROLES.includes(data.role) && <School profile={data} onChanged={changed} />}
                    </>
                )}
                <AccountSecurity />
                {onPrivacy && <Button kind="light" className="w-full bg-white shadow-sm" onClick={onPrivacy}>Quyền riêng tư và dữ liệu của bạn</Button>}
                <Button kind="light" className="w-full bg-white shadow-sm" onClick={() => setLogout(true)}>Đăng xuất</Button>
                {data && MEMBER_ROLES.includes(data.role) && <Button kind="light" className="w-full bg-white text-red-600 shadow-sm" onClick={() => setDeleting(true)}>Xóa tài khoản</Button>}
                <p className="text-center text-xs text-gray-500 pt-2">Calmi {__APP_VERSION__}</p>
            </div>
            <ProfileForm open={editing} profile={data} onClose={() => setEditing(false)} onSaved={next => { changed(next); setEditing(false); setSaved(true); }} />
            <DeleteAccount open={deleting} student={data?.role === 'STUDENT'} onClose={() => setDeleting(false)} />
            <ConfirmModal isOpen={logout} onClose={() => setLogout(false)} onConfirm={onLogout} type="info" title="Đăng xuất" message="Bạn muốn đăng xuất khỏi thiết bị này?" confirmText="Đăng xuất" />
        </div>
    );
};

export default AccountSettings;
