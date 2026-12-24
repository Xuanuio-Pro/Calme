import test from 'node:test';
import assert from 'node:assert/strict';
import apiClient from './client.js';
import { getFile, importStudents } from './dashboard.js';
import { reportsDesk } from './manage.js';

test('Nhập Excel giữ đúng trường, tệp và cờ kiểm tra thử', async (t) => {
    const file = new File(['test'], 'test.xlsx');
    const post = t.mock.method(apiClient, 'post', async () => ({}));
    for (const dry_run of [true, false]) {
        await importStudents(file, 12, dry_run);
        const [path, body, options] = post.mock.calls.at(-1).arguments;
        assert.equal(path, '/api/v1/manage/students/import');
        assert.equal(body.get('file').name, file.name);
        assert.deepEqual(options.params, { school_id: 12, dry_run });
    }
});

test('Lỗi tải báo cáo dạng blob vẫn hiện lý do từ API', async (t) => {
    t.mock.method(apiClient, 'get', async () => {
        const data = new Blob([JSON.stringify({ detail: { message: 'Sai khoảng ngày' } })]);
        throw Object.assign(new Error(), { response: { data } });
    });
    await assert.rejects(getFile('dashboard/export', {}, 'test.csv'), /Sai khoảng ngày/);
});

test('Tìm thư và đổi mức độ theo hợp đồng hòm thư', async (t) => {
    const get = t.mock.method(apiClient, 'get', async () => ({}));
    const patch = t.mock.method(apiClient, 'patch', async () => ({}));
    const desk = reportsDesk('SCHOOL_ADMIN');
    await desk.list({ q: '123', severity: 'HIGH', status: '' });
    assert.deepEqual(get.mock.calls[0].arguments, [
        '/api/v1/inbox/reports/', { params: { q: '123', severity_level: 'HIGH' } },
    ]);
    await desk.setSeverity(123, 'LOW', 'Đã kiểm tra');
    assert.deepEqual(patch.mock.calls[0].arguments, [
        '/api/v1/inbox/reports/123/severity', { severity_level: 'LOW', note: 'Đã kiểm tra' },
    ]);
});
