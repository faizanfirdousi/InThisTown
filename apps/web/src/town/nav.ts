import { useCallback, useEffect, useRef, useState } from 'react';

export const PLACES = [['town', 'Town'], ['people', 'People'], ['authority', 'Government'], ['decrees', 'Rules'], ['chronicle', 'News']] as const;
export type Place = typeof PLACES[number][0];
export type Sheet = { to: 'case' | 'event' | 'person'; id: number } | { to: 'spot' | 'group'; id: string } | { to: 'decree' } | { to: 'records' };
interface Nav { place: Place; part: number; stack: Sheet[]; town: string }
const START: Nav = { place: 'town', part: 0, stack: [], town: '' }, same = (a: Sheet | undefined, b: Sheet) => JSON.stringify(a) === JSON.stringify(b);
const read = (): Nav => { const s = history.state as Partial<Nav> | null; return s?.place ? { ...START, ...s } : START; };

/** Where the ruler is. Kept in the browser's history, so the phone's own back button does what Back does. */
export function useNav(town: string | undefined) {
  const [nav, setNav] = useState(read), from = useRef<Element | null>(null);
  useEffect(() => { const f = () => setNav(read()); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  const here: Nav = town && nav.town !== town ? { ...nav, stack: [], town } : nav, now = useRef(here); now.current = here; // people and events of another town mean nothing here
  const go = useCallback((n: Nav) => { history.pushState(n, ''); setNav(n); }, []);
  return { ...here,
    visit: useCallback((place: Place, part = 0) => { const n = now.current; if (n.place !== place || n.part !== part || n.stack.length) go({ ...n, place, part, stack: [] }); }, [go]),
    open: useCallback((s: Sheet) => { const n = now.current; if (same(n.stack.at(-1), s)) return; if (!n.stack.length) from.current = document.activeElement; go({ ...n, stack: [...n.stack, s].slice(-30) }); }, [go]),
    back: useCallback(() => history.back(), []),
    /** Leaves every panel at once, and puts the keyboard back where it was. */
    close: useCallback(() => { const n = now.current; go({ ...n, stack: [] }); setTimeout(() => (from.current as HTMLElement | null)?.focus?.({ preventScroll: true })); }, [go]) };
}
export type Moves = ReturnType<typeof useNav>;
