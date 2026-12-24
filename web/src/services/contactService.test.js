import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

const store = new Map();
globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
};
const signIn = id => store.set('user', JSON.stringify({ id }));
const { addContact, deleteContact, getContacts, isValidPhone, phoneLink, refreshContacts } = await import('./contactService.js');
const phones = () => getContacts().map(c => c.phone);
const NATIONAL = ['111', '113', '115'];

beforeEach(() => { store.clear(); signIn(1); });

test('national numbers are there without a connection', () => assert.deepEqual(phones(), NATIONAL));

test('placeholder family numbers saved by older builds are dropped, user contacts kept', () => {
    store.set('emergency_contacts', JSON.stringify([
        { id: '1', name: 'Tổng đài Bảo vệ Trẻ em', phone: '111', type: 'hotline' },
        { id: '2', name: 'Mẹ', phone: '0901234567', type: 'family' },
        { id: '3', name: 'Bố', phone: '0909876543', type: 'family' },
    ]));
    addContact({ name: 'Cô giáo', phone: '0912000111' });
    assert.deepEqual(phones(), [...NATIONAL, '0912000111']);
});

test('contacts are private to each account on a shared device', () => {
    store.set('emergency_contacts', JSON.stringify([{ id: '9', name: 'Thầy', phone: '0899000111' }]));
    assert.deepEqual(phones(), [...NATIONAL, '0899000111']); // legacy list moved to first reader
    assert.equal(store.get('emergency_contacts'), undefined);
    signIn(2);
    assert.deepEqual(phones(), NATIONAL);
    addContact({ name: 'Mẹ', phone: '0912000222' });
    signIn(1);
    assert.deepEqual(phones(), [...NATIONAL, '0899000111']);
});

test('school numbers are kept for offline use and national ones are not doubled', async () => {
    await refreshContacts(async () => ({ data: [
        { id: 1, name: 'Tổng đài 111', phone: '111', contact_type: 'NATIONAL_111' },
        { id: 2, name: 'Phòng tư vấn', phone: '024 3333 4444', contact_type: 'SCHOOL_HOTLINE' },
    ] }));
    assert.deepEqual(phones().sort(), ['024 3333 4444', ...NATIONAL]);
    await assert.rejects(refreshContacts(async () => { throw new Error('offline'); }));
    assert.equal(phones().length, 4);
});

test('only the chosen personal contact is deleted', () => {
    const added = addContact({ name: 'Mẹ', phone: '0912000222' }).at(-1);
    deleteContact('n111');
    assert.equal(phones().length, 4);
    deleteContact(added.id);
    assert.deepEqual(phones(), NATIONAL);
});

test('phone numbers are checked and turned into dialable links', () => {
    for (const ok of ['111', '0912 345 678', '+84 912-345-678']) assert.ok(isValidPhone(ok), ok);
    for (const bad of ['', '12', 'abc111', '0912;111', '1234567890123456']) assert.ok(!isValidPhone(bad), bad);
    assert.equal(phoneLink('+84 912-345-678'), 'tel:+84912345678');
});
