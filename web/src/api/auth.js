/**
 * Auth API - Login, Register, Refresh token.
 */
import apiClient from './client';

export const authAPI = {
    /**
     * Login with username/password
     * Backend expects: { identifier: string, password: string }
     * @returns {Promise<{access_token, refresh_token, token_type, user}>}
     */
    login: async (username, password) => {
        return apiClient.post('/api/v1/auth/login', {
            identifier: username,  // Backend uses 'identifier', not 'username'
            password: password,
        });
    },

    /**
     * Refresh access token
     * @param {string} refreshToken 
     */
    refreshToken: async (refreshToken) => {
        return apiClient.post('/api/v1/auth/refresh', { refresh_token: refreshToken });
    },

    /**
     * Get current user profile
     */
    getMe: async () => {
        return apiClient.get('/api/v1/auth/me');
    },

    /**
     * Logout - revoke refresh token
     */
    logout: async () => {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
            try {
                await apiClient.post('/api/v1/auth/logout', { refresh_token: refreshToken });
            } catch (e) {
                // Ignore errors on logout
            }
        }
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
    }
};

// Helper functions
export const isAuthenticated = () => {
    return !!localStorage.getItem('access_token');
};

export const getCurrentUser = () => {
    const user = localStorage.getItem('user');
    return user ? JSON.parse(user) : null;
};

export const setAuthTokens = (accessToken, refreshToken) => {
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('refresh_token', refreshToken);
};

export const setCurrentUser = (user) => {
    localStorage.setItem('user', JSON.stringify(user));
};

export default authAPI;
