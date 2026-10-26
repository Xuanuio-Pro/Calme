import apiClient, { endSession, startSession } from './client';
export const authAPI = {
    login: (identifier, password) => apiClient.post('/api/v1/auth/login', { identifier, password }),
    getMe: () => apiClient.get('/api/v1/auth/me'),
    logout: endSession,
    forgotPassword: email => apiClient.post('/api/v1/auth/forgot-password', { email }),
    resendVerification: email => apiClient.post('/api/v1/auth/resend-verification', { email }),
    verifyEmail: token => apiClient.post('/api/v1/auth/verify-email', { token }),
    resetPassword: (token, new_password) => apiClient.post('/api/v1/auth/reset-password', { token, new_password }),
    changePassword: (current_password, new_password) => apiClient.post('/api/v1/auth/change-password', { current_password, new_password }),
};
export const isAuthenticated = () => !!localStorage.getItem('access_token');
export const getCurrentUser = () => {
    try { return JSON.parse(localStorage.getItem('user') || 'null'); }
    catch { return null; }
};
export const setAuthTokens = startSession;
export const setCurrentUser = user => localStorage.setItem('user', JSON.stringify(user));
export default authAPI;
