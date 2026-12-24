import React, { useCallback, useEffect, useRef, useState } from 'react';
import AttachmentImage from '../components/AttachmentImage';
import { Badge, ListState, Notice, Sheet } from '../components/ui';
import { useLoad } from '../hooks/useLoad';
import {
    MAX_FILES, buildContent, checkFiles, getIncidentTypes, getMyReports, getRecipients, getReportDetail, letterOptions, submitLetter,
} from '../services/letterService';
import { ORG_TYPES, ROLES, formatDateTime, statusInfo } from '../utils/format';

const EMPTY_FORM = { type: null, where: '', who: '', note: '' };
const EMPTY_TARGETS = { school: false, users: [], organizations: [] };
const chip = active => `px-4 min-h-[40px] rounded-full text-sm font-bold border transition-all ${active ? 'bg-[#FF7D99] text-white border-[#FF7D99]' : 'bg-white/70 text-[#363853] border-transparent'}`;

const Toggle = ({ checked, onChange, label }) => (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={`w-14 h-8 rounded-full p-1 transition-colors shrink-0 ${checked ? 'bg-[#FF7D99]' : 'bg-gray-300'}`}>
        <span className={`block w-6 h-6 bg-white rounded-full shadow-md transition-transform ${checked ? 'translate-x-6' : ''}`} />
    </button>
);

const Choice = ({ checked, onChange, title, description, disabled }) => (
    <label className={`flex items-start gap-3 bg-white/80 rounded-xl p-3 ${disabled ? 'opacity-60' : ''}`}>
        <input type="checkbox" className="mt-0.5 w-5 h-5 accent-[#FF7D99]" checked={checked} disabled={disabled} onChange={onChange} />
        <span className="min-w-0"><span className="block font-bold text-sm">{title}</span>{description && <span className="block text-xs text-gray-600">{description}</span>}</span>
    </label>
);

const Recipients = ({ data, targets, setTargets }) => {
    const toggle = (key, id) => setTargets(prev => ({
        ...prev, [key]: prev[key].includes(id) ? prev[key].filter(x => x !== id) : [...prev[key], id],
    }));
    const nobody = !data.school_available && !data.staff.length && !data.organizations.length;
    return (
        <div className="space-y-2">
            {data.school && <Choice title={`Nhà trường (${data.school.name})`} disabled={!data.school_available} checked={targets.school}
                description={data.school_available ? 'Quản trị viên của trường sẽ đọc thư' : 'Trường chưa có người tiếp nhận'}
                onChange={() => setTargets(prev => ({ ...prev, school: !prev.school }))} />}
            {data.staff.map(p => <Choice key={p.id} title={p.full_name} description={p.position || ROLES[p.role]} checked={targets.users.includes(p.id)} onChange={() => toggle('users', p.id)} />)}
            {data.organizations.map(o => <Choice key={o.id} title={o.name} description={o.description || ORG_TYPES[o.type]} checked={targets.organizations.includes(o.id)} onChange={() => toggle('organizations', o.id)} />)}
            {!data.school && <Notice>Bạn chưa vào trường nào. Xin mã trường từ thầy cô rồi nhập ở mục Tài khoản để gửi thư cho nhà trường.</Notice>}
            {nobody && <Notice>Hiện chưa có nơi nhận nào. Thư của bạn sẽ chuyển đến quản trị viên Calmi. Nếu cần giúp ngay, hãy gọi 111.</Notice>}
        </div>
    );
};

