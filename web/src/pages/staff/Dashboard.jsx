import React, { useEffect, useState } from 'react';
import { Button, ListState, Notice, useAction } from '../../components/ui';
import { getData, getFile } from '../../api/dashboard';
import { useLoad } from '../../hooks/useLoad';
import { warning, hiddenText, metric, moods, show, scope } from '../../utils/dashboard';
import { severityInfo, statusInfo } from '../../utils/format';
import Filters, { Choice } from './Filters';
import { Distribution, Series } from './Charts';

const reports = { overview: 'Tổng quan', mood: 'Cảm xúc', classes: 'Theo lớp', letters: 'Thư phản ánh' };

function Export({ params, report }) {
    const { busy, error, run } = useAction();
    useEffect(() => {
        let collapsed = [];
        function expand() {
            collapsed = [...document.querySelectorAll('.calmi-portal .series-data:not([open])')];
            collapsed.forEach((el) => {
                el.open = true;
            });
        }
        function restore() {
            collapsed.forEach((el) => {
                el.open = false;
            });
        }
        window.addEventListener('beforeprint', expand);
        window.addEventListener('afterprint', restore);
        return () => {
            window.removeEventListener('beforeprint', expand);
            window.removeEventListener('afterprint', restore);
        };
    }, []);
    if (window.CalmiApp) return <Notice>Mở Calmi trên máy tính để tải báo cáo hoặc in PDF.</Notice>;
    return (
        <div className="no-print flex flex-wrap gap-2">
            {['xlsx', 'csv'].map((format) => (
                <Button
                    key={format}
                    disabled={!!busy}
                    busy={busy === format}
                    onClick={() =>
                        run(format, () =>
                            getFile(
                                'dashboard/export',
                                { ...params, report, format },
                                'Calmi-' + report + '-' + params.to + '.' + format,
                            ),
                        )
                    }
                >
                    {format === 'xlsx' ? 'Tải Excel' : 'Tải CSV'}
                </Button>
            ))}
            <Button kind="dark" onClick={() => window.print()}>
                In / Lưu PDF
            </Button>
            <Notice kind="error">{error}</Notice>
        </div>
    );
}

function Cards({ items }) {
    return (
        <dl className={items.length % 3 === 0 ? 'metrics metrics-three' : 'metrics'}>
            {items.map(([label, value]) => (
                <div className="panel" key={label}>
                    <dt>{label}</dt>
                    <dd>{show(value)}</dd>
                </div>
            ))}
        </dl>
    );
}

function Letters({ data }) {
    return (
        <section className="panel">
            <h2>Thư theo loại sự việc · {show(data.total)} thư</h2>
            <p>Tính trên toàn trường hoặc toàn hệ thống, không lọc theo lớp hay khối.</p>
            {!data.total && <p>Chưa có dữ liệu</p>}
            {data.by_type.map((t) => (
                <div key={t.code} className="my-3">
                    <div className="flex justify-between">
                        <span>{t.name}</span>
                        <b>{show(t.count)}</b>
                    </div>
                    {data.total > 0 && t.count != null && (
                        <progress
                            aria-label={t.name}
                            className="w-full h-2 accent-indigo-600"
                            value={t.count}
                            max={data.total}
                        />
                    )}
                </div>
            ))}
            <p>
                Hoàn tất {show(data.completion_rate, '%')} · Phản hồi đầu tiên{' '}
                {show(data.average_first_response_hours, ' giờ')} · Giải quyết{' '}
                {show(data.average_resolution_hours, ' giờ')}
            </p>
            {[data.by_status, data.by_severity].map((group, i) => (
                <p key={i}>
                    {Object.entries(group)
                        .map(([k, n]) => (i ? severityInfo : statusInfo)(k).label + ' ' + show(n))
                        .join(' · ')}
                </p>
            ))}
        </section>
    );
}

async function loadDashboard(mode, report, params, dates, system) {
    const home = mode === 'home';
    const all = system && !params.school_id;
    const tasks = {};
    const schoolParams = scope(params, dates, true);
    if (home) tasks.alerts = getData('dashboard/alerts', scope(params, {}, true));
    if (home || report === 'letters') tasks.letters = getData('dashboard/letters', schoolParams);
    if (report !== 'letters') {
        tasks.overview = getData('dashboard/overview', params);
        if (home && all) tasks.admin = getData('admin/overview', dates);
        if (report !== 'classes') tasks.trend = getData('dashboard/mood/trend', params);
        if (mode !== 'export' || report === 'classes') {
            for (const by of report === 'classes' ? ['class'] : all ? ['school'] : ['grade', 'class'])
                tasks[by] = getData('dashboard/mood/breakdown', { ...params, by });
        }
    }
    const values = await Promise.all(Object.values(tasks));
    return Object.fromEntries(Object.keys(tasks).map((key, i) => [key, values[i]]));
}

