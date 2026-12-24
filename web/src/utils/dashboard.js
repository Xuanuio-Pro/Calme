export const moods = { 100: 'Rất vui', 80: 'Vui', 60: 'Bình thường', 40: 'Buồn', 20: 'Tức giận' };
export const hiddenText = 'Nhóm quá ít học sinh để hiển thị';
export const warning = 'Cảnh báo chỉ để định hướng hỗ trợ, không dùng để chẩn đoán.';
export const show = (value, unit = '') => (value == null ? '—' : value + unit);

const localDay = (date) =>
    [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join(
        '-',
    );

export function period(filter, semesters = [], today = new Date()) {
    const { range, semester } = filter;
    let { from, to } = filter;
    if (range === 'semester') {
        const term = semesters.find((s) => String(s.id) === semester);
        from = term?.starts_on;
        to = term?.ends_on;
    } else if (range !== 'custom') {
        const start = new Date(today);
        start.setDate(start.getDate() - Number(range) + 1);
        from = localDay(start);
        to = localDay(today);
    }
    const diff = (Date.parse(to) - Date.parse(from)) / 86400000;
    return diff >= 0 && diff < 370 ? { from, to } : null;
}

export function scope({ school_id, grade, class_id }, dates, letters = false) {
    const params = { ...dates };
    if (school_id) params.school_id = school_id;
    if (!letters && grade) params.grade = grade;
    if (!letters && class_id) params.class_id = class_id;
    return params;
}

export function percent(count, total) {
    return count == null || !(total > 0) ? null : Math.round((count * 1000) / total) / 10;
}

export function metric(row, level) {
    if (!row || row.hidden) return null;
    return level ? percent(row.counts?.[level], row.entries) : (row.average ?? null);
}
