import React, { useEffect, useMemo, useState } from 'react';
import { reportsDesk } from '../../api/manage';
import { Badge, Button, ListState, Notice } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { SEVERITY, formatDateTime, severityInfo, statusInfo } from '../../utils/format';
import ReportSheet from './ReportSheet';

const PAGE = 20;
const FILTERS = [['', 'Tất cả'], ['NEW', 'Mới'], ['IN_PROGRESS', 'Đang xử lý'], ['RESOLVED', 'Đã giải quyết'], ['CLOSED', 'Đã đóng']];
const EMPTY = {
    SYSTEM_ADMIN: 'Không có thư nào đang thiếu nơi tiếp nhận.',
};

const ReportsTab = ({ user, openReport, onReportOpened }) => {
    const desk = useMemo(() => reportsDesk(user.role), [user.role]);
    const portal = ['SCHOOL_ADMIN','SYSTEM_ADMIN'].includes(user.role);
    const [search,setSearch] = useState('');
    const [q,setQ] = useState('');
    useEffect(()=>{
        const timer = setTimeout(()=>setQ(search.trim()),300);
        return ()=>clearTimeout(timer);
    },[search]);
    const [status, setStatus] = useState('');
    const [severity, setSeverity] = useState('');
    const [selected, setSelected] = useState(null);
    const [more, setMore] = useState({ busy: false, error: '' });
    const stats = useLoad(() => desk.stats().then(r => r.data), [desk]);
    const reports = useLoad(() => desk.list({ q, status, severity, limit: PAGE, skip: 0 })
        .then(r => ({ items: r.data || [], total: r.total || 0 })), [desk, q, status, severity]);

    // A notification asks for one report.
    useEffect(() => {
        if (openReport) { setSelected(openReport); onReportOpened(); }
    }, [openReport]); // eslint-disable-line react-hooks/exhaustive-deps

    const loadMore = async () => {
        setMore({ busy: true, error: '' });
        try {
            const response = await desk.list({ q, status, severity, limit: PAGE, skip: reports.data.items.length });
            reports.setData(prev => {
                if (prev !== reports.data) return prev;
                const known = new Set(prev.items.map(r => r.id));
                return { items: [...prev.items, ...(response.data || []).filter(r => !known.has(r.id))], total: response.total || 0 };
            });
            setMore({ busy: false, error: '' });
        } catch (error) { setMore({ busy: false, error: error.message }); }
    };

    const refresh = () => { stats.reload(); reports.reload(); };
    const s = stats.data;
    const levels = s?.by_severity;
    const urgent = levels?.emergency == null || levels.high == null ? null : levels.emergency + levels.high;
    const items = reports.data?.items || [];

    return (
        <div className="space-y-4">
            {user.role === 'SYSTEM_ADMIN' && (
                <Notice>Ở đây chỉ có thư không tìm được nơi tiếp nhận (học sinh chưa vào trường, hoặc trường chưa có quản trị viên). Thư đã gửi cho trường hay tổ chức không hiện với Admin hệ thống.</Notice>
            )}
            {stats.error && <ListState error={stats.error} onRetry={stats.reload}/>}
            {s && !stats.error && (
                <div className="grid grid-cols-3 gap-2 text-center">
                    {[['Mới', s.new_reports, 'text-purple-700'], ['Đang xử lý', s.in_progress_reports, 'text-blue-700'], ['Đã giải quyết', s.resolved_reports, 'text-green-700']].map(([label, value, color]) => (
                        <div key={label} className="bg-white rounded-2xl py-3 px-1 shadow-sm">
                            <p className={`text-2xl font-bold ${color}`}>{value ?? '—'}</p>
                            <p className="text-xs text-gray-500">{label}</p>
                        </div>
                    ))}
                </div>
            )}
            {!stats.error && urgent > 0 && <p role="status" className="bg-red-50 text-red-700 text-sm font-bold rounded-2xl p-3">Có {urgent} thư mức cao hoặc khẩn cấp chưa giải quyết xong. Cảnh báo chỉ để định hướng hỗ trợ, không dùng để chẩn đoán.</p>}

            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
                {FILTERS.map(([value, label]) => (
                    <button key={value} onClick={() => setStatus(value)} aria-pressed={status === value}
                        className={`px-4 min-h-[40px] rounded-xl text-sm font-bold whitespace-nowrap ${status === value ? 'bg-[#363853] text-white' : 'bg-white text-gray-600'}`}>{label}</button>
                ))}
            </div>
            {portal && <input className="w-full p-3 rounded-xl" type="search" aria-label="Tìm thư" placeholder="Tìm theo mã hoặc tiêu đề" value={search} onChange={e=>setSearch(e.target.value)}/>}
            <select aria-label="Lọc theo mức độ" value={severity} onChange={e => setSeverity(e.target.value)} className="w-full bg-white rounded-xl px-4 min-h-[44px] text-sm">
                <option value="">Mọi mức độ</option>
                {Object.entries(SEVERITY).map(([code, info]) => <option key={code} value={code}>{info.label}</option>)}
            </select>

            <ListState loading={reports.loading && !items.length} error={reports.error} empty={!items.length}
                emptyText={q || status || severity ? 'Không có thư nào khớp bộ lọc.' : EMPTY[user.role] || 'Chưa có thư nào gửi đến bạn.'} onRetry={reports.reload} />
            {!reports.error && (
                <div className={`space-y-3 ${reports.loading ? 'opacity-60' : ''}`}>
                    {portal && items.length>0 && <div className="panel hidden lg:block overflow-x-auto">
                        <table><thead><tr>{['Mã','Tiêu đề','Loại sự việc','Thời gian','Mức độ','Trạng thái'].map(h=><th key={h}>{h}</th>)}</tr></thead>
                            <tbody>{items.map(r=><tr key={r.id}>
                                <td>#{r.id}</td><td><button className="font-bold text-indigo-700 text-left underline" onClick={()=>setSelected(r.id)}>{r.title || 'Mở thư'}</button></td>
                                <td>{r.incident_type?.name || r.incident_type_name}</td><td>{formatDateTime(r.submitted_at)}</td>
                                <td><Badge className={severityInfo(r.severity_level).badge}>{severityInfo(r.severity_level).label}</Badge></td>
                                <td><Badge className={statusInfo(r.status).badge}>{statusInfo(r.status).label}</Badge></td>
                            </tr>)}</tbody>
                        </table>
                    </div>}
                    {items.map(report => {
                        const type = report.incident_type?.name || report.incident_type_name || 'Thư';
                        return (
                            <button key={report.id} onClick={() => setSelected(report.id)} className={(portal ? "lg:hidden " : "")+"w-full text-left bg-white rounded-2xl p-4 shadow-sm active:scale-[0.99] transition-transform"}>
                                <span className="flex flex-wrap items-center gap-2 mb-2">
                                    <Badge className={severityInfo(report.severity_level).badge}>{severityInfo(report.severity_level).label}</Badge>
                                    <Badge className={statusInfo(report.status).badge}>{statusInfo(report.status).label}</Badge>
                                    <span className="ml-auto text-xs text-gray-400">#{report.id}</span>
                                </span>
                                <span className="block font-bold">{report.title || type}</span>
                                {report.title && report.title !== type && <span className="block text-sm text-gray-600">{type}</span>}
                                <span className="block text-xs text-gray-500 mt-1">{formatDateTime(report.submitted_at)}</span>
                            </button>
                        );
                    })}
                    {reports.data && items.length < reports.data.total && (
                        <Button kind="light" className="w-full" busy={more.busy} onClick={loadMore}>Xem thêm ({reports.data.total - items.length})</Button>
                    )}
                    <Notice kind="error">{more.error}</Notice>
                </div>
            )}

            <ReportSheet key={selected} canRate={portal} reportId={selected} desk={desk} canAssign={user.role === 'SCHOOL_ADMIN'} onClose={() => setSelected(null)} onChanged={refresh} />
        </div>
    );
};

export default ReportsTab;
