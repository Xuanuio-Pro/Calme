import test from 'node:test';
import assert from 'node:assert/strict';
import { period, percent, metric, scope } from './dashboard.js';

test('Khoảng ngày tính cả hôm nay theo giờ địa phương', () => {
    const now = new Date(2024, 2, 1, 0, 5);
    for (const [range, from] of [
        ['1', '2024-03-01'],
        ['7', '2024-02-24'],
        ['30', '2024-02-01'],
    ])
        assert.deepEqual(period({ range }, [], now), { from, to: '2024-03-01' });
});
test('Học kỳ, ngày đảo và giới hạn 370 ngày', () => {
    const dates = { from: '2025-01-01', to: '2026-01-05' };
    assert.deepEqual(
        period({ range: 'semester', semester: '2' }, [{ id: 2, starts_on: dates.from, ends_on: dates.to }]),
        dates,
    );
    assert.equal(period({ range: 'semester' }), null);
    assert.equal(period({ range: 'custom', ...dates, to: '2026-01-06' }), null);
    assert.equal(period({ range: 'custom', ...dates, to: '2024-12-31' }), null);
});
test('Không suy ra số liệu nhóm bị ẩn hoặc thiếu', () => {
    const row = { average: 60, entries: 3, counts: { 20: 1, 40: 0, 60: null } };
    assert.equal(metric(row, '20'), 33.3);
    assert.equal(metric(row, '40'), 0);
    for (const key of ['60', '80']) assert.equal(metric(row, key), null);
    for (const key of ['', '20']) assert.equal(metric({ ...row, hidden: true }, key), null);
    assert.equal(percent(0, 0), null);
    assert.equal(percent(null, 5), null);
});
test('Thư chỉ lọc theo trường và thời gian', () => {
    const f = { school_id: '4', grade: '7', class_id: '0' };
    assert.deepEqual(scope(f, {}, true), { school_id: '4' });
    assert.deepEqual(scope(f, {}), f);
});
