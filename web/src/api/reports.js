/**
 * Reports API - Module 1: Anonymous Bullying Reports.
 */
import apiClient from './client';

export const reportsAPI = {
    /**
     * Submit a new anonymous report
     * @param {FormData} formData - Form data with content and files
     */
    submitReport: async (formData) => {
        return apiClient.post('/api/v1/reports/', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
    },

    /**
     * Get student's own reports
     * @param {object} params - { limit, offset }
     */
    getMyReports: async ({ limit = 20, offset = 0 } = {}) => {
        return apiClient.get('/api/v1/reports/my', { params: { limit, skip: offset } });
    },

    /**
     * Get report detail
     * @param {number} reportId 
     */
    getReportDetail: async (reportId) => {
        return apiClient.get(`/api/v1/reports/${reportId}`);
    },

    /**
     * Get incident types for dropdown
     */
    getIncidentTypes: async () => {
        return apiClient.get('/api/v1/reports/incident-types');
    }
};

export default reportsAPI;
