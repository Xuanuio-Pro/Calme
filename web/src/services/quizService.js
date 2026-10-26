/**
 * Quiz Service - Candy Crush quiz logic.
 * Kết nối api/quiz.js + xử lý UI state cho QuizMap page.
 */
import { quizAPI } from '../api/quiz';

/**
 * Lấy bản đồ levels + tiến độ user
 * @returns {{ levels: Array, totalLevels: number }}
 */
export const getLevelMap = async () => {
    try {
        const response = await quizAPI.getLevelMap();
        const levels = response.data?.levels || [];
        return {
            levels,
            totalLevels: levels.length,
        };
    } catch (error) {
        console.error('Quiz getLevelMap error:', error);
        return { levels: [], totalLevels: 0 };
    }
};

/**
 * Lấy chi tiết level + câu hỏi (đã loại bỏ đáp án)
 * @param {number} levelId
 */
export const getLevelDetail = async (levelId) => {
    try {
        const response = await quizAPI.getLevelDetail(levelId);
        return response.data;
    } catch (error) {
        console.error('Quiz getLevelDetail error:', error);
        throw error;
    }
};

/**
 * Nộp bài quiz
 * @param {number} levelId
 * @param {Array} answers - [{question_id, answer}]
 * @param {number} durationSeconds
 * @returns {{ success, score, stars, ... }}
 */
export const submitQuiz = async (levelId, answers, durationSeconds) => {
    try {
        const response = await quizAPI.submitQuiz(levelId, {
            answers,
            duration_seconds: durationSeconds,
        });
        return {
            success: true,
            ...response.data,
            message: response.message || '',
        };
    } catch (error) {
        console.error('Quiz submitQuiz error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Lấy tổng quan tiến độ
 */
export const getProgress = async () => {
    try {
        const response = await quizAPI.getProgress();
        return response.data;
    } catch (error) {
        console.error('Quiz getProgress error:', error);
        return {
            total_levels: 0,
            completed_levels: 0,
            total_stars: 0,
            max_possible_stars: 0,
            completion_percent: 0,
        };
    }
};

export default {
    getLevelMap,
    getLevelDetail,
    submitQuiz,
    getProgress,
};
