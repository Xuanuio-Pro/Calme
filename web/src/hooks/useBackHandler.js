import { useEffect, useRef } from 'react';
import { pushBackHandler } from '../utils/backStack';

/** Run `handler` instead of leaving the page when Android back is pressed while `active`. */
export function useBackHandler(active, handler) {
    const latest = useRef(handler);
    useEffect(() => { latest.current = handler; });
    useEffect(() => (active ? pushBackHandler(() => latest.current?.()) : undefined), [active]);
}
