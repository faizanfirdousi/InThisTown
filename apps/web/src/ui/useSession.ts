import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Session } from '../sim/session.ts';

export const SessionContext = createContext<Session | null>(null);
/** The session, re-rendering the caller whenever the town has moved on. */
export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('No session');
  useSyncExternalStore(s.subscribe, s.snapshot);
  return s;
}
