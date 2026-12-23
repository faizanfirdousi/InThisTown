/* Two towns that were one until some moment, side by side. */
import { formWords } from './government.ts';
import { lifeOf } from './story.ts';
import { tradeOf } from './society.ts';
import { inForce } from './world.ts';
import { known } from './known.ts';
import type { Resident } from './people.ts';
import type { Civilization, Entry, Figures, TownEvent } from './world.ts';

/** Moments that have passed since the first morning. Three make a day. */
export const passed = (entries: readonly Entry[]): number => entries.reduce((a, e) => a + Number(e.type === 'end'), 0);
export const moment = (n: number): { day: number; slot: number } => ({ day: Math.floor(n / 3) + 1, slot: n % 3 });
export type Cut = { at: 'now' } | { at: 'law'; law: string } | { at: 'day'; day: number };
/** The town's record up to a moment: just before a rule, on the morning of a day, or all of it. */
export function cut(entries: readonly Entry[], to: Cut): Entry[] | null {
  if (to.at === 'now') return [...entries];
  if (to.at === 'law') { let n = Number(to.law.slice(1)); const i = entries.findIndex(e => e.type === 'announce' && --n === 0); return i < 0 ? null : entries.slice(0, i); }
  return after(entries, (to.day - 1) * 3);
}
export function after(entries: readonly Entry[], ends: number): Entry[] | null {
  if (ends <= 0) return entries.slice(0, 1); let n = ends; const i = entries.findIndex(e => e.type === 'end' && --n === 0); return i < 0 ? null : entries.slice(0, i + 1);
}

export interface Fate { state: string; faith: string; partner: string; money: number; /** Null if the ruler can't know. */ priv: number | null; pub: number }
function fate(t: Civilization, id: number): Fate {
  const p = t.people[id]!, council = t.seats.includes(id) ? ', on the council' : '';
  return { state: !p.alive ? 'Has died' : !p.here ? 'Has left Bellmere' : p.jailed ? 'In jail' : (p.job === 'none' && p.lost ? `Lost their job as ${tradeOf(p.lost)}` : tradeOf(p.job)) + council, faith: p.faith + (p.hides ? ', in secret' : ''), partner: p.partner >= 0 ? t.people[p.partner]!.name : '', money: Math.floor(p.money), priv: p.rulerPrivate, pub: p.rulerPublic };
}
const apart = (a: Fate, b: Fate) => (a.state === b.state ? 0 : /died|left/.test(a.state + b.state) ? 12 : 7) + (a.faith === b.faith ? 0 : 5) + (a.partner === b.partner ? 0 : 6) + Math.abs((a.priv ?? 0) - (b.priv ?? 0)) + Math.abs(a.pub - b.pub) * 0.5 + Math.min(3, Math.abs(a.money - b.money) / 30);

/** A child born after two copies parted has nobody to be compared with. */
const same = (p: Resident, q: Resident | undefined): boolean => !!q && p.name === q.name && p.birthday === q.birthday && p.parents[0] === q.parents[0];
export function comparison(a: Civilization, b: Civilization) {
  const rules = (t: Civilization) => t.laws.filter(l => inForce(l) && !l.repeals).map(l => l.text), ra = rules(a), rb = rules(b), fa = formWords(a.form), fb = formWords(b.form);
  return {
    day: a.day, slot: a.slot, rules: { a: [...fa.filter(x => !fb.includes(x)), ...ra.filter(x => !rb.includes(x)).map(x => `“${x}”`)], b: [...fb.filter(x => !fa.includes(x)), ...rb.filter(x => !ra.includes(x)).map(x => `“${x}”`)] },
    figures: { a: a.figures(a.day - 1), b: b.figures(b.day - 1) } as Record<'a' | 'b', Omit<Figures, 'priv'> & { priv: number | null }>,
    people: a.people.filter(p => same(p, b.people[p.id])).map(p => { const id = p.id; const x = fate(a, id), y = fate(b, id); return { id, name: p.name, apart: apart(x, y), a: x, b: y }; }).sort((x, y) => y.apart - x.apart || x.id - y.id),
  };
}
export type Comparison = ReturnType<typeof comparison>;
/** One person in both towns: what became of them since the two parted. */
export function twoLives(a: Civilization, b: Civilization, id: number, since: number, all = true) {
  const one = (t: Civilization) => { const p = t.people[id]!, life: TownEvent[] = lifeOf(t, id, 200).filter(e => (e.day - 1) * 3 + e.slot >= since && (all || known(e))).slice(0, 12); const f = fate(t, id); return { ...f, ...(all ? {} : { priv: null, faith: p.hides ? 'no known faith' : p.faith }), feeling: all ? p.feeling : '', thought: all ? p.thought : '', words: all ? p.words : '', life: life.map(e => ({ id: e.id, day: e.day, text: e.text })) }; };
  return a.people[id] && same(a.people[id], b.people[id]) ? { id, name: a.people[id].name, a: one(a), b: one(b) } : null;
}
export type TwoLives = NonNullable<ReturnType<typeof twoLives>>;
