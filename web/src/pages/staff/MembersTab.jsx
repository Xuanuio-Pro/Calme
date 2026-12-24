import React, { useEffect, useState } from 'react';
import { manageAPI } from '../../api/manage';
import ConfirmModal from '../../components/ConfirmModal';
import { Badge, Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { ROLES, formatDateTime } from '../../utils/format';

const PAGE = 30;
const SCHOOL_ROLES = ['STUDENT', 'TEACHER', 'COUNSELOR'];
const NEW_MEMBER = { role: 'TEACHER', full_name: '', username: '', email: '', password: '', position: '', class_id: '', school_id: '', support_org_id: '' };

const Select = ({ value, onChange, options, label, placeholder }) => (
    <select aria-label={label} className={inputClass} value={value ?? ''} onChange={e => onChange(e.target.value)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
);

const useClasses = schoolId => useLoad(
    () => (schoolId ? manageAPI.classes(schoolId).then(r => r.data || []) : Promise.resolve([])), [schoolId]);

const Gender = ({value,onChange}) => <Field label="Giới tính"><Select value={value} placeholder="Chưa cập nhật" options={['Nam','Nữ','Khác'].map(g=>[g,g])} onChange={onChange}/></Field>;

export const CreateSheet = ({ student=false, open, system, schoolId, schools, organizations, onClose, onCreated }) => {
    const [form, setForm] = useState(NEW_MEMBER);
    const { busy, error, setError, run } = useAction();
    const set = key => value => { setForm(prev => ({ ...prev, [key]: value })); setError(''); };
    useEffect(() => { if (open) { setForm(student ? {...NEW_MEMBER,role:'STUDENT'} : NEW_MEMBER); setError(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    const targetSchool = system ? form.school_id : schoolId;
    const classes = useClasses(form.role === 'STUDENT' ? targetSchool : null);
    const roles = system ? Object.keys(ROLES) : SCHOOL_ROLES;

    const submit = event => {
        event.preventDefault();
        run('create', async () => {
            const data = { role: form.role, full_name: form.full_name.trim(), username: form.username.trim(), email: form.email.trim(), password: form.password };
            if (SCHOOL_ROLES.includes(form.role) || form.role === 'SCHOOL_ADMIN') data.school_id = Number(targetSchool) || '';
            if (form.role === 'ORGANIZATION') data.support_org_id = Number(form.support_org_id) || '';
            if (form.role === 'STUDENT' && form.gender) data.gender = form.gender;
            if (form.role === 'STUDENT') data.class_id = Number(form.class_id) || '';
            if (['TEACHER', 'COUNSELOR'].includes(form.role)) data.position = form.position.trim();
            await manageAPI.createMember(data);
            onCreated(`Đã tạo tài khoản "${data.username}". Hãy gửi tên đăng nhập và mật khẩu cho người dùng.`);
        });
    };

    return (
        <Sheet open={open} title="Tạo tài khoản" onClose={onClose}>
            <form onSubmit={submit} className="space-y-4">
                {!student && <Field label="Vai trò"><Select value={form.role} onChange={set('role')} options={roles.map(r => [r, ROLES[r]])} /></Field>}
                {form.role==='STUDENT' && <Gender value={form.gender} onChange={set('gender')}/>}
                <ListState error={classes.error} onRetry={classes.reload}/>
                {system && [...SCHOOL_ROLES, 'SCHOOL_ADMIN'].includes(form.role) && (
                    <Field label="Trường"><Select value={form.school_id} onChange={v => setForm(p => ({ ...p, school_id: v, class_id: '' }))} placeholder="Chọn trường…" options={schools.map(s => [s.id, s.name])} /></Field>
                )}
                {form.role === 'ORGANIZATION' && (
                    <Field label="Tổ chức"><Select value={form.support_org_id} onChange={set('support_org_id')} placeholder="Chọn tổ chức…" options={organizations.filter(o => o.is_active).map(o => [o.id, o.name])} /></Field>
                )}
                <Field label="Họ và tên"><input className={inputClass} required minLength={2} maxLength={100} value={form.full_name} onChange={e => set('full_name')(e.target.value)} /></Field>
                <Field label="Tên đăng nhập" hint="Chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới">
                    <input className={inputClass} required minLength={3} maxLength={50} pattern="[A-Za-z0-9_.\-]+" autoCapitalize="none" autoComplete="off" value={form.username} onChange={e => set('username')(e.target.value)} />
                </Field>
                <Field label="Email (không bắt buộc)" hint="Cần có email để tự đặt lại mật khẩu"><input type="email" className={inputClass} value={form.email} onChange={e => set('email')(e.target.value)} /></Field>
                <Field label="Mật khẩu ban đầu" hint="Ít nhất 8 ký tự. Người dùng nên đổi sau khi đăng nhập."><input className={inputClass} required minLength={8} maxLength={72} autoComplete="new-password" autoCapitalize="none" value={form.password} onChange={e => set('password')(e.target.value)} /></Field>
                {form.role === 'STUDENT' && <Field label="Lớp"><Select value={form.class_id} onChange={set('class_id')} placeholder="Chưa xếp lớp" options={(classes.data || []).map(c => [c.id, c.name])} /></Field>}
                {['TEACHER', 'COUNSELOR'].includes(form.role) && <Field label="Chức vụ (không bắt buộc)"><input className={inputClass} maxLength={100} value={form.position} onChange={e => set('position')(e.target.value)} /></Field>}
                <Notice kind="error">{error}</Notice>
                <Button type="submit" className="w-full" busy={!!busy}>Tạo tài khoản</Button>
            </form>
        </Sheet>
    );
};

export const EditSheet = ({ student=false, member, self, system, onClose, onSaved }) => {
    const [form, setForm] = useState({});
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState(null);
    const { busy, error, setError, run } = useAction();
    useEffect(() => {
        if (!member) return;
        setForm({ gender:member.gender || '', full_name: member.full_name, role: member.role, class_id: member.class_id || '', position: member.position || '' });
        setPassword('');
        setError('');
    }, [member]); // eslint-disable-line react-hooks/exhaustive-deps
    const classes = useClasses(form.role === 'STUDENT' ? member?.school_id : null);
    const set = key => value => { setForm(prev => ({ ...prev, [key]: value })); setError(''); };
    const editable = member && !self && (system || SCHOOL_ROLES.includes(member.role));
    const roles = system
        ? (member?.role === 'ORGANIZATION' ? ['ORGANIZATION'] : Object.keys(ROLES).filter(r => r !== 'ORGANIZATION'))
        : SCHOOL_ROLES;
    const save = (name, data, message) => run(name, async () => { await manageAPI.updateMember(member.id, data); onSaved(message); });

    const submit = event => {
        event.preventDefault();
        const data = {};
        if (form.full_name.trim() !== member.full_name) data.full_name = form.full_name.trim();
        if (form.role==='STUDENT' && form.gender !== (member.gender || '')) data.gender = form.gender || null;
        if (form.role !== member.role) data.role = form.role;
        if (form.role === 'STUDENT' && Number(form.class_id || 0) !== (member.class_id || 0)) data.class_id = Number(form.class_id) || null;
        if (['TEACHER', 'COUNSELOR'].includes(form.role) && form.position.trim() !== (member.position || '')) data.position = form.position.trim() || null;
        if (!Object.keys(data).length) { onClose(); return; }
        save('save', data, 'Đã lưu thay đổi.');
    };

    const suspended = member?.status === 'SUSPENDED';
    return (
        <>
            <Sheet open={!!member} title={member?.full_name} onClose={onClose}>
                {member && (
                    <div className="space-y-5">
                        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1 text-sm">
                            <dt className="text-gray-500">Đăng nhập</dt><dd className="break-all">{member.username}</dd>
                            {!student && <><dt className="text-gray-500">Email</dt><dd className="break-all">{member.email || 'Chưa có'}</dd>
                            {(member.school_name || member.organization_name) && <><dt className="text-gray-500">Thuộc</dt><dd>{member.school_name || member.organization_name}</dd></>}
                            <dt className="text-gray-500">Dùng gần nhất</dt><dd>{formatDateTime(member.last_login_at) || 'Chưa đăng nhập'}</dd></>}
                        </dl>
                        {!editable ? <Notice>{self ? 'Đây là tài khoản của bạn. Hãy sửa ở mục Tài khoản.' : 'Chỉ quản trị hệ thống được sửa tài khoản quản trị.'}</Notice> : (
                            <>
                                <form onSubmit={submit} className="space-y-4">
                                    <Field label="Họ và tên"><input className={inputClass} required minLength={2} maxLength={100} value={form.full_name || ''} onChange={e => set('full_name')(e.target.value)} /></Field>
                                    {!student && <Field label="Vai trò"><Select value={form.role} onChange={set('role')} options={roles.map(r => [r, ROLES[r]])} /></Field>}
                                    {form.role==='STUDENT' && <Gender value={form.gender} onChange={set('gender')}/>}
                                    <ListState error={classes.error} onRetry={classes.reload}/>
                                    {form.role === 'STUDENT' && member.school_id && <Field label="Lớp"><Select value={form.class_id} onChange={set('class_id')} placeholder="Chưa xếp lớp" options={(classes.data || []).map(c => [c.id, c.name])} /></Field>}
                                    {['TEACHER', 'COUNSELOR'].includes(form.role) && <Field label="Chức vụ"><input className={inputClass} maxLength={100} value={form.position} onChange={e => set('position')(e.target.value)} /></Field>}
                                    <Button type="submit" className="w-full" busy={busy === 'save'}>Lưu thay đổi</Button>
                                </form>
                                <form className="space-y-2 border-t border-gray-100 pt-4" onSubmit={e => { e.preventDefault(); save('password', { password }, 'Đã đặt mật khẩu mới. Người dùng phải đăng nhập lại.'); }}>
                                    <Field label="Đặt mật khẩu mới" hint="Mọi phiên đăng nhập của người này sẽ kết thúc."><input className={inputClass} required minLength={8} maxLength={72} autoComplete="new-password" autoCapitalize="none" value={password} onChange={e => setPassword(e.target.value)} /></Field>
                                    <Button type="submit" kind="light" className="w-full" busy={busy === 'password'}>Đặt mật khẩu</Button>
                                </form>
                                <div className="space-y-2 border-t border-gray-100 pt-4">
                                    <Button kind={suspended ? 'primary' : 'danger'} className="w-full" busy={busy === 'status'}
                                        onClick={() => (suspended ? save('status', { status: 'ACTIVE' }, 'Đã mở khóa tài khoản.') : setConfirm({
                                            title: 'Khóa tài khoản?', message: `${member.full_name} sẽ bị đăng xuất và không đăng nhập được cho đến khi bạn mở khóa.`, confirmText: 'Khóa',
                                            onConfirm: () => save('status', { status: 'SUSPENDED' }, 'Đã khóa tài khoản.'),
                                        }))}>{suspended ? 'Mở khóa tài khoản' : 'Khóa tài khoản'}</Button>
                                    {member.school_id && member.role !== 'SCHOOL_ADMIN' && (
                                        <Button kind="light" className="w-full" busy={busy === 'remove'} onClick={() => setConfirm({
                                            title: 'Đưa ra khỏi trường?', message: `${member.full_name} vẫn giữ tài khoản nhưng không còn thuộc trường. Có thể vào lại bằng mã trường.`, confirmText: 'Đưa ra',
                                            onConfirm: () => run('remove', async () => { await manageAPI.removeFromSchool(member.id); onSaved('Đã đưa thành viên ra khỏi trường.'); }),
                                        })}>Đưa ra khỏi trường</Button>
                                    )}
                                </div>
                                <Notice kind="error">{error}</Notice>
                            </>
                        )}
                    </div>
                )}
            </Sheet>
            <ConfirmModal isOpen={!!confirm} onClose={() => setConfirm(null)} {...confirm} />
        </>
    );
};

const MembersTab = ({ user }) => {
    const system = user.role === 'SYSTEM_ADMIN';
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [role, setRole] = useState('');
    const [schoolId, setSchoolId] = useState('');
    const [creating, setCreating] = useState(false);
    const [editing, setEditing] = useState(null);
    const [message, setMessage] = useState('');
    const { busy, error, run } = useAction();

    useEffect(() => {
        const timer = setTimeout(() => setQ(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);

    const filters = { q, role, school_id: schoolId, limit: PAGE };
    const members = useLoad(() => manageAPI.members({ ...filters, skip: 0 })
        .then(r => ({ items: r.data || [], total: r.total || 0 })), [q, role, schoolId]);
    const schools = useLoad(() => (system ? manageAPI.schools({ limit: 100 }).then(r => r.data || []) : Promise.resolve([])), [system]);
    const organizations = useLoad(() => (system ? manageAPI.organizations().then(r => r.data || []) : Promise.resolve([])), [system]);
    const items = members.data?.items || [];
    const finish = text => { setCreating(false); setEditing(null); setMessage(text); members.reload(); };

    return (
        <div className="space-y-4">
            <Button className="w-full" onClick={() => { setMessage(''); setCreating(true); }}>Tạo tài khoản</Button>
            <Notice kind="success">{message}</Notice>
            <input type="search" aria-label="Tìm người dùng" placeholder="Tìm theo tên, tên đăng nhập, email" className={`${inputClass} bg-white`} value={search} onChange={e => setSearch(e.target.value)} />
            <div className={`grid gap-2 ${system ? 'grid-cols-2' : ''}`}>
                <Select label="Lọc theo vai trò" value={role} onChange={setRole} placeholder="Mọi vai trò" options={(system ? Object.keys(ROLES) : [...SCHOOL_ROLES, 'SCHOOL_ADMIN']).map(r => [r, ROLES[r]])} />
                {system && <Select label="Lọc theo trường" value={schoolId} onChange={setSchoolId} placeholder="Mọi trường" options={(schools.data || []).map(s => [s.id, s.name])} />}
            </div>
            <ListState loading={members.loading && !items.length} error={members.error} empty={!items.length} emptyText="Không tìm thấy tài khoản nào." onRetry={members.reload} />
            {!members.error && items.map(member => (
                <button key={member.id} onClick={() => { setMessage(''); setEditing(member); }} className="w-full text-left bg-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
                    <span className="flex-1 min-w-0">
                        <span className="block font-bold truncate">{member.full_name}</span>
                        <span className="block text-xs text-gray-500 truncate">{member.username}{member.class_name ? ` · Lớp ${member.class_name}` : ''}{member.position ? ` · ${member.position}` : ''}{system && (member.school_name || member.organization_name) ? ` · ${member.school_name || member.organization_name}` : ''}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                        <Badge className="bg-[#EBE9FF] text-[#5661B3]">{ROLES[member.role] || member.role}</Badge>
                        {member.status !== 'ACTIVE' && <Badge className="bg-red-100 text-red-700">Đã khóa</Badge>}
                    </span>
                </button>
            ))}
            {members.data && !members.error && items.length < members.data.total && (
                <Button kind="light" className="w-full" busy={busy === 'more'} onClick={() => run('more', async () => {
                    const response = await manageAPI.members({ ...filters, skip: items.length });
                    members.setData(prev => ({ items: [...prev.items, ...(response.data || [])], total: response.total || 0 }));
                })}>Xem thêm ({members.data.total - items.length})</Button>
            )}
            <Notice kind="error">{error}</Notice>
            <CreateSheet open={creating} system={system} schoolId={user.school_id} schools={schools.data || []} organizations={organizations.data || []} onClose={() => setCreating(false)} onCreated={finish} />
            <EditSheet member={editing} self={editing?.id === user.id} system={system} onClose={() => setEditing(null)} onSaved={finish} />
        </div>
    );
};

export default MembersTab;
