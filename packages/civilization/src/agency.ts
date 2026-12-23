/* How free people really are here. Not how much they talk or do, but how much of it changes the town. Counted while the town
   lives, from what was different before and after each act. */
import { isChild } from './families.ts';
import type { Act } from './mind.ts';
import type { Resident } from './people.ts';
import type { Civilization } from './world.ts';

/** `real` acts changed money, health, work, homes, groups, deals or places. `own` are those of them that no sudden urge had suggested. */
interface Day { day: number; turns: number; acts: number; real: number; own: number; kinds: Record<string, number> }
export interface Freedom { days: number; turns: number; /** Shares are percentages, or null while there is too little to count. */ acts: number | null; real: number | null; own: number | null; ways: number | null; started: number; lasting: number | null; reached: number; dropped: number; active: number; changed: number; mobility: number | null; deals: number; kept: number | null }

export class Agency {
  private days: Day[] = []; private t: Civilization;
  constructor(t: Civilization) { this.t = t; }
  private get today(): Day { let d = this.days.at(-1); if (d?.day !== this.t.day) { d = { day: this.t.day, turns: 0, acts: 0, real: 0, own: 0, kinds: {} }; this.days.push(d); if (this.days.length > 60) this.days.shift(); } return d!; }
  /** Everything about the town that people can touch, in one line. Feelings, friendships and words are left out. */
  private state(): string {
    const t = this.t; return t.people.map(p => `${p.alive ? 1 : 0}${p.here ? 1 : 0},${Math.round(p.money * 10)},${Math.round(p.health * 100)},${p.job},${p.home},${p.jailed},${p.partner},${p.faith}${p.hides ? '*' : ''},${Math.round(p.school * 200)},${p.groups.length}`).join(';') + [...t.free.broken].join() + t.free.made.length + t.groups.map(g => `${Math.round(g.till)}${g.leader}${g.ended}${g.dues}${g.strike?.out.length ?? ''}${g.firm ? `${g.firm.price}/${g.firm.wage}` : ''}`).join() + t.deals.all.filter(d => d.state !== 'asked').length + t.orgs.petitions.length + t.seats.join();
  }
  turn(): void { this.today.turns++; }
  /** Do something, and see whether anything is different afterwards. */
  watch(p: Resident, a: Act, act: () => void): void {
    const d = this.today, urge = this.t.free.urge(p), before = this.state(); act(); const real = this.state() !== before, name = a.aim && a.aim !== 'none' ? a.aim : a.kind; d.acts++; d.kinds[name] = (d.kinds[name] ?? 0) + 1; if (real) { d.real++; if (urge?.act.kind !== a.kind) d.own++; }
  }
  /** The last days in figures. */
  report(span = 20): Freedom {
    const t = this.t, days = this.days.filter(d => d.day > t.day - span), sum = (f: (d: Day) => number) => days.reduce((a, d) => a + f(d), 0), turns = sum(d => d.turns), acts = sum(d => d.acts), real = sum(d => d.real), kinds = new Map<string, number>(); for (const d of days) for (const [k, n] of Object.entries(d.kinds)) kinds.set(k, (kinds.get(k) ?? 0) + n);
    const part = (x: number, of: number) => of ? 100 * x / of : null, old = t.groups.filter(g => t.day - g.day >= 10), past = t.people.flatMap(p => p.past), closed = t.deals.all.filter(d => d.kind !== 'peace' && d.kind !== 'hire' && (d.state === 'kept' || d.state === 'broken'));
    return { days: Math.min(span, t.day), turns, acts: part(acts, turns), real: part(real, turns), own: part(sum(d => d.own), real), ways: acts ? Math.exp(-[...kinds.values()].reduce((a, n) => a + n / acts * Math.log(n / acts), 0)) : null,
      started: t.groups.length, lasting: part(old.filter(g => g.ended === null && t.orgs.members(g).length > (g.firm ? 0 : 1)).length, old.length), reached: past.filter(g => g.over === 'reached').length, dropped: past.filter(g => g.over === 'dropped').length, active: t.residents.filter(p => p.goal && !p.goal.over).length, changed: t.residents.filter(p => p.changes.length).length, mobility: this.mobility(), deals: t.deals.all.filter(d => d.state !== 'refused' && d.state !== 'asked' && d.state !== 'more').length, kept: part(closed.filter(d => d.state === 'kept').length, closed.length) };
  }
  /** Of all adults, how many are now in another fifth of the town by money than some 20 days ago. */
  private mobility(): number | null {
    const both = this.t.residents.filter(p => !isChild(p) && p.track.length >= 11).map(p => ({ then: p.track.at(-Math.min(21, p.track.length))!.money, now: p.money, id: p.id })), n = both.length; if (n < 10) return null;
    const fifth = (key: 'then' | 'now') => new Map([...both].sort((a, b) => a[key] - b[key] || a.id - b.id).map((x, i) => [x.id, Math.floor(i * 5 / n)])), a = fifth('then'), b = fifth('now'); return 100 * both.filter(x => a.get(x.id) !== b.get(x.id)).length / n;
  }
}
