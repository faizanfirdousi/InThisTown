import type { PersonDetail, Preview, TownView } from '@inthistown/server/types';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

export type Town = TownView & { open: boolean };
const KEY = 'inthistown-ruler';
export const savedKey = (): string => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const saveKey = (k: string): void => { try { sessionStorage.setItem(KEY, k); } catch { /* it will be asked for again */ } };

/* The ruler normally knows only what reaches them. "See everything" also asks the server for thoughts and secrets. */
const SIGHT = 'inthistown-see-everything', watching = new Set<() => void>(); let all = (() => { try { return localStorage.getItem(SIGHT) === '1'; } catch { return false; } })();
export const seesAll = (): boolean => all;
export const setSight = (on: boolean): void => { all = on; try { localStorage.setItem(SIGHT, on ? '1' : '0'); } catch { /* it lasts while the page is open */ } for (const f of watching) f(); };
export const useSight = (): boolean => useSyncExternalStore(f => { watching.add(f); return () => { watching.delete(f); }; }, () => all);
export const seen = (path: string): string => path + (all ? '?all=1' : '');

async function get<T>(path: string): Promise<T> { const r = await fetch(path); if (!r.ok) throw new Error(String(r.status)); return await r.json() as T; }
export async function preview(text: string): Promise<Preview | string> {
  try { const r = await fetch('api/preview', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + savedKey() }, body: JSON.stringify({ text }) }), j = await r.json() as Preview & { error?: string }; return r.ok ? j : j.error ?? 'The clerk couldn’t work it out.'; } catch { return 'The server can’t be reached. Check your connection and try again.'; }
}
export async function send(path: string, body: unknown): Promise<string | null> {
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + savedKey() }, body: JSON.stringify(body) });
    if (r.ok) return null; return ((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'The server couldn’t do that.';
  } catch { return 'The server can’t be reached. Check your connection and try again.'; }
}

/** The town as it is now. The server says when something changed, and we fetch it once. */
export function useTown(): { town: Town | null; lost: boolean } {
  const sight = useSight(), [town, setTown] = useState<Town | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let busy = false, again = false, gone = false;
    const load = async () => {
      if (busy) { again = true; return; } busy = true;
      try { const t = await get<Town>(seen('api/town')); if (!gone) { setTown(t); setLost(false); } } catch { if (!gone) setLost(true); }
      busy = false; if (again && !gone) { again = false; void load(); }
    };
    const changes = new EventSource('api/changes'); changes.onmessage = () => void load(); changes.onerror = () => setLost(true);
    void load(); const progress = setInterval(() => void load(), 5000);
    return () => { gone = true; changes.close(); clearInterval(progress); };
  }, [sight]);
  return { town, lost };
}

export function usePerson(id: number, version: number): PersonDetail | null {
  const [p, setP] = useState<PersonDetail | null>(null), sight = useSight(), want = useRef(id); want.current = id;
  const load = useCallback(async () => { if (id < 0) return; try { const x = await get<PersonDetail>(seen('api/person/' + id)); if (want.current === id) setP(x); } catch { /* the town view already says when the server is gone */ } }, [id]);
  useEffect(() => { void load(); }, [load, version, sight]);
  return p?.id === id ? p : null;
}
