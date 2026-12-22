import type { PersonDetail, TownView } from '@inthistown/server/types';
import { useCallback, useEffect, useRef, useState } from 'react';

export type Town = TownView & { open: boolean };
const KEY = 'inthistown-ruler';
export const savedKey = (): string => { try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; } };
export const saveKey = (k: string): void => { try { sessionStorage.setItem(KEY, k); } catch { /* it will be asked for again */ } };

async function get<T>(path: string): Promise<T> { const r = await fetch(path); if (!r.ok) throw new Error(String(r.status)); return await r.json() as T; }
export async function send(path: string, body: unknown): Promise<string | null> {
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + savedKey() }, body: JSON.stringify(body) });
    if (r.ok) return null; return ((await r.json().catch(() => ({}))) as { error?: string }).error ?? 'The server couldn’t do that.';
  } catch { return 'The server can’t be reached. Check your connection and try again.'; }
}

/** The town as it is now. The server says when something changed, and we fetch it once. */
export function useTown(): { town: Town | null; lost: boolean } {
  const [town, setTown] = useState<Town | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let busy = false, again = false, gone = false;
    const load = async () => {
      if (busy) { again = true; return; } busy = true;
      try { const t = await get<Town>('api/town'); if (!gone) { setTown(t); setLost(false); } } catch { if (!gone) setLost(true); }
      busy = false; if (again && !gone) { again = false; void load(); }
    };
    const changes = new EventSource('api/changes'); changes.onmessage = () => void load(); changes.onerror = () => setLost(true);
    void load(); const progress = setInterval(() => void load(), 5000);
    return () => { gone = true; changes.close(); clearInterval(progress); };
  }, []);
  return { town, lost };
}

export function usePerson(id: number, version: number): PersonDetail | null {
  const [p, setP] = useState<PersonDetail | null>(null), want = useRef(id); want.current = id;
  const load = useCallback(async () => { if (id < 0) return; try { const x = await get<PersonDetail>('api/person/' + id); if (want.current === id) setP(x); } catch { /* the town view already says when the server is gone */ } }, [id]);
  useEffect(() => { void load(); }, [load, version]);
  return p?.id === id ? p : null;
}
