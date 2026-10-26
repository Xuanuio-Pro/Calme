/**
 * Simulates an async API call to get data
 */
export const getFromStorage = (key, defaultValue = null) => {
    // return new Promise((resolve) => {
    //     setTimeout(() => {
    //         const data = localStorage.getItem(key);
    //         resolve(data ? JSON.parse(data) : defaultValue);
    //     }, 300); // Simulate network delay
    // });
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
};

/**
 * Simulates an async API call to save data
 */
export const saveToStorage = (key, data) => {
    // return new Promise((resolve) => {
    //     setTimeout(() => {
    //         localStorage.setItem(key, JSON.stringify(data));
    //         resolve(true);
    //     }, 300);
    // });
    localStorage.setItem(key, JSON.stringify(data));
    return true;
};
