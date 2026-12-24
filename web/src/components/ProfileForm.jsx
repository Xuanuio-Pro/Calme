import React, { useEffect, useState } from 'react';
import { accountAPI, manageAPI } from '../api/manage';
import { useLoad } from '../hooks/useLoad';
import { Button, Field, Notice, Sheet, inputClass, useAction } from './ui';

const GENDERS = ['Nam', 'Nữ', 'Khác', 'Không muốn nói'];
const OLD_GENDERS = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };
const STUDENT_FIELDS = ['date_of_birth', 'gender', 'guardian_name', 'guardian_phone'];

const ProfileForm = ({ open, profile, onClose, onSaved }) => {
    const [form, setForm] = useState({});
    const { busy, error, setError, run } = useAction();
    const student = profile?.role === 'STUDENT';
    const schoolId = student ? profile.school?.id : null;
    const classes = useLoad(() => (open && schoolId ? manageAPI.classes(schoolId).then(r => r.data || []) : Promise.resolve([])), [open, schoolId]);

    useEffect(() => {
        if (!open || !profile) return;
        setError('');
        setForm({
            full_name: profile.full_name, phone: profile.phone || '', class_id: profile.class?.id || '',
            ...Object.fromEntries(STUDENT_FIELDS.map(k => [k, profile[k] || ''])),
            gender: OLD_GENDERS[profile.gender] || profile.gender || '',
        });
    }, [open, profile]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = key => event => { setForm(prev => ({ ...prev, [key]: event.target.value })); setError(''); };
    const save = event => {
        event.preventDefault();
        run('save', async () => {
            const data = { full_name: form.full_name.trim(), phone: form.phone.trim() || null };
            if (student) {
                for (const key of STUDENT_FIELDS) data[key] = form[key].trim() || null;
                if (schoolId) data.class_id = Number(form.class_id) || null;
            }
            onSaved((await accountAPI.updateProfile(data)).data);
        });
    };

    return (
        <Sheet open={open} title="Sửa thông tin" onClose={onClose}>
            <form onSubmit={save} className="space-y-4">
                <Field label="Họ và tên"><input className={inputClass} required minLength={2} maxLength={100} value={form.full_name || ''} onChange={set('full_name')} /></Field>
                <Field label="Số điện thoại"><input type="tel" className={inputClass} maxLength={20} value={form.phone || ''} onChange={set('phone')} /></Field>
                {student && (
                    <>
                        {schoolId ? (
                            <Field label="Lớp">
                                <select className={inputClass} value={form.class_id || ''} onChange={set('class_id')}>
                                    <option value="">Chưa chọn lớp</option>
                                    {(classes.data || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                            </Field>
                        ) : <Notice>Vào trường bằng mã trường để chọn lớp.</Notice>}
                        <Field label="Ngày sinh"><input type="date" className={inputClass} value={form.date_of_birth || ''} onChange={set('date_of_birth')} /></Field>
                        <Field label="Giới tính">
                            <select className={inputClass} value={form.gender || ''} onChange={set('gender')}>
                                <option value="">Chưa chọn</option>
                                {[...new Set([...GENDERS, form.gender].filter(Boolean))].map(g => <option key={g}>{g}</option>)}
                            </select>
                        </Field>
                        <Field label="Người giám hộ"><input className={inputClass} maxLength={255} value={form.guardian_name || ''} onChange={set('guardian_name')} /></Field>
                        <Field label="Số điện thoại người giám hộ"><input type="tel" className={inputClass} maxLength={20} value={form.guardian_phone || ''} onChange={set('guardian_phone')} /></Field>
                    </>
                )}
                <Notice kind="error">{error}</Notice>
                <Button type="submit" className="w-full" busy={!!busy}>Lưu</Button>
            </form>
        </Sheet>
    );
};

export default ProfileForm;
