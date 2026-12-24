// Shared by Axios, streamed chat and voice chat. Vite embeds this at build time.
export const resolveApiBaseUrl = (configuredUrl, location) => {
    if (configuredUrl?.trim() === 'same-origin' && location) return location.origin;
    if (configuredUrl?.trim()) return configuredUrl.trim().replace(/\/+$/, '');
    if (!location) return 'http://localhost:8000';

    const { protocol, hostname, origin } = location;
    const isLocalHost = hostname === 'localhost' || hostname === '[::1]' ||
        /^\d+\.\d+\.\d+\.\d+$/.test(hostname);
    return isLocalHost ? `${protocol}//${hostname}:8000` : origin;
};

export const API_BASE_URL = resolveApiBaseUrl(
    import.meta.env?.VITE_API_BASE_URL,
    typeof window !== 'undefined' ? window.location : undefined,
);
