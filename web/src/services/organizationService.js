/**
 * Organization Service - API client for organization dashboard.
 */
import apiClient from '../api/client';

/**
 * Get list of reports assigned to this organization
 */
export const getReports = async (filters = {}) => {
    try {
        const params = {};
        if (filters.status) params.status = filters.status;
        if (filters.severity) params.severity = filters.severity;
        if (filters.limit) params.limit = filters.limit;
        if (filters.offset) params.offset = filters.offset;

        const response = await apiClient.get('/api/v1/organization/reports', { params });
        // Axios interceptor unwraps, so response = { status_code, success, data: [...], total, message }
        return {
            reports: response.data || [],
            total: response.total || 0,
        };
    } catch (error) {
        console.error('Get reports error:', error);
        return { reports: [], total: 0 };
    }
};

/**
 * Get detailed information about a specific report
 */
export const getReportDetail = async (reportId) => {
    try {
        const response = await apiClient.get(`/api/v1/organization/reports/${reportId}`);
        return response.data;
    } catch (error) {
        console.error('Get report detail error:', error);
        return null;
    }
};

/**
 * Update the status of a report
 */
export const updateReportStatus = async (reportId, status, note = null) => {
    try {
        const response = await apiClient.put(`/api/v1/organization/reports/${reportId}/status`, {
            status,
            note,
        });
        return {
            success: true,
            ...response.data,
        };
    } catch (error) {
        console.error('Update report status error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Get dashboard statistics
 */
export const getStats = async () => {
    try {
        const response = await apiClient.get('/api/v1/organization/stats');
        return response.data;
    } catch (error) {
        console.error('Get stats error:', error);
        return {
            total_reports: 0,
            new_reports: 0,
            in_progress_reports: 0,
            resolved_reports: 0,
            by_severity: {},
            recent_activity: [],
        };
    }
};

export default {
    getReports,
    getReportDetail,
    updateReportStatus,
    getStats,
};
