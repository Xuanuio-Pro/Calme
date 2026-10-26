import { getFromStorage, saveToStorage } from './storage.js';

// Contacts are personal phone numbers: keep them per account so another student on the same
// device never sees them. The unscoped key is what older builds wrote.
const LEGACY_KEY = 'emergency_contacts';

const storageKey = () => {
    try { return `${LEGACY_KEY}:${JSON.parse(localStorage.getItem('user') || 'null')?.id || 'guest'}`; }
    catch { return `${LEGACY_KEY}:guest`; }
};

const DEFAULT_CONTACTS = [
    { id: '1', name: 'Tổng đài Bảo vệ Trẻ em', phone: '111', type: 'hotline', avatar: '🛡️' },
];

// Older builds shipped placeholder family numbers as defaults; calling them would reach strangers.
const PLACEHOLDER_PHONES = new Set(['0901234567', '0909876543']);

export const getContacts = async () => {
    const key = storageKey();
    if (localStorage.getItem(key) === null && localStorage.getItem(LEGACY_KEY) !== null) {
        // One-time move of the device-wide list to the account that reads it first
        localStorage.setItem(key, localStorage.getItem(LEGACY_KEY));
        localStorage.removeItem(LEGACY_KEY);
    }
    const contacts = await getFromStorage(key, DEFAULT_CONTACTS);
    return contacts.filter(c => !(c.type === 'family' && PLACEHOLDER_PHONES.has(c.phone)));
};

export const addContact = async (contact) => {
    const contacts = await getContacts();
    const newContact = { ...contact, id: Date.now().toString() };
    contacts.push(newContact);
    await saveToStorage(storageKey(), contacts);
    return contacts;
};

export const deleteContact = async (id) => {
    const contacts = await getContacts();
    const filtered = contacts.filter(c => c.id !== id);
    await saveToStorage(storageKey(), filtered);
    return filtered;
};
