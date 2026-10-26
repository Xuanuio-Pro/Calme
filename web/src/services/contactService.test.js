import assert from 'node:assert/strict';
import test from 'node:test';

const store = new Map();
globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
};
const signIn = id => store.set('user', JSON.stringify({ id }));

const { getContacts, addContact } = await import('./contactService.js');

test('defaults only contain the real hotline', async () => {
    store.clear();
    signIn(1);
    assert.deepEqual((await getContacts()).map(c => c.phone), ['111']);
});

test('placeholder family numbers saved by older builds are dropped, user contacts kept', async () => {
    store.clear();
    signIn(1);
    store.set('emergency_contacts', JSON.stringify([
        { id: '1', name: 'Tổng đài Bảo vệ Trẻ em', phone: '111', type: 'hotline' },
        { id: '2', name: 'Mẹ', phone: '0901234567', type: 'family' },
        { id: '3', name: 'Bố', phone: '0909876543', type: 'family' },
    ]));
    await addContact({ name: 'Cô giáo', phone: '0912000111' });
    assert.deepEqual((await getContacts()).map(c => c.phone), ['111', '0912000111']);
});

test('contacts are private to each account on a shared device', async () => {
    store.clear();
    signIn(1);
    store.set('emergency_contacts', JSON.stringify([{ id: '9', name: 'Thầy', phone: '0899000111' }]));
    assert.deepEqual((await getContacts()).map(c => c.phone), ['0899000111']); // legacy list moved to first reader
    assert.equal(store.get('emergency_contacts'), undefined);
    signIn(2);
    assert.deepEqual((await getContacts()).map(c => c.phone), ['111']);
    await addContact({ name: 'Mẹ', phone: '0912000222' });
    signIn(1);
    assert.deepEqual((await getContacts()).map(c => c.phone), ['0899000111']);
});
