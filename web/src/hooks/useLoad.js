import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Load data and keep loading/error state. A slow answer to an older request never
 * replaces a newer one. Returns { data, error, loading, reload, setData }.
 */
export function useLoad(load, deps) {
    const [state, setState] = useState({ data: null, error: '', loading: true });
    const run = useRef(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const reload = useCallback(async () => {
        const id = ++run.current;
        setState(prev => ({ ...prev, loading: true, error: '' }));
        try {
            const data = await load();
            if (id === run.current) setState({ data, error: '', loading: false });
        } catch (error) {
            if (id === run.current) setState(prev => ({ ...prev, error: error.message || 'Không tải được dữ liệu', loading: false }));
        }
    }, deps);
    useEffect(() => {
        reload();
        return () => { run.current += 1; };
    }, [reload]);
    const setData = useCallback(update => setState(prev => ({
        ...prev, data: typeof update === 'function' ? update(prev.data) : update,
    })), []);
    return { ...state, reload, setData };
}
