import React, { useState } from 'react';
import { Button, Field, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { ROLES, formatDateTime } from '../../utils/format';
import { getData, query, adminSave, saveSettings, deleteYear } from '../../api/dashboard';
import { Pager } from './Students';

export function Audit() {
    const [action, setAction] = useState('');
    const [skip, setSkip] = useState(0);
    const limit = 30;
    const { data, error, loading, reload } = useLoad(
        () => query('admin/audit-logs', { action: action || undefined, skip, limit }),
        [action, skip],
    );
    return (
        <div className="space-y-4">
            <input
                className={inputClass}
                type="search"
                aria-label="Mã hành động"
                placeholder="Lọc theo mã hành động"
                value={action}
                onChange={(e) => {
                    setAction(e.target.value);
                    setSkip(0);
                }}
            />
            <ListState loading={loading} error={error} empty={!data?.data.length} onRetry={reload} />
            {!loading && !error && data && (
                <>
                    {!!data.data.length && (
                        <div className="panel overflow-x-auto">
                            <table className="min-w-[620px]">
                                <thead>
                                    <tr>
                                        <th>Thời điểm</th>
                                        <th>Người thực hiện</th>
                                        <th>Hành động</th>
                                        <th>Đối tượng</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.data.map((row) => (
                                        <tr key={row.id}>
                                            <td>{formatDateTime(row.at)}</td>
                                            <td>
                                                {row.role === 'STUDENT' ? (
                                                    'Học sinh'
                                                ) : (
                                                    <>
                                                        {row.actor}
                                                        <p>{ROLES[row.role]}</p>
                                                    </>
                                                )}
                                            </td>
                                            <td>
                                                {row.label}
                                                <p>
                                                    <button
                                                        className="text-indigo-700 underline"
                                                        onClick={() => {
                                                            setAction(row.action);
                                                            setSkip(0);
                                                        }}
                                                    >
                                                        {row.action}
                                                    </button>
                                                </p>
                                            </td>
                                            <td>{row.target}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <Pager {...{ skip, setSkip, limit, total: data.total }} />
                </>
            )}
        </div>
    );
}

function Settings() {
    const { data, error, loading, reload } = useLoad(
        () => Promise.all([getData('admin/settings'), getData('admin/overview')]),
        [],
    );
    const [values, setValues] = useState({});
    const [saved, setSaved] = useState(false);
    const action = useAction();
    if (loading || error) return <ListState loading={loading} error={error} onRetry={reload} />;
    const [settings, { ai, email }] = data;
    return (
        <div className="space-y-4">
            <section className="panel">
                <h2>Trạng thái dịch vụ · Chỉ đọc</h2>
                <p>AI · {ai.configured ? [ai.provider, ai.model].join(' / ') : 'Chưa cấu hình'}</p>
                <p>Email · {email.enabled ? 'Đang bật' : 'Đang tắt'}</p>
            </section>
            <form
                className="panel space-y-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    action.run('save', async () => {
                        await saveSettings(values);
                        setSaved(true);
                        setValues({});
                        reload();
                    });
                }}
            >
                <h2>Thông số hệ thống</h2>
                <ListState empty={!settings.length} />
                <fieldset disabled={!!action.busy} className="grid gap-4 sm:grid-cols-2">
                    {settings.map((s) => {
                        const value = values[s.key] ?? s.value;
                        function change(v) {
                            setSaved(false);
                            setValues({ ...values, [s.key]: v });
                        }
                        return (
                            <Field key={s.key} label={s.label} hint={s.description}>
                                {s.type === 'bool' ? (
                                    <input
                                        type="checkbox"
                                        checked={!!value}
                                        onChange={(e) => change(e.target.checked)}
                                    />
                                ) : (
                                    <input
                                        className={inputClass}
                                        type="number"
                                        required
                                        min={s.min}
                                        max={s.max}
                                        value={value ?? ''}
                                        onChange={(e) => change(e.target.value === '' ? '' : Number(e.target.value))}
                                    />
                                )}
                            </Field>
                        );
                    })}
                </fieldset>
                <Button type="submit" busy={!!action.busy} disabled={!Object.keys(values).length}>
                    Lưu thông số
                </Button>
                <Notice kind="error">{action.error}</Notice>
                <Notice kind="success">{saved && 'Đã lưu thông số.'}</Notice>
            </form>
        </div>
    );
}

const term = { name: '', starts_on: '', ends_on: '' };
function Catalog({ years }) {
    const resource = years ? 'academic-years' : 'incident-types';
    const label = years ? 'năm học' : 'loại sự việc';
    const { data, error, loading, reload } = useLoad(() => getData('admin/' + resource), [resource]);
    const [form, setForm] = useState(null);
    const { busy, run, error: saveError, setError } = useAction();
    function open(row) {
        setError('');
        setForm(row || { name: '', semesters: [term] });
    }
    function save(remove) {
        run('save', async () => {
            if (remove) await deleteYear(form.id);
            else {
                const body = { name: form.name.trim() };
                if (years)
                    body.semesters = form.semesters.map(({ name, starts_on, ends_on }) => ({
                        name: name.trim(),
                        starts_on,
                        ends_on,
                    }));
                else if (form.id) body.is_active = form.is_active;
                await adminSave(resource, form.id, body);
            }
            setForm(null);
            reload();
        });
    }
    return (
        <section className="panel space-y-3">
            <Button onClick={() => open()}>Thêm {label}</Button>
            <ListState loading={loading} error={error} empty={!data?.length} onRetry={reload} />
            {!error &&
                !loading &&
                data.map((row) => (
                    <button key={row.id} className="block text-left w-full border-t py-3" onClick={() => open(row)}>
                        <b>{row.name}</b>
                        <span className="float-right text-indigo-700">Sửa</span>
                        <p>
                            {years
                                ? row.semesters
                                      .map((s) => s.name + ' (' + s.starts_on + ' – ' + s.ends_on + ')')
                                      .join(' · ')
                                : row.code + ' · ' + (row.is_active ? 'Đang dùng' : 'Đã tắt')}
                        </p>
                    </button>
                ))}
            <Sheet open={!!form} title={(form?.id ? 'Sửa ' : 'Thêm ') + label} onClose={() => !busy && setForm(null)}>
                {form && (
                    <form
                        className="space-y-4"
                        onSubmit={(e) => {
                            e.preventDefault();
                            save(false);
                        }}
                    >
                        <Field label={'Tên ' + label}>
                            <input
                                className={inputClass}
                                required
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                            />
                        </Field>
                        {years ? (
                            <>
                                {form.semesters.map((s, i) => (
                                    <fieldset key={i} className="space-y-2 border-t pt-3">
                                        {Object.entries({
                                            name: 'Học kỳ',
                                            starts_on: 'Bắt đầu',
                                            ends_on: 'Kết thúc',
                                        }).map(([k, text]) => (
                                            <Field key={k} label={text}>
                                                <input
                                                    type={k === 'name' ? 'text' : 'date'}
                                                    required
                                                    className={inputClass}
                                                    min={k === 'ends_on' ? s.starts_on : undefined}
                                                    value={s[k]}
                                                    onChange={(e) =>
                                                        setForm({
                                                            ...form,
                                                            semesters: form.semesters.map((v, j) =>
                                                                i === j ? { ...v, [k]: e.target.value } : v,
                                                            ),
                                                        })
                                                    }
                                                />
                                            </Field>
                                        ))}
                                        {form.semesters.length > 1 && (
                                            <Button
                                                kind="light"
                                                onClick={() =>
                                                    setForm({
                                                        ...form,
                                                        semesters: form.semesters.filter((_, j) => i !== j),
                                                    })
                                                }
                                            >
                                                Bỏ học kỳ
                                            </Button>
                                        )}
                                    </fieldset>
                                ))}
                                <Button
                                    kind="light"
                                    onClick={() => setForm({ ...form, semesters: [...form.semesters, term] })}
                                >
                                    Thêm học kỳ
                                </Button>
                            </>
                        ) : (
                            form.id && (
                                <label className="block">
                                    <input
                                        type="checkbox"
                                        checked={form.is_active}
                                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                                    />{' '}
                                    Đang dùng
                                </label>
                            )
                        )}
                        <Notice kind="error">{saveError}</Notice>
                        <div className="flex gap-2">
                            <Button type="submit" busy={!!busy}>
                                Lưu
                            </Button>
                            {years && form.id && (
                                <Button
                                    kind="danger"
                                    disabled={!!busy}
                                    onClick={() => window.confirm('Xóa năm học và các học kỳ?') && save(true)}
                                >
                                    Xóa năm học
                                </Button>
                            )}
                        </div>
                    </form>
                )}
            </Sheet>
        </section>
    );
}

export function Configuration() {
    return (
        <div className="space-y-4">
            <Settings />
            <h2>Năm học và học kỳ</h2>
            <Catalog years />
            <h2>Danh mục sự việc</h2>
            <Catalog />
        </div>
    );
}
