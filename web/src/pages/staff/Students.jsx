import React, { useState } from 'react';
import { Button, ListState, Sheet, Notice, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { download, getFile, importStudents, query } from '../../api/dashboard';
import { show } from '../../utils/dashboard';
import { CreateSheet, EditSheet } from './MembersTab';
import Filters from './Filters';

function saveAccounts(accounts) {
    const rows = [
        ['Họ và tên', 'Lớp', 'Tên đăng nhập', 'Mật khẩu'],
        ...accounts.map((a) => [a.full_name, a.class_name, a.username, a.password]),
    ];
    const quote = (value) => {
        const s = String(value ?? '');
        return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
    };
    const csv = rows.map((r) => r.map(quote).join(',')).join('\r\n');
    download(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), 'Calmi-tai-khoan.csv');
}

function ImportSheet({ schoolId, onClose }) {
    const [file, setFile] = useState(null);
    const [result, setResult] = useState(null);
    const [downloaded, setDownloaded] = useState(false);
    const { busy, error, run, setError } = useAction();
    const created = result?.created > 0;
    function close() {
        if (busy) return;
        if (created && !downloaded && !window.confirm('Bạn chưa tải danh sách. Đóng sẽ mất mật khẩu. Vẫn đóng?'))
            return;
        onClose(created);
    }
    function upload(test) {
        run('upload', async () => {
            const response = await importStudents(file, schoolId, test);
            setResult(response.data);
        });
    }
    return (
        <Sheet open title="Nhập học sinh từ Excel" onClose={close}>
            <div className="space-y-4">
                {created ? (
                    <>
                        <Notice kind="success">
                            Đã tạo {result.created} tài khoản. Tải ngay và giữ tệp an toàn. Mật khẩu chỉ có trong lần
                            này.
                        </Notice>
                        <Button
                            onClick={() => {
                                saveAccounts(result.accounts);
                                setDownloaded(true);
                            }}
                        >
                            Tải danh sách tài khoản và mật khẩu
                        </Button>
                        <Button kind="light" onClick={close}>
                            Đóng
                        </Button>
                    </>
                ) : (
                    <>
                        <p>Tối đa 500 dòng. Nếu có lỗi, hệ thống sẽ không tạo tài khoản nào.</p>
                        <Button
                            kind="light"
                            disabled={!!busy}
                            busy={busy === 'template'}
                            onClick={() =>
                                run('template', () => getFile('manage/students/template', {}, 'Calmi-mau.xlsx'))
                            }
                        >
                            Tải mẫu Excel
                        </Button>
                        <input
                            type="file"
                            aria-label="Tệp học sinh"
                            className={inputClass}
                            accept=".xlsx"
                            disabled={!!busy}
                            onChange={(e) => {
                                setFile(e.target.files[0]);
                                setResult(null);
                                setError('');
                            }}
                        />
                        {result && (
                            <div>
                                <p>{show(result.valid)} dòng hợp lệ</p>
                                <ul role="alert" className="text-red-700 text-sm">
                                    {result.errors.map((e, i) => (
                                        <li key={i}>
                                            Dòng {e.row} · {e.message}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {result?.valid > 0 && !result.errors.length ? (
                            <Button busy={!!busy} onClick={() => upload(false)}>
                                Tạo {result.valid} tài khoản
                            </Button>
                        ) : (
                            <Button disabled={!file} busy={!!busy} onClick={() => upload(true)}>
                                Kiểm tra thử
                            </Button>
                        )}
                    </>
                )}
                <Notice kind="error">{error}</Notice>
            </div>
        </Sheet>
    );
}

export function Pager({ skip, setSkip, total, limit }) {
    return (
        <div className="flex gap-3 items-center justify-end">
            <span>{show(total)} kết quả</span>
            <Button kind="light" disabled={!skip} onClick={() => setSkip(skip - limit)}>
                Trước
            </Button>
            <span>{skip / limit + 1}</span>
            <Button
                kind="light"
                disabled={total == null || skip + limit >= total}
                onClick={() => setSkip(skip + limit)}
            >
                Sau
            </Button>
        </div>
    );
}

function Roster({ params, schoolId }) {
    const [q, setQ] = useState('');
    const [skip, setSkip] = useState(0);
    const [editing, setEditing] = useState(null);
    const [message, setMessage] = useState('');
    const limit = 30;
    const { data, loading, error, reload } = useLoad(
        () => query('dashboard/students', { ...params, q: q || undefined, skip, limit }),
        [q, skip, JSON.stringify(params)],
    );
    function finish(text) {
        setEditing(null);
        setMessage(text);
        if (skip) setSkip(0);
        else reload();
    }
    const close = () => setEditing(null);
    return (
        <>
            <div className="flex flex-wrap gap-2">
                <input
                    type="search"
                    className={inputClass + ' flex-1 min-w-[200px]'}
                    aria-label="Tìm học sinh"
                    placeholder="Tên hoặc tên đăng nhập"
                    value={q}
                    onChange={(e) => {
                        setQ(e.target.value);
                        setSkip(0);
                    }}
                />
                <Button onClick={() => setEditing('new')}>Thêm học sinh</Button>
                {window.CalmiApp ? (
                    <Notice>Mở Calmi trên máy tính để tải mẫu và nhập Excel.</Notice>
                ) : (
                    <Button kind="dark" onClick={() => setEditing('import')}>
                        Nhập Excel
                    </Button>
                )}
            </div>
            <Notice kind="success">{message}</Notice>
            <ListState loading={loading} error={error} empty={!data?.data?.length} onRetry={reload} />
            {!loading && !error && data && (
                <>
                    {!!data.data.length && (
                        <div className="panel overflow-x-auto">
                            <table className="min-w-[640px]">
                                <thead>
                                    <tr>
                                        {[
                                            'Học sinh',
                                            'Giới tính',
                                            'Khối',
                                            'Lớp',
                                            'Ngày ghi nhận trong kỳ',
                                            'Trạng thái',
                                        ].map((h) => (
                                            <th key={h}>{h}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.data.map((m) => (
                                        <tr key={m.id}>
                                            <td>
                                                <button
                                                    className="font-bold text-indigo-700 underline"
                                                    onClick={() => setEditing({ ...m, school_id: schoolId, role: 'STUDENT' })}
                                                >
                                                    {m.full_name}
                                                </button>
                                                <p>{m.username}</p>
                                            </td>
                                            <td>{show(m.gender)}</td>
                                            <td>{show(m.grade)}</td>
                                            <td>{m.class_name || 'Chưa xếp lớp'}</td>
                                            <td>{m.hidden ? '—' : show(m.checkin_days)}</td>
                                            <td>{m.status === 'ACTIVE' ? 'Hoạt động' : 'Đã khóa'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <Pager {...{ skip, setSkip, limit, total: data.total }} />
                </>
            )}
            {editing === 'import' && (
                <ImportSheet
                    schoolId={schoolId}
                    onClose={(created) => (created ? finish('Đã nhập học sinh.') : close())}
                />
            )}
            {editing === 'new' && <CreateSheet student open schoolId={schoolId} onCreated={finish} onClose={close} />}
            {editing?.id && (
                <EditSheet
                    student
                    member={editing}
                    onSaved={finish}
                    onClose={close}
                />
            )}
        </>
    );
}

export default function Students({ system }) {
    return (
        <div className="space-y-4">
            <Filters students system={system}>
                {(props) => <Roster key={JSON.stringify(props.params)} {...props} />}
            </Filters>
        </div>
    );
}
