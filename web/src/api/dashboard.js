import apiClient from './client.js';

const base = '/api/v1/';
export const query = (path, params) => apiClient.get(base + path, { params });
export const getData = (path, params) => query(path, params).then((r) => r.data);
export const adminSave = (resource, id, data) =>
    id == null
        ? apiClient.post(base + 'admin/' + resource, data)
        : apiClient.put(base + 'admin/' + resource + '/' + id, data);
export const saveSettings = (values) => apiClient.put(base + 'admin/settings', { values });
export const deleteYear = (id) => apiClient.delete(base + 'admin/academic-years/' + id);
export function importStudents(file, school_id, dry_run) {
    const body = new FormData();
    body.append('file', file);
    return apiClient.post(base + 'manage/students/import', body, { params: { school_id, dry_run }, timeout: 120000 });
}

export function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function getFile(path, params, name) {
    try {
        const file = await apiClient.get(base + path, { params, responseType: 'blob', timeout: 60000 });
        download(file, name);
    } catch (error) {
        // Axios also returns JSON errors as blobs for these requests.
        const body = error.response?.data;
        if (!(body instanceof Blob)) throw error;
        const detail = await body.text().then(JSON.parse).then(r => r.detail).catch(() => null);
        throw new Error((typeof detail === 'string' ? detail : detail?.message) || 'Không tải được tệp. Hãy thử lại.');
    }
}
