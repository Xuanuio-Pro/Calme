/**
 * Quiz API - Candy Crush style quiz endpoints.
 */
import apiClient from './client.js';

export const quizAPI = {
    /**
     * Lấy bản đồ levels (Candy Crush map)
     */
    getLevelMap: async () => {
        return apiClient.get('/api/v1/quiz/levels');
    },

    /**
     * Lấy chi tiết level + câu hỏi
     * @param {number} levelId
     */
    getLevelDetail: async (levelId) => {
        return apiClient.get(`/api/v1/quiz/levels/${levelId}`);
    },

    /**
     * Nộp bài quiz
     * @param {number} levelId
     * @param {object} data - { answers: [{question_id, answer}], duration_seconds }
     */
    submitQuiz: async (levelId, data) => {
        return apiClient.post(`/api/v1/quiz/levels/${levelId}/submit`, data);
    },

    /**
     * Lấy tổng quan tiến độ
     */
    getProgress: async () => {
        return apiClient.get('/api/v1/quiz/progress');
    },
};

export default quizAPI;
