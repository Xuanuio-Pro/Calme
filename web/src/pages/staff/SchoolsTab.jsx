import React, { useEffect, useState } from 'react';
import { manageAPI } from '../../api/manage';
import { Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import SchoolTab from './SchoolTab';

const EMPTY = { name: '', code: '', province: '', address: '' };

const SchoolsTab = () => {
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [form, setForm] = useState(null);
    const [open, setOpen] = useState(null);
    const { busy, error, setError, run } = useAction();
    useEffect(() => {
        const timer = setTimeout(() => setQ(search.trim()), 300);
        return () => clearTimeout(timer);
    }, [search]);
    const schools = useLoad(() => manageAPI.schools({ q, limit: 100 }).then(r => ({ items: r.data || [], total: r.total || 0 })), [q]);
    const items = schools.data?.items || [];
    const set = key => event => setForm(prev => ({ ...prev, [key]: event.target.value }));

    return (
        <div className="space-y-4">
            <Button className="w-full" onClick={() => { setError(''); setForm(EMPTY); }}>Thêm trường</Button>
            <input type="search" aria-label="Tìm trường" placeholder="Tìm theo tên hoặc mã" className={`${inputClass} bg-white`} value={search} onChange={e => setSearch(e.target.value)} />
            <ListState loading={schools.loading && !items.length} error={schools.error} empty={!items.length} emptyText="Chưa có trường nào." onRetry={schools.reload} />
            {!schools.error && items.map(school => (
                <button key={school.id} onClick={() => setOpen(school)} className="w-full text-left bg-white rounded-2xl p-4 shadow-sm">
                    <span className="block font-bold">{school.name}{school.status==='INACTIVE' && ' · Đã khóa'}</span>
                    <span className="block text-xs text-gray-500 mt-1">{school.members.STUDENT} học sinh · {school.members.TEACHER==null || school.members.COUNSELOR==null ? '—' : school.members.TEACHER + school.members.COUNSELOR} thầy cô · {school.members.SCHOOL_ADMIN} giáo viên quản lý</span>
                    {school.members.SCHOOL_ADMIN === 0 && <span className="block text-xs text-red-600 mt-1">Chưa có giáo viên quản lý nên chưa ai nhận thư gửi nhà trường.</span>}
                </button>
            ))}
            {items.length < (schools.data?.total || 0) && <p className="text-sm text-gray-500 text-center">Còn {schools.data.total - items.length} trường nữa. Hãy tìm theo tên.</p>}
            <Sheet open={!!form} title="Thêm trường" onClose={() => setForm(null)}>
                {form && (
                    <form className="space-y-4" onSubmit={e => {
                        e.preventDefault();
                        run('save', async () => {
                            const response = await manageAPI.createSchool(Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])));
                            setForm(null);
                            schools.reload();
                            setOpen(response.data);
                        });
                    }}>
                        <Field label="Tên trường"><input className={inputClass} required maxLength={255} value={form.name} onChange={set('name')} /></Field>
                        <Field label="Ký hiệu trường" hint="Không bắt buộc, ví dụ THCS-ABC. Mã mời được tạo tự động."><input className={inputClass} maxLength={50} value={form.code} onChange={set('code')} /></Field>
                        <Field label="Tỉnh/Thành phố"><input className={inputClass} maxLength={100} value={form.province} onChange={set('province')} /></Field>
                        <Field label="Địa chỉ"><input className={inputClass} maxLength={500} value={form.address} onChange={set('address')} /></Field>
                        <Notice kind="error">{error}</Notice>
                        <Button type="submit" className="w-full" busy={!!busy}>Tạo trường</Button>
                    </form>
                )}
            </Sheet>
            <Sheet open={!!open} title={open?.name} onClose={() => setOpen(null)}>
                {open && <div className="bg-[#eef1f6] -mx-5 -mb-5 p-4"><SchoolTab canLock schoolId={open.id} onChanged={schools.reload} /></div>}
            </Sheet>
        </div>
    );
};

export default SchoolsTab;
