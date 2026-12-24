import React, { useState } from 'react';
import { Field, inputClass, ListState, Notice } from '../../components/ui';
import { useLoad } from '../../hooks/useLoad';
import { getData } from '../../api/dashboard';
import { period, scope, moods } from '../../utils/dashboard';
import { formatDate } from '../../utils/format';

export function Choice({ label, value, options, onChange }) {
    return (
        <Field label={label}>
            <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
                {options.map(([id, name]) => (
                    <option key={id} value={id}>
                        {name}
                    </option>
                ))}
            </select>
        </Field>
    );
}

export default function Filters({ system, students = false, letters = false, monitor = false, children }) {
    const [school, setSchool] = useState('');
    const [grade, setGrade] = useState('');
    const [room, setRoom] = useState('');
    const [level, setLevel] = useState('');
    const [time, setTime] = useState({ range: '30', ...period({ range: '30' }) });
    const { data, error, loading, reload } = useLoad(
        () => getData('dashboard/filters', school ? { school_id: school } : {}),
        [school],
    );
    if (loading || error) return <ListState {...{ loading, error }} onRetry={reload} />;
    const { classes, grades, semesters } = data;
    const semester = time.semester ?? String(semesters.find((s) => s.current)?.id ?? semesters[0]?.id ?? '');
    const dates = period({ ...time, semester }, semesters);
    const params = scope({ school_id: school, grade, class_id: room }, dates, letters);
    const group = !letters && (!system || !!school);
    const selected = classes.find((c) => String(c.id) === room);
    const name = [
        data.school?.name || (system ? 'Toàn hệ thống' : 'Toàn trường'),
        group && grade && 'Khối ' + grade,
        group && selected?.name,
    ]
        .filter(Boolean)
        .join(' · ');
    return (
        <>
            <div className="panel controls no-print">
                {system && (
                    <Choice
                        label="Trường"
                        value={school}
                        options={[['', 'Tất cả trường'], ...data.schools.map((s) => [s.id, s.name])]}
                        onChange={(v) => {
                            setSchool(v);
                            setGrade('');
                            setRoom('');
                            setTime({ ...time, semester: undefined });
                        }}
                    />
                )}
                {group && (
                    <>
                        <Choice
                            label="Khối"
                            value={grade}
                            options={[['', 'Mọi khối'], ...grades.map((g) => [g, g])]}
                            onChange={(v) => {
                                setGrade(v);
                                setRoom('');
                            }}
                        />
                        <Choice
                            label="Lớp"
                            value={room}
                            onChange={setRoom}
                            options={[
                                ['', 'Mọi lớp'],
                                ...(students && !grade ? [['0', 'Chưa xếp lớp']] : []),
                                ...classes
                                    .filter((c) => !grade || String(c.grade) === grade)
                                    .map((c) => [c.id, c.name]),
                            ]}
                        />
                    </>
                )}
                <Choice
                    label="Thời gian"
                    value={time.range}
                    onChange={(range) => setTime({ ...time, range })}
                    options={[
                        ['1', 'Hôm nay'],
                        ['7', '7 ngày'],
                        ['30', '30 ngày'],
                        ['semester', 'Học kỳ'],
                        ['custom', 'Tùy chọn'],
                    ]}
                />
                {time.range === 'semester' && (
                    <Choice
                        label="Học kỳ"
                        value={semester}
                        onChange={(v) => setTime({ ...time, semester: v })}
                        options={semesters.map((s) => [s.id, s.name + ' · ' + s.year])}
                    />
                )}
                {time.range === 'custom' &&
                    ['from', 'to'].map((k) => (
                        <Field key={k} label={k === 'from' ? 'Từ ngày' : 'Đến ngày'}>
                            <input
                                type="date"
                                className={inputClass}
                                value={time[k]}
                                onChange={(e) => setTime({ ...time, [k]: e.target.value })}
                            />
                        </Field>
                    ))}
                {monitor && (
                    <Choice
                        label="Mức cảm xúc"
                        value={level}
                        onChange={setLevel}
                        options={[['', 'Tất cả'], ...Object.entries(moods).reverse()]}
                    />
                )}
            </div>
            {!dates ? (
                <Notice kind="error">
                    {time.range === 'semester'
                        ? 'Chưa có học kỳ hợp lệ.'
                        : 'Chọn ngày bắt đầu và kết thúc hợp lệ, tối đa 370 ngày.'}
                </Notice>
            ) : students && system && !school ? (
                <Notice>Chọn trường để quản lý học sinh.</Notice>
            ) : (
                <>
                    <p className="font-semibold">
                        {name} · {formatDate(dates.from)} – {formatDate(dates.to)}
                    </p>
                    {children({ params, dates, level, classes, schoolId: data.school?.id || school })}
                </>
            )}
        </>
    );
}
