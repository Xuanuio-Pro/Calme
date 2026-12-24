/**
 * Chat API - Module 3: AI Psychological Chatbot.
 */
import apiClient from './client.js';

export const chatAPI = {
    /**
     * Create a new chat session
     */
    createSession: async () => {
        return apiClient.post('/api/v1/chat/sessions');
    },

    /**
     * List user's chat sessions
     * @param {object} params - { limit, offset }
     */
    getSessions: async (params = {}) => {
        return apiClient.get('/api/v1/chat/sessions', { params });
    },

    /**
     * Send message to chatbot
     * @param {number} sessionId 
     * @param {string} content 
     */
    sendMessage: async (sessionId, content) => {
        return apiClient.post(`/api/v1/chat/sessions/${sessionId}/messages`, { content });
    },

    /**
     * Get messages in a session
     * @param {number} sessionId 
     * @param {object} params - { limit, offset }
     */
    getMessages: async (sessionId, params = {}) => {
        return apiClient.get(`/api/v1/chat/sessions/${sessionId}/messages`, { params });
    },

    /**
     * End a chat session
     * @param {number} sessionId 
     */
    endSession: async (sessionId) => {
        return apiClient.post(`/api/v1/chat/sessions/${sessionId}/end`);
    }
};

export default chatAPI;
