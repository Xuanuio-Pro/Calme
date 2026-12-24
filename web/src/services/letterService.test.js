import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { buildContent, checkFiles, MAX_FILES, toDestinations } = await import('./letterService.js');
const image = (name, size = 10, type = 'image/png') => ({ name, size, type });

test('content keeps only the filled parts', () => {
    assert.equal(buildContent({ type: { name: 'Bị đánh' }, where: '', who: 'Người lạ', note: '  Hôm qua ' }),
        'Vấn đề: Bị đánh\nLiên quan: Người lạ\nChi tiết: Hôm qua');
});

test('unusable images are left out with a reason', () => {
    const first = checkFiles([], [image('a.png'), image('b.pdf', 10, 'application/pdf')]);
    assert.equal(first.accepted.length, 1);
    assert.match(first.error, /JPEG/);
    assert.match(checkFiles([], [image('to.png', 6 * 1024 * 1024)]).error, /5 MB/);
    const many = checkFiles([], Array.from({ length: MAX_FILES + 1 }, (_, i) => image(`${i}.png`)));
    assert.equal(many.accepted.length, MAX_FILES);
    assert.ok(many.error);
    assert.equal(checkFiles([], [image('a.png')]).error, '');
});

test('chosen adults and organisations become destinations', () => {
    assert.deepEqual(toDestinations({ school: true, users: [3], organizations: [7] }), [
        { destination_type: 'INTERNAL_USER', destination_user_id: 3 },
        { destination_type: 'SUPPORT_ORG', destination_support_org_id: 7 },
    ]);
});
