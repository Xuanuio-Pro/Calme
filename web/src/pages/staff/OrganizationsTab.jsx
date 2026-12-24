import React, { useState } from 'react';
import { manageAPI } from '../../api/manage';
import { Badge, Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { ORG_TYPES } from '../../utils/format';

const EMPTY = { name: '', type: 'NGO', description: '', phone: '', email: '', is_active: true };

const OrganizationsTab = () => {
    const orgs = useLoad(() => manageAPI.organizations().then(r => r.data || []), []);
    const [form, setForm] = useState(null);
    const { busy, error, setError, run } = useAction();
    const open = org => { setError(''); setForm(org ? { ...EMPTY, ...Object.fromEntries(Object.entries(org).map(([k, v]) => [k, v ?? ''])) } : EMPTY); };
    const set = key => event => setForm(prev => ({ ...prev, [key]: event.target.value }));

    const save = event => {
        event.preventDefault();
        run('save', async () => {
            const data = { name: form.name.trim(), type: form.type, is_active: form.is_active };
            for (const key of ['description', 'phone', 'email']) data[key] = form[key].trim() || null;
            await manageAPI.saveOrganization(form.id, data);
            setForm(null);
            orgs.reload();
        });
    };

    return (
        <div className="space-y-4">
            <Button className="w-full" onClick={() => open()}>Thêm tổ chức</Button>
            <ListState loading={orgs.loading && !orgs.data} error={orgs.error} empty={!orgs.data?.length} emptyText="Chưa có tổ chức hỗ trợ nào." onRetry={orgs.reload} />
            {!orgs.error && (orgs.data || []).map(org => (
                <button key={org.id} onClick={() => open(org)} className="w-full text-left bg-white rounded-2xl p-4 shadow-sm">
                    <span className="flex items-start gap-2">
                        <span className="font-bold flex-1">{org.name}</span>
                        <Badge className={org.is_active ? 'bg-green-100 text-green-700' : undefined}>{org.is_active ? 'Đang nhận thư' : 'Đã tắt'}</Badge>
                    </span>
                    <span className="block text-xs text-gray-500 mt-1">{ORG_TYPES[org.type] || org.type} · {org.member_count} tài khoản</span>
                    {org.is_active && org.member_count === 0 && <span className="block text-xs text-red-600 mt-1">Chưa có tài khoản nào để đọc thư. Hãy tạo ở mục Tài khoản.</span>}
                </button>
            ))}
            <Sheet open={!!form} title={form?.id ? 'Sửa tổ chức' : 'Thêm tổ chức'} onClose={() => setForm(null)}>
                {form && (
                    <form className="space-y-4" onSubmit={save}>
                        <Field label="Tên tổ chức"><input className={inputClass} required minLength={2} maxLength={255} value={form.name} onChange={set('name')} /></Field>
                        <Field label="Loại"><select className={inputClass} value={form.type} onChange={set('type')}>{Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        <Field label="Giới thiệu ngắn" hint="Học sinh thấy dòng này khi chọn nơi gửi thư."><textarea className={inputClass} rows={3} maxLength={1000} value={form.description} onChange={set('description')} /></Field>
                        <Field label="Điện thoại"><input type="tel" className={inputClass} maxLength={50} value={form.phone} onChange={set('phone')} /></Field>
                        <Field label="Email"><input type="email" className={inputClass} value={form.email} onChange={set('email')} /></Field>
                        <label className="flex items-center gap-3 text-sm min-h-[44px]"><input type="checkbox" className="w-5 h-5 accent-[#6C7AC9]" checked={form.is_active} onChange={e => setForm({ ...form, is_active: e.target.checked })} />Đang nhận thư của học sinh</label>
                        <Notice kind="error">{error}</Notice>
                        <Button type="submit" className="w-full" busy={!!busy}>Lưu</Button>
                    </form>
                )}
            </Sheet>
        </div>
    );
};

export default OrganizationsTab;
