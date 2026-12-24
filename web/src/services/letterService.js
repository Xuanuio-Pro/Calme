/** Letters (reports) of the signed-in student. Everything lives on the server; nothing is kept on the device. */
import { reportsAPI } from '../api/reports.js';

export const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PAGE = 20;

export const letterOptions = {
    where: ['Trong lớp học', 'Sân trường', 'Nhà vệ sinh', 'Cổng trường', 'Trên mạng', 'Đường đi học', 'Ở nhà'],
    who: ['Bạn cùng lớp', 'Anh chị lớp trên', 'Người lớn', 'Người lạ', 'Người trên mạng'],
};

const ICONS = {
    PHYSICAL: 'angry-customer_10618030', VERBAL: 'abuse_6305778', CYBERBULLYING: 'cyberbullying_9305661',
    EXCLUSION: 'prejudice_8730600', OTHER: 'funny_4138870',
};
export const incidentIcon = code => `/assets/${ICONS[code] || 'dislike_3387537'}.png`;

export async function getIncidentTypes() {
    const response = await reportsAPI.getIncidentTypes();
    return (response.data || []).map(type => ({ ...type, icon: incidentIcon(type.code) }));
}

export const getRecipients = async () => (await reportsAPI.getRecipients()).data;
export const getReportDetail = async id => (await reportsAPI.getReportDetail(id)).data;

export async function getMyReports(offset = 0) {
    const items = (await reportsAPI.getMyReports({ limit: PAGE, offset })).data || [];
    return { items, hasMore: items.length === PAGE };
}

export const buildContent = ({ type, where, who, note }) => [
    ['Vấn đề', type?.name], ['Địa điểm', where], ['Liên quan', who], ['Chi tiết', note?.trim()],
].filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');

/** Keep the usable images and explain in one sentence what was left out. */
export function checkFiles(current, added) {
    let error = '';
    const accepted = [...current];
    for (const file of added) {
        if (!IMAGE_TYPES.has(file.type)) error = 'Chỉ gửi được ảnh JPEG, PNG hoặc WebP.';
        else if (file.size > MAX_BYTES) error = `Ảnh "${file.name}" lớn hơn 5 MB.`;
        else if (accepted.length >= MAX_FILES) error = `Chỉ gửi được tối đa ${MAX_FILES} ảnh.`;
        else accepted.push(file);
    }
    return { accepted, error };
}

export const toDestinations = targets => [
    ...targets.users.map(id => ({ destination_type: 'INTERNAL_USER', destination_user_id: id })),
    ...targets.organizations.map(id => ({ destination_type: 'SUPPORT_ORG', destination_support_org_id: id })),
];

export async function submitLetter({ type, content, where, anonymous, files, targets }) {
    const form = new FormData();
    form.append('content', content);
    form.append('title', type.name);
    form.append('incident_type_id', type.id);
    form.append('location_text', where || '');
    form.append('is_anonymous', String(anonymous));
    form.append('include_school', String(targets.school));
    const destinations = toDestinations(targets);
    if (destinations.length) form.append('destinations_json', JSON.stringify(destinations));
    files.forEach(file => form.append('files', file));
    const { data } = await reportsAPI.submitReport(form);
    return { id: data.id, delivery: data.delivery_status, guidance: data.ai_guidance };
}
