import apiClient, { endSession, startSession } from './client.js';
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
/** Merge changes into the signed-in user and tell the open screens. */
export function updateCurrentUser(changes) {
    setCurrentUser({ ...getCurrentUser(), ...changes });
    window.dispatchEvent(new Event('calmi:user-changed'));
}
export default authAPI;
