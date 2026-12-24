/** Staff, administration, account and news endpoints. */
import apiClient from './client.js';

const V1 = '/api/v1';
const clean = params => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v != null));

/** Organisations and school staff handle reports through different routes with the same data. */
export function reportsDesk(role) {
    const org = role === 'ORGANIZATION';
    const base = org ? `${V1}/organization/reports` : `${V1}/inbox/reports`;
    return {
        list: params => apiClient.get(org ? base : `${base}/`, {
            params: clean(org
                ? { status: params.status, severity: params.severity, limit: params.limit, offset: params.skip }
                : { status: params.status, q: params.q, severity_level: params.severity, limit: params.limit, skip: params.skip }),
        }),
        stats: () => apiClient.get(org ? `${V1}/organization/stats` : `${base}/stats`),
        detail: id => apiClient.get(`${base}/${id}`),
        updateStatus: (id, status, note, share) => (org
            ? apiClient.put(`${base}/${id}/status`, { status, note, share_note: share })
            : apiClient.patch(`${base}/${id}/status`, { to_status: status, note, share_note: share })),
        setSeverity: (id, severity_level, note) => apiClient.patch(`${base}/${id}/severity`, { severity_level, note }),
        assignees: () => apiClient.get(`${base}/assignees`),
        assign: (id, userId) => apiClient.post(`${base}/${id}/assign`, { user_id: userId }),
    };
}

export const manageAPI = {
    school: schoolId => apiClient.get(`${V1}/manage/school`, { params: clean({ school_id: schoolId }) }),
    updateSchool: (id, data) => apiClient.put(`${V1}/schools/${id}`, data),
    rotateCode: schoolId => apiClient.post(`${V1}/manage/school/rotate-code`, null, { params: clean({ school_id: schoolId }) }),
    schools: params => apiClient.get(`${V1}/manage/schools`, { params: clean(params) }),
    createSchool: data => apiClient.post(`${V1}/schools/`, data),
    members: params => apiClient.get(`${V1}/manage/members`, { params: clean(params) }),
    createMember: data => apiClient.post(`${V1}/manage/members`, clean(data)),
    updateMember: (id, data) => apiClient.patch(`${V1}/manage/members/${id}`, data),
    removeFromSchool: id => apiClient.delete(`${V1}/manage/members/${id}/school`),
    organizations: () => apiClient.get(`${V1}/manage/organizations`),
    saveOrganization: (id, data) => (id
        ? apiClient.put(`${V1}/manage/organizations/${id}`, data)
        : apiClient.post(`${V1}/manage/organizations`, data)),
    classes: schoolId => apiClient.get(`${V1}/classes/`, { params: { school_id: schoolId, limit: 100 } }),
    saveClass: (id, data) => (id ? apiClient.put(`${V1}/classes/${id}`, data) : apiClient.post(`${V1}/classes/`, data)),
    deleteClass: id => apiClient.delete(`${V1}/classes/${id}`),
};

export const newsAPI = {
    list: params => apiClient.get(`${V1}/news/`, { params: clean(params) }),
    managed: () => apiClient.get(`${V1}/news/manage`, { params: { limit: 100 } }),
    get: id => apiClient.get(`${V1}/news/${id}`),
    save: (id, data) => (id ? apiClient.put(`${V1}/news/${id}`, data) : apiClient.post(`${V1}/news/`, data)),
    remove: id => apiClient.delete(`${V1}/news/${id}`),
};

export const accountAPI = {
    profile: () => apiClient.get(`${V1}/me/profile`),
    updateProfile: data => apiClient.put(`${V1}/me/profile`, data),
    joinSchool: code => apiClient.post(`${V1}/me/school`, { invite_code: code }),
    leaveSchool: () => apiClient.delete(`${V1}/me/school`),
    dataSummary: () => apiClient.get(`${V1}/me/data-summary`),
    deleteChatHistory: () => apiClient.delete(`${V1}/me/chat-history`),
    deleteMoods: () => apiClient.delete(`${V1}/me/moods`),
    deleteAccount: password => apiClient.post(`${V1}/me/delete`, { password }),
};
