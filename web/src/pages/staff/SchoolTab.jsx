import React, { useEffect, useState } from 'react';
import { manageAPI } from '../../api/manage';
import ConfirmModal from '../../components/ConfirmModal';
import { Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { ROLES } from '../../utils/format';

/** Copy without the async clipboard API, which plain-HTTP pages do not have. */
async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('Không sao chép được. Hãy chép tay mã này.');
    return undefined;
}

const InviteCode = ({ school, onRotated }) => {
    const { busy, error, run } = useAction();
    const [message, setMessage] = useState('');
    const [confirm, setConfirm] = useState(false);
    return (
        <section className="bg-white rounded-2xl p-5 shadow-sm space-y-3 text-center">
            <h2 className="font-bold">Mã trường</h2>
            <p className="text-3xl font-bold tracking-[0.2em] text-[#5661B3] select-all">{school.invite_code}</p>
            <p className="text-sm text-gray-500">Gửi mã này cho học sinh và thầy cô để họ vào trường khi đăng ký, hoặc sau đó trong mục Tài khoản.</p>
            <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => run('copy', async () => { await copyText(school.invite_code); setMessage('Đã sao chép mã trường.'); })}>Sao chép</Button>
                <Button kind="light" busy={busy === 'rotate'} onClick={() => setConfirm(true)}>Đổi mã mới</Button>
            </div>
            <Notice kind="success">{message}</Notice>
            <Notice kind="error">{error}</Notice>
            <ConfirmModal isOpen={confirm} onClose={() => setConfirm(false)} type="info" title="Đổi mã trường?" confirmText="Đổi mã"
                message="Mã cũ sẽ không dùng được nữa. Người đã vào trường không bị ảnh hưởng."
                onConfirm={() => run('rotate', async () => {
                    const response = await manageAPI.rotateCode(school.id);
                    onRotated(response.data.invite_code);
                    setMessage('Đã tạo mã mới.');
                })} />
        </section>
    );
};

const SchoolForm = ({ school, onSaved }) => {
    const [form, setForm] = useState({});
    const [saved, setSaved] = useState(false);
    const { busy, error, run } = useAction();
    useEffect(() => {
        setForm(Object.fromEntries(['name', 'address', 'province', 'phone', 'email'].map(k => [k, school[k] || ''])));
    }, [school.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const input = (key, props = {}) => (
        <input className={inputClass} value={form[key] ?? ''} onChange={e => { setSaved(false); setForm(p => ({ ...p, [key]: e.target.value })); }} {...props} />
    );
    return (
        <form className="bg-white rounded-2xl p-5 shadow-sm space-y-4" onSubmit={e => {
            e.preventDefault();
            run('save', async () => {
                const data = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null]));
                await manageAPI.updateSchool(school.id, data);
                setSaved(true);
                onSaved(data);
            });
        }}>
            <h2 className="font-bold">Thông tin trường</h2>
            <Field label="Tên trường">{input('name', { required: true, maxLength: 255 })}</Field>
            <Field label="Địa chỉ">{input('address', { maxLength: 500 })}</Field>
            <Field label="Tỉnh/Thành phố">{input('province', { maxLength: 100 })}</Field>
            <Field label="Điện thoại">{input('phone', { type: 'tel', maxLength: 50 })}</Field>
            <Field label="Email">{input('email', { type: 'email', maxLength: 255 })}</Field>
            <Notice kind="error">{error}</Notice>
            <Notice kind="success">{saved && 'Đã lưu thông tin trường.'}</Notice>
            <Button type="submit" className="w-full" busy={!!busy}>Lưu</Button>
        </form>
    );
};