function Preview({ mode, system, params, dates, level, report }) {
    const { data, error, loading, reload } = useLoad(
        () => loadDashboard(mode, report, params, dates, system),
        [mode, report, system, JSON.stringify(params)],
    );
    if (loading || error) return <ListState loading={loading} error={error} onRetry={reload} />;
    const { overview: o, admin, trend, alerts, letters } = data;
    const mood = o?.hidden ? null : o?.mood;
    return (
        <>
            {mode === 'export' && <Export {...{ params, report }} />}
            {admin && (
                <Cards
                    items={[
                        ['Trường hoạt động', show(admin.active_schools) + ' / ' + show(admin.schools)],
                        ['Giáo viên', admin.teachers],
                        ['Học sinh toàn hệ thống', admin.students],
                        ['Người dùng hoạt động', admin.active_users],
                    ]}
                />
            )}
            {o && (
                <>
                    {o.hidden ? (
                        <Notice>{hiddenText}</Notice>
                    ) : (
                        <>
                            <Cards
                                items={
                                    level
                                        ? [
                                              ['Mức cảm xúc', moods[level]],
                                              ['Lượt đã chọn', mood?.counts?.[level]],
                                              ['Tỷ lệ', show(metric(mood, level), '%')],
                                              ['Tổng lượt', mood?.entries],
                                          ]
                                        : [
                                              ['Học sinh', o.students],
                                              ['Đang hoạt động', o.active_students],
                                              ['Tỷ lệ ghi nhận', show(o.checkin_rate, '%')],
                                              ['Điểm trung bình', mood?.average],
                                              ['Cảm xúc tích cực', show(mood?.positive_rate, '%')],
                                              ['Cảm xúc tiêu cực', show(mood?.negative_rate, '%')],
                                          ]
                                }
                            />
                            {!mood ? (
                                <Notice>Chưa có dữ liệu cảm xúc.</Notice>
                            ) : (
                                !level && (
                                    <p>
                                        Kỳ trước {show(o.previous_average)} điểm · Trung tính {show(mood.neutral_rate, '%')}
                                    </p>
                                )
                            )}
                        </>
                    )}
                    {o.letters && mode === 'home' && (
                        <section>
                            <h2>Thư đang mở · {system && !params.school_id ? 'Toàn hệ thống' : 'Toàn trường'}</h2>
                            <p className="mb-3">Không áp dụng bộ lọc khối, lớp và thời gian. Thư cần ưu tiên gồm mức Cao và Khẩn cấp.</p>
                            <Cards items={[
                                ['Thư mới', o.letters.new],
                                ['Thư đang xử lý', o.letters.in_progress],
                                ['Thư cần ưu tiên', o.letters.urgent],
                            ]} />
                        </section>
                    )}
                    {!o.hidden && trend && (
                        <div className="chart-grid">
                            <Series title="Biến động cảm xúc" rows={trend} level={level} line />
                            <Distribution overview={o} level={level} />
                        </div>
                    )}
                    {Object.entries({ school: 'So sánh trường', grade: 'So sánh khối', class: 'So sánh lớp' }).map(
                        ([k, title]) => !o.hidden && data[k] && <Series key={k} title={title} rows={data[k]} level={level} />,
                    )}
                </>
            )}
            <div className={alerts ? 'chart-grid' : ''}>
                {letters && <Letters data={letters} />}
                {alerts && (
                    <section className="panel">
                        <h2>Cảnh báo gần đây</h2>
                        <Notice>{warning}</Notice>
                        {!alerts.length && <p>Không có cảnh báo</p>}
                        {alerts.map((a, i) => (
                            <div key={i} className="border-t mt-3 pt-3">
                                <b>
                                    {a.level === 'high' ? 'Cao' : 'Trung bình'} · {a.title}
                                </b>
                                <p>{a.detail}</p>
                            </div>
                        ))}
                    </section>
                )}
            </div>
        </>
    );
}

export default function Dashboard({ mode, system }) {
    const [report, setReport] = useState('overview');
    return (
        <div className="space-y-4">
            {mode === 'export' && (
                <>
                    <div className="no-print max-w-sm">
                        <Choice
                            label="Loại báo cáo"
                            value={report}
                            options={Object.entries(reports)}
                            onChange={setReport}
                        />
                    </div>
                    <h2>Báo cáo {reports[report].toLowerCase()}</h2>
                </>
            )}
            <Filters system={system} letters={report === 'letters'} monitor={mode === 'monitor'}>
                {(props) => (
                    <Preview key={report + JSON.stringify(props.params)} {...props} {...{ system, mode, report }} />
                )}
            </Filters>
        </div>
    );
}
