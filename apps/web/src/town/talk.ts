import { useSyncExternalStore } from 'react';
import { savedKey, seesAll } from './api.ts';

export interface Turn { question: string; answer: string; unsaid: string }
export interface Talk { draft: string; asking: string; error: string; turns: Turn[] }
/** Conversations live outside the screen, so changing tabs while someone answers loses nothing. `null` is the town's records. */
const EMPTY: Talk = { draft: '', asking: '', error: '', turns: [] }, talks = new Map<number | null, Talk>(), watchers = new Set<() => void>();
export function change(who: number | null, more: Partial<Talk>): void { talks.set(who, { ...(talks.get(who) ?? EMPTY), ...more }); for (const f of watchers) f(); }
export const useTalk = (who: number | null): Talk => useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => talks.get(who) ?? EMPTY);

export async function ask(who: number | null, question: string): Promise<boolean> {
  const now = talks.get(who) ?? EMPTY; if (now.asking || question.trim().length < 2) return false; change(who, { asking: question.trim(), error: '' });
  try {
    const r = await fetch('api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + savedKey() }, body: JSON.stringify({ id: who, all: seesAll(), question: question.trim(), before: now.turns.slice(-4).map(t => ({ question: t.question, answer: t.answer.slice(0, 1500) })) }) });
    const j = await r.json().catch(() => ({})) as Partial<Turn> & { error?: string };
    if (!r.ok || !j.answer) { change(who, { asking: '', error: j.error ?? 'No answer came back. Try asking again.' }); return false; }
    change(who, { asking: '', draft: '', turns: [...(talks.get(who)?.turns ?? []), { question: question.trim(), answer: j.answer, unsaid: j.unsaid ?? '' }] }); return true;
  } catch { change(who, { asking: '', error: 'The server can’t be reached. Check your connection and try again.' }); return false; }
}
