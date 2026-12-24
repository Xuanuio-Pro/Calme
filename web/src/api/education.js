/**
 * Education API - Module 4: Preventive Education.
 */
import apiClient from './client.js';

export const educationAPI = {
    /**
     * List educational contents
     * @param {object} params - { content_type, topic, limit, offset }
     */
    getContents: async (params = {}) => {
        return apiClient.get('/api/v1/education/contents', { params });
    },

    /**
     * Get content detail with questions
     * @param {number} contentId 
     */
    getContentDetail: async (contentId) => {
        return apiClient.get(`/api/v1/education/contents/${contentId}`);
    },

    /** Mark one answer without storing a score */
    checkAnswer: async (contentId, questionId, answer) => {
        return apiClient.post(`/api/v1/education/exercises/${contentId}/check`, { question_id: questionId, answer });
    },

    /**
     * Submit exercise result
     * @param {number} contentId 
     * @param {object} data - { answers, duration_seconds }
     */
    submitExercise: async (contentId, data) => {
        return apiClient.post(`/api/v1/education/exercises/${contentId}/submit`, data);
    },

    /**
     * Update booklet reading progress
     * @param {number} contentId 
     * @param {number} progressPercent 
     */
    updateBookletProgress: async (contentId, progressPercent) => {
        return apiClient.post(`/api/v1/education/booklets/${contentId}/progress`, {
            progress_percent: progressPercent
        });
    },

    /**
     * Submit minigame result
     * @param {number} contentId 
     * @param {number} score 
     */
    submitMinigameResult: async (contentId, score) => {
        return apiClient.post(`/api/v1/education/minigames/${contentId}/result`, { score });
    },

    /**
     * Get today's daily kind message
     */
    getDailyMessage: async () => {
        return apiClient.get('/api/v1/education/daily-kind-message');
    },

    /**
     * Respond to daily kind message
     * @param {string} responseText 
     */
    respondToDailyMessage: async (responseText) => {
        return apiClient.post('/api/v1/education/daily-kind-message/respond', {
            response_text: responseText
        });
    },

    /**
     * Get learning history
     */
    getHistory: async () => {
        return apiClient.get('/api/v1/education/my/history');
    }
};

export default educationAPI;
