/**
 * The Android back button closes the top-most sheet before leaving a page.
 * Sheets register themselves here; App asks this stack first.
 */
const handlers = [];

export function pushBackHandler(handler) {
    const entry = { handler };
    handlers.push(entry);
    return () => {
        const index = handlers.indexOf(entry);
        if (index >= 0) handlers.splice(index, 1);
    };
}

/** Returns true when an open sheet handled the back button. */
export function runBackHandler() {
    const top = handlers[handlers.length - 1];
    if (!top) return false;
    top.handler();
    return true;
}
