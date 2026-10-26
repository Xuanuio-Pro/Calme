import { getFromStorage, saveToStorage } from './storage';

const STORAGE_KEY = 'emergency_contacts';

const DEFAULT_CONTACTS = [
    { id: '1', name: 'Tổng đài Bảo vệ Trẻ em', phone: '111', type: 'hotline', avatar: '🛡️' },
    { id: '2', name: 'Mẹ', phone: '0901234567', type: 'family', avatar: '👩' },
    { id: '3', name: 'Bố', phone: '0909876543', type: 'family', avatar: '👨' },
];

export const getContacts = async () => {
    return await getFromStorage(STORAGE_KEY, DEFAULT_CONTACTS);
};

export const addContact = async (contact) => {
    const contacts = await getContacts();
    const newContact = { ...contact, id: Date.now().toString() };
    contacts.push(newContact);
    await saveToStorage(STORAGE_KEY, contacts);
    return contacts;
};

export const deleteContact = async (id) => {
    const contacts = await getContacts();
    const filtered = contacts.filter(c => c.id !== id);
    await saveToStorage(STORAGE_KEY, filtered);
    return filtered;
};
