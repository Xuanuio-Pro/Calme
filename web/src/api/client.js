/**
 * API Client - Axios configuration với interceptors.
 * Base URL từ environment variable.
 * 
 * OPTIMIZED: Connection keepalive and reduced timeouts.
 */
import axios from 'axios';

// Auto-detect API URL based on current host
const getApiBaseUrl = () => {
    if (typeof window !== 'undefined') {
        const protocol = window.location.protocol;
        const hostname = window.location.hostname;

        // Domain thực (có dấu chấm và không phải IP) -> dùng cùng origin, nginx proxy
        const isRealDomain = hostname.includes('.') && !/^\d+\.\d+\.\d+\.\d+$/.test(hostname);

        if (isRealDomain) {
            // Production domain (vd: localhost) - nginx sẽ proxy /api
            console.log('[API] Using production domain:', `${protocol}//${hostname}`);
            return `${protocol}//${hostname}`;
        }

        // Development (localhost hoặc IP) - trực tiếp đến backend port 8000
        console.log('[API] Using dev URL:', `${protocol}//${hostname}:8000`);
        return `${protocol}//${hostname}:8000`;
    }

    return 'http://localhost:8000';
};

const API_BASE_URL = getApiBaseUrl();
console.log('[API] Base URL:', API_BASE_URL);

// OPTIMIZED: Axios instance with connection optimizations
export const apiClient = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
        'Connection': 'keep-alive',  // Enable HTTP keep-alive
    },
    timeout: 15000,  // Reduced to 15s for faster failure detection
    // Enable connection reuse
    httpAgent: typeof window === 'undefined' ? undefined : undefined,
});

// Request interceptor - Add auth token
apiClient.interceptors.request.use(
    (config) => {
        const token = localStorage.getItem('access_token');
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor - Handle errors & unwrap data
apiClient.interceptors.response.use(
    (response) => {
        // API returns { success: true, data: {...} }
        return response.data;
    },
    (error) => {
        if (error.response?.status === 401) {
            // Token expired -> redirect to login
            localStorage.removeItem('access_token');
            localStorage.removeItem('refresh_token');
            // Don't redirect if already on login page
            if (!window.location.pathname.includes('login')) {
                window.location.href = '/login';
            }
        }
        // Return error message from API if available
        const detail = error.response?.data?.detail;
        let message;
        if (typeof detail === 'string') {
            message = detail;
        } else if (typeof detail === 'object' && detail?.message) {
            message = detail.message;
        } else if (Array.isArray(detail)) {
            // Pydantic 422 validation errors: [{msg, loc, type}]
            message = detail.map(e => e.msg || e.message).join(', ');
        } else {
            message = error.message || 'Đã xảy ra lỗi';
        }
        return Promise.reject(new Error(message));
    }
);

export default apiClient;
