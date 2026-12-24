/**
 * Emergency contacts: national and school numbers come from the server; the student's own
 * numbers stay on this device, per account, so another student here never sees them.
 */
import { getFromStorage, saveToStorage } from './storage.js';

const LEGACY_KEY = 'emergency_contacts';
const userId = () => {
    try { return JSON.parse(localStorage.getItem('user') || 'null')?.id || 'guest'; }
    catch { return 'guest'; }
};
const personalKey = () => `${LEGACY_KEY}:${userId()}`;
const sharedKey = () => `shared_contacts:${userId()}`;

// Shown before the first answer from the server, so the numbers work without a connection.
export const NATIONAL_CONTACTS = [
    { id: 'n111', name: 'Tổng đài Quốc gia Bảo vệ Trẻ em', phone: '111', type: 'hotline', avatar: '🛡️' },
    { id: 'n113', name: 'Công an', phone: '113', type: 'hotline', avatar: '👮' },
    { id: 'n115', name: 'Cấp cứu y tế', phone: '115', type: 'hotline', avatar: '🚑' },
];
const AVATARS = { NATIONAL_111: '🛡️', POLICE: '👮', AMBULANCE: '🚑', SCHOOL_HOTLINE: '🏫' };

// Older builds shipped placeholder family numbers as defaults; calling them would reach strangers.
const PLACEHOLDER_PHONES = new Set(['0901234567', '0909876543']);
const digits = phone => String(phone || '').replace(/[^\d+]/g, '');

export function getPersonalContacts() {
    const key = personalKey();
    if (localStorage.getItem(key) === null && localStorage.getItem(LEGACY_KEY) !== null) {
        // One-time move of the device-wide list to the account that reads it first
        localStorage.setItem(key, localStorage.getItem(LEGACY_KEY));
        localStorage.removeItem(LEGACY_KEY);
    }
    // Hotlines were stored in this list too; they now come from the shared one.
    return getFromStorage(key, []).filter(c => c.type !== 'hotline' && !(c.type === 'family' && PLACEHOLDER_PHONES.has(c.phone)));
}

export const mergeContacts = (shared, personal) => {
    const known = new Set(shared.map(c => digits(c.phone)));
    const national = NATIONAL_CONTACTS.filter(c => !known.has(c.phone));
    return [...national, ...shared, ...personal];
};

const cachedShared = () => getFromStorage(sharedKey(), []);
export const getContacts = () => mergeContacts(cachedShared(), getPersonalContacts());

/** Refresh national and school numbers with `fetchShared` (GET /emergency-contacts/for-location). */
export async function refreshContacts(fetchShared) {
    const response = await fetchShared();
    saveToStorage(sharedKey(), (response.data || []).map(c => ({
        id: `s${c.id}`, name: c.name, phone: c.phone, type: 'hotline', avatar: AVATARS[c.contact_type] || '📞',
    })));
    return getContacts();
}

export function addContact(contact) {
    saveToStorage(personalKey(), [...getPersonalContacts(), { ...contact, id: String(Date.now()), type: 'personal' }]);
    return getContacts();
}

export function deleteContact(id) {
    saveToStorage(personalKey(), getPersonalContacts().filter(c => c.id !== id));
    return getContacts();
}

export const phoneLink = phone => `tel:${digits(phone)}`;
export const isValidPhone = phone => /^\+?\d{3,15}$/.test(digits(phone)) && /^[\d\s+().-]+$/.test(phone.trim());