const FilePicker = ({ files, setFiles, setError }) => {
    const input = useRef(null);
    const [previews, setPreviews] = useState([]);
    useEffect(() => {
        const urls = files.map(f => URL.createObjectURL(f));
        setPreviews(urls);
        return () => urls.forEach(url => URL.revokeObjectURL(url));
    }, [files]);
    const add = event => {
        const { accepted, error } = checkFiles(files, [...event.target.files]);
        event.target.value = '';
        setFiles(accepted);
        setError(error);
    };
    return (
        <div className="grid grid-cols-4 gap-2">
            {files.map((file, index) => (
                <div key={`${file.name}-${index}`} className="relative">
                    <img src={previews[index]} alt={file.name} className="w-full h-20 object-cover rounded-xl bg-white" />
                    <button type="button" aria-label={`Bỏ ảnh ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))} className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-[#363853] text-white text-xs">✕</button>
                </div>
            ))}
            {files.length < MAX_FILES && (
                <button type="button" onClick={() => input.current.click()} className="h-20 rounded-xl border-2 border-dashed border-[#FF7D99]/50 text-[#D6456A] text-xs font-bold">+ Thêm ảnh</button>
            )}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={add} />
        </div>
    );
};

const DELIVERY = {
    SENT: 'Thư đã được chuyển đến nơi tiếp nhận.',
    NO_RECIPIENT: 'Chưa có nơi nhận phù hợp nên thư được chuyển cho quản trị viên Calmi.',
    PENDING: 'Thư đã được lưu, nhưng nơi nhận chưa có người đọc trên Calmi. Nếu cần giúp ngay, hãy gọi 111.',
};

const Sent = ({ result, onHistory, onAgain }) => (
    <div className="h-full bg-[#FFE2E9] p-6 overflow-y-auto flex">
        <div className="bg-white rounded-[32px] p-7 shadow-xl w-full m-auto text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl text-green-600" aria-hidden="true">✓</div>
            <h2 className="text-2xl font-bold text-[#363853] mb-2">{result.delivery === 'SENT' ? 'Đã gửi thư' : 'Đã lưu thư'}</h2>
            <p className="text-gray-600 mb-5 text-sm">{DELIVERY[result.delivery] || DELIVERY.PENDING}</p>
            {result.guidance && (
                <div className="bg-blue-50 p-4 rounded-xl text-left mb-5">
                    <h3 className="font-bold text-blue-800 text-sm mb-1">Gợi ý cho bạn lúc này</h3>
                    <p className="text-blue-900 text-sm whitespace-pre-line leading-relaxed">{result.guidance}</p>
                </div>
            )}
            <button onClick={onHistory} className="w-full py-4 bg-[#FF7D99] text-white rounded-2xl font-bold">Xem thư đã gửi</button>
            <button onClick={onAgain} className="w-full mt-2 py-3 text-[#D6456A] font-bold">Viết thư khác</button>
        </div>
    </div>
);

const LetterSheet = ({ id, onClose }) => {
    const { data, error, loading, reload } = useLoad(() => (id ? getReportDetail(id) : Promise.resolve(null)), [id]);
    const letter = data?.id === id ? data : null;
    return (
        <Sheet open={!!id} title="Chi tiết thư" onClose={onClose}>
            {!letter ? <ListState loading={loading} error={error} onRetry={reload} /> : (
                <div className="space-y-5">
                    <section className="bg-[#FFF4F7] p-4 rounded-2xl">
                        <div className="flex flex-wrap gap-2 mb-2">
                            <Badge className={statusInfo(letter.status).badge}>{statusInfo(letter.status).student}</Badge>
                            <Badge className="bg-[#363853] text-white">{letter.is_anonymous ? 'Ẩn danh' : 'Có tên bạn'}</Badge>
                        </div>
                        <h3 className="font-bold">{letter.incident_type?.name}</h3>
                        <p className="text-xs text-gray-500 mb-2">{formatDateTime(letter.submitted_at)}</p>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{letter.content}</p>
                        {letter.recipients.length > 0 && <p className="text-xs text-gray-600 mt-3">Gửi đến: {letter.recipients.join(', ')}</p>}
                    </section>
                    {letter.attachments.length > 0 && <div className="grid grid-cols-3 gap-2">{letter.attachments.map((a, i) => <AttachmentImage key={a.id} fileId={a.file_id} index={i} />)}</div>}
                    <section>
                        <h3 className="font-bold mb-2">Phản hồi</h3>
                        {!letter.history.length ? <p className="bg-gray-50 rounded-2xl p-4 text-sm text-gray-600">Thư đang chờ người tiếp nhận xem. Bạn sẽ nhận được thông báo khi có phản hồi.</p> : (
                            <ol className="space-y-3">
                                {letter.history.map((item, i) => (
                                    <li key={i} className="bg-green-50 rounded-2xl p-4 text-sm">
                                        <p className="font-bold text-green-800">{item.from_status === item.to_status ? 'Lời nhắn cho bạn' : statusInfo(item.to_status).student}</p>
                                        <p className="text-xs text-green-700">{formatDateTime(item.changed_at)}</p>
                                        {item.note && <p className="mt-2 text-green-900 whitespace-pre-wrap break-words">{item.note}</p>}
                                    </li>
                                ))}
                            </ol>
                        )}
                    </section>
                    {letter.ai_guidance && (
                        <section className="bg-blue-50 rounded-2xl p-4">
                            <h3 className="text-sm font-bold text-blue-800 mb-1">Gợi ý cho bạn</h3>
                            <p className="text-sm text-blue-900 whitespace-pre-line">{letter.ai_guidance}</p>
                        </section>
                    )}
                </div>
            )}
        </Sheet>
    );
};

const History = ({ onOpen }) => {
    const letters = useLoad(() => getMyReports(), []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const items = letters.data?.items || [];
    const more = async () => {
        setBusy(true);
        setError('');
        try {
            const page = await getMyReports(items.length);
            letters.setData(prev => ({ items: [...prev.items, ...page.items], hasMore: page.hasMore }));
        } catch (err) { setError(err.message); }
        finally { setBusy(false); }
    };
    return (
        <div className="space-y-3">
            <ListState loading={letters.loading && !items.length} error={letters.error} empty={!items.length} emptyText="Bạn chưa gửi thư nào." onRetry={letters.reload} />
            {!letters.error && items.map(letter => (
                <button key={letter.id} onClick={() => onOpen(letter.id)} className="w-full bg-white rounded-2xl p-4 shadow-sm text-left">
                    <span className="flex justify-between items-center gap-2 mb-1">
                        <span className="text-gray-500 text-xs">{formatDateTime(letter.submitted_at)}</span>
                        <Badge className={statusInfo(letter.status).badge}>{statusInfo(letter.status).student}</Badge>
                    </span>
                    <span className="block font-bold text-[#363853]">{letter.incident_type?.name || letter.title || 'Thư'}</span>
                    {letter.latest_reply && <span className="block text-sm text-green-700 mt-2 line-clamp-2">Phản hồi: {letter.latest_reply}</span>}
                </button>
            ))}
            {letters.data?.hasMore && <button onClick={more} disabled={busy} className="w-full py-3 bg-white/70 rounded-2xl font-bold text-sm">{busy ? 'Đang tải…' : 'Xem thêm'}</button>}
            <Notice kind="error">{error}</Notice>
        </div>
    );
};

const AnonymousLetter = ({ onBack, reportId = null }) => {
    const [view, setView] = useState(reportId ? 'history' : 'write');
    const [form, setForm] = useState(EMPTY_FORM);
    const [files, setFiles] = useState([]);
    const [anonymous, setAnonymous] = useState(true);
    const [targets, setTargets] = useState(EMPTY_TARGETS);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState(null);
    const [openId, setOpenId] = useState(reportId);
    const setup = useLoad(() => Promise.all([getIncidentTypes(), getRecipients()])
        .then(([types, recipients]) => ({ types, recipients })), []);

    // The school is the usual choice, so it starts selected.
    const recipients = setup.data?.recipients;
    useEffect(() => { if (recipients) setTargets({ ...EMPTY_TARGETS, school: recipients.school_available }); }, [recipients]);

    const pick = useCallback((key, value) => { setForm(prev => ({ ...prev, [key]: prev[key] === value ? '' : value })); setError(''); }, []);
    const choices = recipients && (recipients.school_available || recipients.staff.length > 0 || recipients.organizations.length > 0);
    const chosen = targets.school || targets.users.length > 0 || targets.organizations.length > 0;
    const problem = !form.type ? 'Hãy chọn điều đã xảy ra.' : choices && !chosen ? 'Hãy chọn ít nhất một nơi nhận thư.' : '';

    const send = async () => {
        if (problem) { setError(problem); return; }
        setSending(true);
        setError('');
        try {
            setResult(await submitLetter({ type: form.type, content: buildContent(form), where: form.where, anonymous, files, targets }));
            setForm(EMPTY_FORM);
            setFiles([]);
        } catch (err) {
            // Nothing is cleared, so the student can try again without retyping.
            setError(err.response ? err.message : 'Chưa gửi được thư. Bạn kiểm tra mạng rồi thử lại nhé, nội dung vẫn còn ở đây.');
        } finally { setSending(false); }
    };

    if (result) return <Sent result={result} onHistory={() => { setResult(null); setView('history'); }} onAgain={() => setResult(null)} />;

    return (
        <div className="flex flex-col h-full bg-[#FFE2E9] text-[#363853] relative overflow-hidden animate-slide-in">
            <div className="px-6 py-5 flex items-center gap-4">
                <button onClick={onBack} aria-label="Quay lại" className="w-10 h-10 bg-white/60 rounded-full flex items-center justify-center">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#363853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                </button>
                <h1 className="text-2xl font-bold">Hòm thư ẩn danh</h1>
            </div>
            <div className="mx-6 mb-4 bg-white/50 p-1 rounded-2xl grid grid-cols-2">
                {[['write', 'Viết thư'], ['history', 'Thư đã gửi']].map(([key, label]) => (
                    <button key={key} onClick={() => setView(key)} aria-pressed={view === key} className={`min-h-[44px] rounded-xl text-sm font-bold ${view === key ? 'bg-white text-[#D6456A] shadow-sm' : 'text-[#363853]/70'}`}>{label}</button>
                ))}
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-6 scrollbar-hide">
                {view === 'history' ? <History onOpen={setOpenId} /> : !setup.data ? <ListState loading={setup.loading} error={setup.error} onRetry={setup.reload} /> : (
                    <div className="space-y-6">
                        <section>
                            <h2 className="font-bold mb-3 text-lg">Điều gì đã xảy ra?</h2>
                            <div className="grid grid-cols-2 gap-3">
                                {setup.data.types.map(type => (
                                    <button key={type.id} onClick={() => { setForm(prev => ({ ...prev, type })); setError(''); }} aria-pressed={form.type?.id === type.id}
                                        className={`p-3 rounded-xl flex items-center gap-3 text-left ${form.type?.id === type.id ? 'bg-[#FF7D99] text-white shadow-lg' : 'bg-white/80'}`}>
                                        <img src={type.icon} className="w-10 h-10 object-contain shrink-0" alt="" />
                                        <span className="font-bold text-sm">{type.name}</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                        {[['where', 'Chuyện xảy ra ở đâu?', letterOptions.where], ['who', 'Ai liên quan?', letterOptions.who]].map(([key, title, options]) => (
                            <section key={key}>
                                <h2 className="font-bold mb-3 text-lg">{title}</h2>
                                <div className="flex flex-wrap gap-2">
                                    {options.map(value => <button key={value} onClick={() => pick(key, value)} aria-pressed={form[key] === value} className={chip(form[key] === value)}>{value}</button>)}
                                </div>
                            </section>
                        ))}
                        <section>
                            <h2 className="font-bold mb-3 text-lg">Kể thêm (nếu bạn muốn)</h2>
                            <textarea aria-label="Kể thêm" className="w-full min-h-[110px] bg-white/80 rounded-xl p-4 outline-none focus:ring-2 focus:ring-[#FF7D99]/50 resize-none" maxLength={5000} placeholder="Viết theo cách của bạn…" value={form.note} onChange={e => setForm(prev => ({ ...prev, note: e.target.value }))} />
                            <p className="text-xs text-gray-600 mt-3 mb-2">Ảnh làm rõ sự việc: tối đa {MAX_FILES} ảnh, mỗi ảnh 5 MB. Vị trí chụp ẩn trong ảnh sẽ được xóa.</p>
                            <FilePicker files={files} setFiles={setFiles} setError={setError} />
                        </section>
                        <section>
                            <h2 className="font-bold mb-3 text-lg">Gửi cho ai?</h2>
                            <Recipients data={setup.data.recipients} targets={targets} setTargets={value => { setTargets(value); setError(''); }} />
                        </section>
                        <section className="bg-[#FFF4F7] rounded-2xl p-4 flex items-center gap-4">
                            <div className="flex-1">
                                <p className="font-bold">Gửi ẩn danh</p>
                                <p className="text-xs text-gray-600">{anonymous ? 'Người nhận không thấy tên bạn.' : 'Người nhận sẽ thấy tên và lớp của bạn.'}</p>
                            </div>
                            <Toggle checked={anonymous} onChange={setAnonymous} label="Gửi ẩn danh" />
                        </section>
                        <Notice kind="error">{error}</Notice>
                        <button onClick={send} disabled={sending} className={`w-full py-4 text-white rounded-[20px] font-bold text-lg ${problem || sending ? 'bg-gray-400' : 'bg-[#FF7D99] shadow-lg'}`}>{sending ? 'Đang gửi…' : 'Gửi thư'}</button>
                    </div>
                )}
            </div>
            <LetterSheet id={openId} onClose={() => setOpenId(null)} />
        </div>
    );
};

export default AnonymousLetter;
