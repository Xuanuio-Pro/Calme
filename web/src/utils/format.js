/** Labels, colours and dates shared by the student and staff screens. */
export const STATUS = {
    NEW: { label: 'Mới tiếp nhận', student: 'Đang chờ', badge: 'bg-purple-100 text-purple-700', dot: 'bg-purple-500' },
    IN_PROGRESS: { label: 'Đang xử lý', student: 'Đang xử lý', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
    RESOLVED: { label: 'Đã giải quyết', student: 'Đã giải quyết', badge: 'bg-green-100 text-green-700', dot: 'bg-green-500' },
    CLOSED: { label: 'Đã đóng', student: 'Đã đóng', badge: 'bg-gray-200 text-gray-600', dot: 'bg-gray-500' },
};

export const SEVERITY = {
    EMERGENCY: { label: 'Khẩn cấp', badge: 'bg-red-600 text-white' },
    HIGH: { label: 'Cao', badge: 'bg-orange-100 text-orange-700' },
    MEDIUM: { label: 'Trung bình', badge: 'bg-yellow-100 text-yellow-800' },
    LOW: { label: 'Thấp', badge: 'bg-sky-100 text-sky-700' },
    UNASSESSED: { label: 'Chưa đánh giá', badge: 'bg-gray-200 text-gray-700' },
};

export const ROLES = {
    STUDENT: 'Học sinh',
    TEACHER: 'Giáo viên',
    COUNSELOR: 'Tư vấn viên',
    SCHOOL_ADMIN: 'Quản trị trường',
    SYSTEM_ADMIN: 'Quản trị hệ thống',
    ORGANIZATION: 'Tổ chức hỗ trợ',
};

export const ORG_TYPES = {
    HOTLINE: 'Đường dây nóng',
    NGO: 'Tổ chức xã hội',
    GOV: 'Cơ quan nhà nước',
    CHILD_PROTECTION: 'Bảo vệ trẻ em',
};

export const NEWS_CATEGORIES = {
    GENERAL: 'Chung',
    SAFETY: 'An toàn',
    BULLYING: 'Phòng chống bắt nạt',
    WELLBEING: 'Sức khỏe tinh thần',
    ONLINE_SAFETY: 'An toàn trên mạng',
    SCHOOL: 'Nhà trường',
};

const lookup = (table, code, fallback) => table[code] || { ...table[fallback], label: code || table[fallback].label };
export const statusInfo = code => lookup(STATUS, code, 'NEW');
export const severityInfo = code => lookup(SEVERITY, code, 'UNASSESSED');

function format(value, options) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('vi-VN', options) : '';
}
export const formatDate = value => format(value, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const formatDateTime = value => format(value, {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});

export const initial = name => (name || '').trim().split(/\s+/).pop()?.charAt(0).toUpperCase() || '?';
