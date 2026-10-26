/**
 * Letter Service - Kết nối với Module 1 Reports API.
 * Gửi báo cáo ẩn danh về bắt nạt.
 */
import { reportsAPI } from '../api';

// Options for report form
export const letterOptions = {
    what: [
        { id: 'teased', label: 'Bị trêu chọc', icon: 'funny_4138870' },
        { id: 'hit', label: 'Bị đánh', icon: 'angry-customer_10618030' },
        { id: 'isolated', label: 'Bị cô lập', icon: 'prejudice_8730600' },
        { id: 'badwords', label: 'Nói xấu', icon: 'abuse_6305778' },
        { id: 'online', label: 'Trên mạng', icon: 'cyberbullying_9305661' },
        { id: 'other', label: 'Khác', icon: 'dislike_3387537' }
    ],
    where: [
        'Trong lớp học', 'Sân trường', 'Nhà vệ sinh',
        'Cổng trường', 'Trên mạng', 'Đường đi học'
    ],
    who: [
        'Bạn cùng lớp', 'Anh chị lớp trên',
        'Người lạ', 'Trên mạng xã hội'
    ]
};

/**
 * Get default destinations for report routing
 * @param {string} severity - Severity level from AI (optional)
 * @returns {Array} Array of destination objects
 */
export const getDefaultDestinations = (severity = 'MEDIUM') => {
    const destinations = [];

    // Always send email to admin for all reports
    destinations.push({
        destination_type: 'EMAIL',
        destination_email: 'vamcrizermcgaming@gmail.com',
    });

    // For HIGH/EMERGENCY severity, can add additional destinations
    if (severity === 'HIGH' || severity === 'EMERGENCY') {
        // Can add more destinations here if needed
    }

    return destinations;
};

/**
 * Gửi báo cáo ẩn danh
 * @param {object} letterData - { content, what, where, who, files, isAnonymous, destinations }
 */
export const submitLetter = async (letterData) => {
    try {
        const formData = new FormData();
        formData.append('content', letterData.content);
        formData.append('location_text', letterData.where || '');

        // Add is_anonymous parameter (default true)
        formData.append('is_anonymous', letterData.isAnonymous !== undefined ? letterData.isAnonymous : true);

        // Add title if provided
        if (letterData.title) {
            formData.append('title', letterData.title);
        }

        // Map 'what' to incident_type_id (sẽ cần mapping thực tế từ API)
        if (letterData.incidentTypeId) {
            formData.append('incident_type_id', letterData.incidentTypeId);
        }

        // Add destinations (email routing) if provided
        if (letterData.destinations && letterData.destinations.length > 0) {
            formData.append('destinations_json', JSON.stringify(letterData.destinations));
        }

        // Add files if any
        if (letterData.files && letterData.files.length > 0) {
            letterData.files.forEach((file, index) => {
                formData.append('files', file);
            });
        }

        const response = await reportsAPI.submitReport(formData);

        // Save to local history as well
        const letter = {
            id: response.data.id,  // Fixed: backend returns 'id', not 'report_id'
            ...letterData,
            timestamp: Date.now(),
            status: 'sent',
            severity: response.data.severity_level,
            guidance: response.data.ai_guidance,  // Fixed: backend returns 'ai_guidance'
        };
        saveLetter(letter);

        return {
            success: true,
            reportId: response.data.id,  // Fixed: backend returns 'id'
            severity: response.data.severity_level,
            guidance: response.data.ai_guidance,  // Fixed: backend returns 'ai_guidance'
        };
    } catch (error) {
        console.error('Submit letter error:', error);
        // Fallback: save locally
        const letter = {
            id: `local_${Date.now()}`,
            ...letterData,
            timestamp: Date.now(),
            status: 'pending',
            isOffline: true,
        };
        saveLetter(letter);

        return {
            success: false,
            error: error.message,
            isOffline: true,
        };
    }
};

/**
 * Lấy danh sách incident types
 */
export const getIncidentTypes = async () => {
    try {
        const response = await reportsAPI.getIncidentTypes();
        return response.data.incident_types || [];
    } catch (error) {
        console.error('Get incident types error:', error);
        // Fallback: use local options
        return letterOptions.what.map((opt, i) => ({
            id: i + 1,
            name: opt.label,
            code: opt.id.toUpperCase(),
        }));
    }
};

/**
 * Lấy báo cáo của học sinh
 */
export const getMyReports = async () => {
    try {
        const response = await reportsAPI.getMyReports();
        // Backend returns array directly in response.data, not response.data.reports
        return (response.data || []).map(report => ({
            id: report.id,
            incident_type_name: report.incident_type?.name || report.title || 'Báo cáo ẩn danh',
            title: report.title,
            content: report.content,
            location_text: report.location_text,
            status: report.status,
            severity_level: report.severity_level,
            ai_guidance: report.ai_guidance,
            createdAt: report.submitted_at,
            hasReply: report.status !== 'NEW' && report.status !== 'PENDING',
        }));
    } catch (error) {
        console.error('Get my reports error:', error);
        return getHistory();
    }
};

/**
 * Lấy chi tiết báo cáo
 */
export const getReportDetail = async (reportId) => {
    try {
        const response = await reportsAPI.getReportDetail(reportId);
        return response.data;
    } catch (error) {
        console.error('Get report detail error:', error);
        const history = getHistory();
        return history.find(l => l.id === reportId) || null;
    }
};

// Local storage helpers
export const getHistory = () => {
    const saved = localStorage.getItem('anonymous_letters');
    return saved ? JSON.parse(saved) : [];
};

export const saveLetter = (letter) => {
    const letters = getHistory();
    const updated = [letter, ...letters];
    localStorage.setItem('anonymous_letters', JSON.stringify(updated));
    return updated;
};

// Mock async check for replies (kept for offline mode)
export const checkForReplies = () => {
    const letters = getHistory();
    let hasChanges = false;

    const updated = letters.map(l => {
        if (l.status === 'sent' && (Date.now() - l.timestamp > 10000)) {
            hasChanges = true;
            return {
                ...l,
                status: 'responded',
                reply: 'Chào con, thầy cô đã nhận được tin nhắn của con. Thầy cô sẽ gặp con để giải quyết nhé.',
                replyer: 'Cô Lan (Tư vấn tâm lý)'
            };
        }
        return l;
    });

    if (hasChanges) {
        localStorage.setItem('anonymous_letters', JSON.stringify(updated));
        return updated;
    }
    return null;
};

export default {
    letterOptions,
    submitLetter,
    getIncidentTypes,
    getMyReports,
    getReportDetail,
    getHistory,
    saveLetter,
    checkForReplies,
    getDefaultDestinations,
};
