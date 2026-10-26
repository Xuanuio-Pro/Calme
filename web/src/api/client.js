/** Session transport with rotating refresh tokens and one refresh per browser tab. */
import axios from 'axios';
import { API_BASE_URL } from './baseUrl.js';

export const apiClient = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });
const authTransport = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });
let refreshPromise = null;
let generation = 0;
let signingOut = false;
const publicAuth = /\/auth\/(login|register|refresh|logout|forgot-password|reset-password|verify-email|resend-verification)\/?$/;

export function clearSession() {
    generation += 1;
    const privateKeys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key?.startsWith('anonymous_letters:')) privateKeys.push(key);
    }
    privateKeys.forEach(key => localStorage.removeItem(key));
    for (const key of ['access_token', 'refresh_token', 'user', 'calmi_session_id', 'calmi_chat_history', 'calmi_letters', 'anonymous_letters', 'user_moods']) {
        localStorage.removeItem(key);
    }
    window.dispatchEvent(new Event('calmi:session-ended'));
}

export function startSession(accessToken, refreshToken) {
    generation += 1;
    signingOut = false;
    localStorage.setItem('access_token', accessToken);
    localStorage.setItem('refresh_token', refreshToken);
}

export async function refreshSession() {
    if (signingOut) throw new Error('Đang đăng xuất');
    if (refreshPromise) return refreshPromise;
    const currentGeneration = generation;
    const initialRefresh = localStorage.getItem('refresh_token');
    if (!initialRefresh) throw new Error('Vui lòng đăng nhập lại');
    const rotate = async () => {
        if (currentGeneration !== generation || signingOut) throw new Error('Phiên đã thay đổi');
        // Another tab may have rotated while we waited for the cross-tab lock.
        if (localStorage.getItem('refresh_token') !== initialRefresh) {
            const access = localStorage.getItem('access_token');
            if (!access) throw new Error('Phiên đã kết thúc');
            return access;
        }
        const response = await authTransport.post('/api/v1/auth/refresh', { refresh_token: initialRefresh });
        if (generation !== currentGeneration || localStorage.getItem('refresh_token') !== initialRefresh || signingOut) {
            // Do not restore a session after logout or account switching.
            throw new Error('Phiên đã thay đổi');
        }
        const data = response.data.data;
        localStorage.setItem('access_token', data.access_token);
        localStorage.setItem('refresh_token', data.refresh_token);
        localStorage.setItem('user', JSON.stringify(data.user));
        return data.access_token;
    };
    const work = globalThis.navigator?.locks
        ? navigator.locks.request('calmi-refresh', rotate)
        : rotate();
    refreshPromise = work.finally(() => { refreshPromise = null; });
    return refreshPromise;
}

export async function endSession() {
    // Finish any rotation before selecting the token to revoke.
    if (refreshPromise) await refreshPromise.catch(() => {});
    signingOut = true;
    const token = localStorage.getItem('refresh_token');
    try {
        if (token) await authTransport.post('/api/v1/auth/logout', { refresh_token: token });
    } finally {
        clearSession();
        signingOut = false;
    }
}

apiClient.interceptors.request.use(config => {
    if (!publicAuth.test(config.url || '')) {
        const token = localStorage.getItem('access_token');
        if (token) config.headers.Authorization = `Bearer ${token}`;
        config._accessToken = token;
        config._generation ??= generation;
    }
    return config;
});

apiClient.interceptors.response.use(response => response.data, async error => {
    const config = error.config;
    if (error.response?.status === 401 && config && !publicAuth.test(config.url || '') && !config._retried) {
        config._retried = true;
        if (config._generation !== generation || signingOut) throw new Error('Phiên đã thay đổi');
        try {
            const now = localStorage.getItem('access_token');
            const token = now && now !== config._accessToken ? now : await refreshSession();
            if (config._generation !== generation) throw new Error('Phiên đã thay đổi');
            config.headers.Authorization = `Bearer ${token}`;
            return await apiClient(config);
        } catch (refreshError) {
            // Keep credentials on transient network/server failures so the user can retry.
            if ([400, 401, 403].includes(refreshError.response?.status) && config._generation === generation) clearSession();
            throw new Error('Không thể làm mới phiên. Vui lòng thử lại hoặc đăng nhập lại.');
        }
    }
    const detail = error.response?.data?.detail;
    const message = typeof detail === 'string' ? detail
        : Array.isArray(detail) ? detail.map(item => item.msg).join(', ')
        : detail?.message || error.message || 'Đã xảy ra lỗi';
    const result = new Error(message);
    result.response = error.response;
    throw result;
});

export default apiClient;

/** Authenticated fetch for SSE and voice bootstrap; never sends app tokens to another origin. */
export async function authenticatedFetch(url, options = {}) {
    const target = new URL(url, API_BASE_URL);
    if (target.origin !== new URL(API_BASE_URL).origin) throw new Error('API origin không hợp lệ');
    const currentGeneration = generation;
    const send = token => {
        const headers = new Headers(options.headers);
        if (token) headers.set('Authorization', `Bearer ${token}`);
        return fetch(target, { ...options, headers });
    };
    const original = localStorage.getItem('access_token');
    const response = await send(original);
    if (response.status !== 401 || signingOut || currentGeneration !== generation) return response;
    await response.body?.cancel();
    try {
        const now = localStorage.getItem('access_token');
        const token = now && now !== original ? now : await refreshSession();
        if (currentGeneration !== generation) throw new Error('Phiên đã thay đổi');
        return send(token);
    } catch (error) {
        if ([400, 401, 403].includes(error.response?.status) && currentGeneration === generation) clearSession();
        throw error;
    }
}
