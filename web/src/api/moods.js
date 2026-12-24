/**
 * Moods API - Emotion Diary tracking.
 */
import apiClient from './client.js';

export const moodsAPI = {
    /**
     * Create or update mood entry for today
     * @param {object} data - { mood_value: number, note?: string, mood_date?: string }
     */
    saveMood: async (data) => {
        return apiClient.post('/api/v1/moods/', data);
    },

    /**
     * Get mood history
     * @param {object} params - { from_date?, to_date?, limit? }
     */
    getMyMoods: async (params = {}) => {
        return apiClient.get('/api/v1/moods/my', { params });
    },

    /**
     * Get mood statistics for last N days
     * @param {number} days - Number of days (default 7)
     */
    getStats: async (days = 7) => {
        return apiClient.get('/api/v1/moods/stats', { params: { days } });
    },

    /**
     * Get consecutive days streak
     */
    getStreak: async () => {
        return apiClient.get('/api/v1/moods/streak');
    },

    /**
     * Get AI-generated weekly mood summary
     */
    getAISummary: async () => {
        return apiClient.get('/api/v1/moods/ai-summary');
    }
};

export default moodsAPI;
