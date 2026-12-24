import React, { useEffect, useState } from 'react';
import AttachmentImage from '../../components/AttachmentImage';
import { Badge, Button, ListState, Notice, Sheet, inputClass, useAction } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { ROLES, formatDateTime, severityInfo, statusInfo } from '../../utils/format';

const ACTION_LABELS = { NEW: 'Chuyển về mới', IN_PROGRESS: 'Bắt đầu xử lý', RESOLVED: 'Đã giải quyết', CLOSED: 'Đóng thư' };

const Assign = ({ desk, report, onAssigned }) => {
    const people = useLoad(() => desk.assignees().then(r => r.data || []), [desk]);
    const [userId, setUserId] = useState('');
    const { busy, error, run } = useAction();
    if (people.error) return <Notice kind="error">{people.error}</Notice>;
    if (people.data && !people.data.length) return <p className="text-sm text-gray-500">Trường chưa có giáo viên hoặc tư vấn viên nào để giao.</p>;
    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <select aria-label="Người nhận xử lý" value={userId} onChange={e => setUserId(e.target.value)} className={`${inputClass} flex-1 min-w-0`}>
                    <option value="">Chọn người nhận…</option>
                    {(people.data || []).map(p => <option key={p.id} value={p.id}>{p.full_name} ({ROLES[p.role] || p.role})</option>)}
                </select>
                <Button disabled={!userId} busy={busy === 'assign'} onClick={() => run('assign', async () => {
                    onAssigned((await desk.assign(report.id, Number(userId))).data);
                    setUserId('');
                })}>Giao</Button>
            </div>
            <Notice kind="error">{error}</Notice>
        </div>
    );
};

const ReportSheet = ({ reportId, desk, canAssign, onClose, onChanged }) => {
    const { data: report, error, loading, reload, setData } = useLoad(
        () => (reportId ? desk.detail(reportId).then(r => r.data) : Promise.resolve(null)), [reportId, desk]);
    const [note, setNote] = useState('');
    const [share, setShare] = useState(false);
    const [done, setDone] = useState('');
    const action = useAction();
    useEffect(() => { setNote(''); setShare(false); setDone(''); action.setError(''); }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps

    const update = (status, message) => action.run(status, async () => {
        setDone('');
        const response = await desk.updateStatus(report.id, status, note.trim() || null, share && !!note.trim());
        setData(response.data);
        setNote('');
        setShare(false);
        setDone(message);
        onChanged();
    });

    const current = report?.id === reportId ? report : null;
    return (
        <Sheet open={!!reportId} title={`Thư #${reportId || ''}`} onClose={onClose}>
            {!current ? <ListState loading={loading} error={error} onRetry={reload} /> : (
                <div className="space-y-5">
                    <div className="flex flex-wrap gap-2">
                        <Badge className={severityInfo(current.severity_level).badge}>Mức độ: {severityInfo(current.severity_level).label}</Badge>
                        <Badge className={statusInfo(current.status).badge}>{statusInfo(current.status).label}</Badge>
                    </div>
                    <section className="bg-[#F8F9FD] rounded-2xl p-4">
                        <h3 className="font-bold mb-1">{current.incident_type?.name}</h3>
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{current.content}</p>
                    </section>
                    <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-1.5 text-sm">
                        <dt className="text-gray-500">Người gửi</dt>
                        <dd>{current.reporter ? `${current.reporter.full_name}${current.reporter.class_name ? `, lớp ${current.reporter.class_name}` : ''}` : 'Ẩn danh'}</dd>
                        <dt className="text-gray-500">Gửi lúc</dt><dd>{formatDateTime(current.submitted_at)}</dd>
                        {current.location_text && <><dt className="text-gray-500">Địa điểm</dt><dd className="break-words">{current.location_text}</dd></>}
                        {current.destinations?.length > 0 && <><dt className="text-gray-500">Nơi nhận</dt><dd>{current.destinations.map(d => d.name).join(", ")}</dd></>}
                    </dl>
                    {current.attachments.length > 0 && (
                        <section>
                            <h3 className="font-bold mb-2">Ảnh đính kèm</h3>
                            <div className="grid grid-cols-3 gap-2">
                                {current.attachments.map((a, i) => <AttachmentImage key={a.id} fileId={a.file_id} index={i} />)}
                            </div>
                        </section>
                    )}
                    {current.receiver_guidance && (
                        <section className="bg-[#EBE9FF] rounded-2xl p-4">
                            <h3 className="font-bold mb-1 text-sm">Gợi ý xử lý (AI tạo, chỉ để tham khảo)</h3>
                            <p className="text-sm whitespace-pre-line">{current.receiver_guidance}</p>
                        </section>
                    )}
                    {canAssign && (
                        <section>
                            <h3 className="font-bold mb-2">Giao cho người xử lý</h3>
                            <Assign desk={desk} report={current} onAssigned={data => { setData(data); setDone('Đã giao thư. Người nhận đã được thông báo.'); }} />
                        </section>
                    )}
                    <section className="space-y-3">
                        <h3 className="font-bold">Phản hồi và cập nhật</h3>
                        <textarea aria-label="Nội dung ghi chú" className={`${inputClass} min-h-[90px]`} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} placeholder="Ghi chú xử lý hoặc lời nhắn cho học sinh" />
                        <label className="flex items-start gap-3 text-sm">
                            <input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#6C7AC9]" />
                            <span>Gửi lời này cho học sinh<span className="block text-xs text-gray-500">Không chọn thì chỉ người xử lý thấy.</span></span>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <Button kind="light" className="col-span-2" disabled={!note.trim()} busy={action.busy === current.status}
                                onClick={() => update(current.status, share ? 'Đã gửi lời nhắn cho học sinh.' : 'Đã lưu ghi chú nội bộ.')}>
                                {share ? 'Gửi lời nhắn' : 'Lưu ghi chú'}, giữ trạng thái
                            </Button>
                            {current.allowed_statuses.map(status => (
                                <Button key={status} kind={status === 'CLOSED' || status === 'NEW' ? 'light' : 'primary'} busy={action.busy === status}
                                    onClick={() => update(status, `Đã chuyển sang "${statusInfo(status).label}". Học sinh đã được thông báo.`)}>
                                    {ACTION_LABELS[status]}
                                </Button>
                            ))}
                        </div>
                        <Notice kind="error">{action.error}</Notice>
                        <Notice kind="success">{done}</Notice>
                    </section>
                    {current.status_history.length > 0 && (
                        <section>
                            <h3 className="font-bold mb-2">Lịch sử xử lý</h3>
                            <ol className="space-y-3">
                                {current.status_history.map((item, index) => (
                                    <li key={index} className="flex gap-3 text-sm">
                                        <span className={`w-2.5 h-2.5 mt-1.5 rounded-full shrink-0 ${statusInfo(item.to_status).dot}`} />
                                        <div className="min-w-0">
                                            <p className="font-bold">{item.from_status === item.to_status ? 'Ghi chú' : statusInfo(item.to_status).label}</p>
                                            <p className="text-xs text-gray-500">{formatDateTime(item.changed_at)}{item.changed_by ? ` · ${item.changed_by}` : ''}</p>
                                            {item.note && <p className="mt-1 bg-gray-50 rounded-lg p-2 whitespace-pre-wrap break-words">{item.note}<span className="block text-xs text-gray-500 mt-1">{item.shared ? 'Học sinh thấy lời này' : 'Chỉ nội bộ'}</span></p>}
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        </section>
                    )}
                </div>
            )}
        </Sheet>
    );
};

export default ReportSheet;