const Classes = ({ schoolId }) => {
    const classes = useLoad(() => manageAPI.classes(schoolId).then(r => r.data || []), [schoolId]);
    const teachers = useLoad(() => Promise.all(['TEACHER', 'COUNSELOR'].map(role => manageAPI.members({ school_id: schoolId, role, limit: 100 })))
        .then(pages => pages.flatMap(p => p.data || [])), [schoolId]);
    const [editing, setEditing] = useState(null);
    const [confirm, setConfirm] = useState(false);
    const { busy, error, setError, run } = useAction();
    const open = item => { setError(''); setEditing({ id: item?.id, name: item?.name || '', grade: item?.grade || '', homeroom_teacher_id: item?.homeroom_teacher_id || '' }); };
    const teacherName = id => (teachers.data || []).find(t => t.id === id)?.full_name;

    return (
        <section className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold">Lớp học</h2>
                <Button onClick={() => open()}>Thêm lớp</Button>
            </div>
            <ListState loading={classes.loading && !classes.data} error={classes.error} empty={!classes.data?.length} emptyText="Trường chưa có lớp nào." onRetry={classes.reload} />
            {!classes.error && (classes.data || []).map(item => (
                <button key={item.id} onClick={() => open(item)} className="w-full text-left bg-[#F8F9FD] rounded-xl p-3 min-h-[44px]">
                    <span className="block font-bold">{item.name}</span>
                    <span className="block text-xs text-gray-500">{item.homeroom_teacher_id ? `Chủ nhiệm: ${teacherName(item.homeroom_teacher_id) || 'không rõ'}` : 'Chưa có giáo viên chủ nhiệm'}</span>
                </button>
            ))}
            <Sheet open={!!editing} title={editing?.id ? 'Sửa lớp' : 'Thêm lớp'} onClose={() => setEditing(null)}>
                {editing && (
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        run('save', async () => {
                            const data = { name: editing.name.trim(), grade: editing.grade.trim() || null, homeroom_teacher_id: Number(editing.homeroom_teacher_id) || null };
                            await manageAPI.saveClass(editing.id, editing.id ? data : { ...data, school_id: schoolId });
                            setEditing(null);
                            classes.reload();
                        });
                    }}>
                        <Field label="Tên lớp"><input className={inputClass} required maxLength={100} placeholder="Ví dụ: 6A1" value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })} /></Field>
                        <Field label="Khối"><input className={inputClass} maxLength={20} placeholder="Ví dụ: 6" value={editing.grade} onChange={e => setEditing({ ...editing, grade: e.target.value })} /></Field>
                        <Field label="Giáo viên chủ nhiệm">
                            <select className={inputClass} value={editing.homeroom_teacher_id} onChange={e => setEditing({ ...editing, homeroom_teacher_id: e.target.value })}>
                                <option value="">Chưa phân công</option>
                                {(teachers.data || []).map(t => <option key={t.id} value={t.id}>{t.full_name} ({ROLES[t.role]})</option>)}
                            </select>
                        </Field>
                        <Notice kind="error">{error}</Notice>
                        <Button type="submit" className="w-full" busy={busy === 'save'}>Lưu lớp</Button>
                        {editing.id && <Button kind="light" className="w-full text-red-600" busy={busy === 'delete'} onClick={() => setConfirm(true)}>Xóa lớp</Button>}
                    </form>
                )}
            </Sheet>
            <ConfirmModal isOpen={confirm} onClose={() => setConfirm(false)} title="Xóa lớp này?" confirmText="Xóa" message="Học sinh trong lớp vẫn còn trong trường nhưng sẽ chưa được xếp lớp."
                onConfirm={() => run('delete', async () => { await manageAPI.deleteClass(editing.id); setEditing(null); classes.reload(); })} />
        </section>
    );
};

/** School details, invite code and classes; used by the school's admin and by system admins. */
const SchoolStatus = ({school,onChanged}) => {
    const {busy,error,run} = useAction();
    const [confirm,setConfirm] = useState(false);
    const locked = school.status==='INACTIVE';
    const title = locked?'Mở khóa trường':'Khóa trường';
    return <section className="bg-white p-4 rounded-2xl space-y-3">
        <Button kind={locked?'primary':'danger'} busy={!!busy} onClick={()=>setConfirm(true)}>{title}</Button>
        <Notice kind="error">{error}</Notice>
        <ConfirmModal isOpen={confirm} onClose={()=>setConfirm(false)} title={title+'?'} confirmText={title}
            message={locked?'Cho phép giáo viên và học sinh đăng nhập lại.':'Giáo viên và học sinh sẽ không đăng nhập được cho tới khi mở khóa.'}
            onConfirm={()=>run('status',async()=>{
                const status = locked?'ACTIVE':'INACTIVE';
                await manageAPI.updateSchool(school.id,{status});
                onChanged(status);
            })}/>
    </section>;
};

const SchoolTab = ({ schoolId, onChanged, canLock }) => {
    const { data: school, error, loading, reload, setData } = useLoad(() => manageAPI.school(schoolId).then(r => r.data), [schoolId]);
    if (!school) return <ListState loading={loading} error={error} onRetry={reload} />;
    return (
        <div className="space-y-4">
            {canLock && <SchoolStatus school={school} onChanged={status=>{setData(prev=>({...prev,status}));onChanged();}}/>}
            <InviteCode school={school} onRotated={code => { setData(prev => ({ ...prev, invite_code: code })); onChanged?.(); }} />
            <div className="grid grid-cols-4 gap-2 text-center">
                {Object.entries(school.members).map(([role, count]) => (
                    <div key={role} className="bg-white rounded-2xl py-3 px-1 shadow-sm">
                        <p className="text-xl font-bold">{count}</p>
                        <p className="text-[11px] text-gray-500">{ROLES[role]}</p>
                    </div>
                ))}
            </div>
            <Classes schoolId={school.id} />
            <SchoolForm school={school} onSaved={data => { setData(prev => ({ ...prev, ...data })); onChanged?.(); }} />
        </div>
    );
};

export default SchoolTab;
