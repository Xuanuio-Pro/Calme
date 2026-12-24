/**
 * Notifications API - in-app notifications of the signed-in user.
 * The backend only allows a user to read and mark their own notifications.
 */
import apiClient from './client.js';

export const notificationsAPI = {
    list: async (userId, params = { limit: 50 }) => {
        return apiClient.get(`/api/v1/notifications/user/${userId}`, { params });
    },

    unreadCount: async (userId) => apiClient.get(`/api/v1/notifications/user/${userId}/unread-count`),

    markAllRead: async (userId) => apiClient.post(`/api/v1/notifications/mark-all-read/${userId}`),

    markRead: async (userId, notificationIds) => {
        return apiClient.post('/api/v1/notifications/mark-read',
            { notification_ids: notificationIds },
            { params: { user_id: userId } });
    },
};

export default notificationsAPI;
