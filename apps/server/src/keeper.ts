import { AUDIENCE, Civilization, HabitMind, JOURNAL_VERSION, MindStopped, RECORDS, VISITOR, after, comparison, cut, formWords, inWords, moment, outlook, passed, records, replay, twoLives } from '@inthistown/civilization';
import type { Announcement, Answer, CaseRuling, Config, Cut, Form, Mind, Reading, Reply, Ruling } from '@inthistown/civilization';
import { BudgetSpent } from './budget.ts';
import type { Store } from './store.ts';

export type Status = 'paused' | 'thinking' | 'waiting' | 'resting' | 'stopped';

/** Keeps one town alive: asks the minds, lets time pass, writes it down, and waits when minds can't be reached. */
export class Keeper {
  town: Civilization; status: Status = 'paused'; message = ''; version = 0; running = false;
  readonly store: Store; private mind: Mind; private gap: number; private atOnce: number; private once = false; private busy: Promise<void> | null = null; private timer: NodeJS.Timeout | undefined; private failures = 0;
  /** The day fast forward ends on, or 0. Until then people follow habits, and no AI is asked. */
  fastTo = 0; private readonly habits: Mind;
  private listeners = new Set<() => void>();
  constructor(store: Store, mind: Mind, fresh: Config, secondsBetween: number, atOnce = 8) {
    this.store = store; this.mind = mind; this.gap = secondsBetween * 1000; this.atOnce = atOnce; this.habits = new HabitMind(() => this.town, mind);
    const journal = store.read(), first = journal[0];
    if (first?.type === 'town' && first.version === JOURNAL_VERSION) this.town = replay(journal);
    else { if (first) store.archive(); this.town = this.begin(fresh); } // a town from an older version is put away, not deleted
  }
  private begin(config: Config): Civilization { const town = new Civilization(config); this.store.append({ type: 'town', version: JOURNAL_VERSION, config: town.config }); return town; }
  listen(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private changed(): void { this.version++; for (const f of this.listeners) f(); }
  private set(status: Status, message = ''): void { this.status = status; this.message = message; this.changed(); }

  /** A decree takes effect at once, also while people are thinking. Then it wakes the town, if time was only passing. */
  announce(a: Announcement): void {
    this.town.announce(a); this.store.append({ type: 'announce', announcement: a }); this.changed();
    if (this.running && !this.busy) { clearTimeout(this.timer); void this.turn(); }
  }
  /** Use the ruler's power over someone. Says why not, if they can't. */
  rule(r: Ruling | CaseRuling | Reply): string | null {
    const no = this.town.refuse(r); if (no) return no; this.town.rule(r); this.store.append(r); this.changed();
    if (this.running && !this.busy) { clearTimeout(this.timer); void this.turn(); } return null;
  }

  /* ------------------------------------------------ more than one town */
  /** How many moments have passed here. */
  get time(): number { return (this.town.day - 1) * 3 + this.town.slot; }
  /** Moments at which this town stops by itself, to be compared with another. */
  private until = Infinity;
  /** Let thoughts that have begun finish, so nothing is lost, and stand still. */
  private async still(): Promise<void> { this.fastTo = 0; await this.settle(); }
  private async settle(): Promise<void> { do { this.halt(); this.once = false; await this.busy; } while (this.busy || this.running); }
  /** Copy the open town as it was at some moment, and open the copy. The original stays as it is. */
  async copy(to: Cut, name: string): Promise<string | null> {
    await this.still(); if (this.store.towns.length >= 40) return 'There are 40 towns already.';
    const part = cut(this.store.read(), to); if (!part?.length) return 'The town has no such day.';
    const town = replay(part); this.store.add(name, part, this.store.active.id, passed(part)); this.town = town; this.set('paused'); return null;
  }
  async open(id: string): Promise<string | null> {
    if (!this.store.towns.some(t => t.id === id)) return 'There is no such town.'; if (id === this.store.active.id) return null;
    const journal = this.store.read(id), first = journal[0]; if (first?.type !== 'town' || first.version !== JOURNAL_VERSION) return 'That town is from an older version and can’t be opened.';
    await this.still(); this.town = replay(journal); this.store.open(id); this.set('paused'); return null;
  }
  /** Let the open town live until it is as old as another one. */
  catchUp(id: string): string | null {
    if (!this.store.towns.some(t => t.id === id)) return 'There is no such town.'; const goal = passed(this.store.read(id)); if (goal <= this.time) return 'This town is already at that day.';
    this.play(); this.until = goal; return null;
  }
  private old = new Map<string, Civilization>();
  private at(id: string, ends: number): Civilization | null {
    const key = `${id}@${ends}`, known = this.old.get(key); if (known) return known;
    const part = after(this.store.read(id), ends); if (!part?.length) return null; const t = replay(part); this.old.set(key, t); if (this.old.size > 6) this.old.delete(this.old.keys().next().value!); return t;
  }
  /** The open town beside another, both as they were when the younger one stopped. */
  private pair(id: string) {
    const other = this.store.towns.find(t => t.id === id), here = this.store.active; if (!other || other.id === here.id) return null;
    const theirs = passed(this.store.read(id)), ends = Math.min(theirs, this.time), a = this.at(here.id, ends), b = this.at(id, ends);
    if (!a || !b || a.config.seed !== b.config.seed || a.config.size !== b.config.size) return null;
    return { a, b, here, other, theirs, split: this.parted(here.id, id) };
  }
  /** When two copies stopped being the same town. */
  private parted(a: string, b: string): number {
    const line = (id: string) => { const out = new Map<string, number>(); let at = Infinity; for (let t = this.store.towns.find(x => x.id === id); t; t = this.store.towns.find(x => x.id === t!.from)) { if (out.has(t.id)) break; out.set(t.id, at); at = Math.min(at, t.split); } return out; };
    const x = line(a), y = line(b); for (const [id, n] of x) if (y.has(id)) return Math.min(n, y.get(id)!); return 0;
  }
  compare(id: string, all = true) { const p = this.pair(id), x = p && comparison(p.a, p.b); return p && x && { ...(all ? x : discreet(x)), here: p.here.name, other: p.other.name, mine: moment(this.time), theirs: moment(p.theirs), behind: this.time < p.theirs, split: moment(p.split) }; }
  lives(id: string, person: number, all = true) { const p = this.pair(id); return p && twoLives(p.a, p.b, person, p.split, all); }

  /** Talk with someone, or ask the town's records. Nothing is written down, and nobody remembers it. */
  asking = false;
  async ask(id: number | null, question: string, before: { question: string; answer: string }[], all = false): Promise<Answer> {
    const t = this.town, p = id === null ? null : t.residents.find(x => x.id === id); if (p === undefined) throw new RangeError('gone');
    this.asking = true; try { const a = await this.mind.answer(p ? { persona: `${p.persona}\n\n${all ? VISITOR : AUDIENCE}`, now: t.describe(p), question, before } : { persona: RECORDS, now: records(t, all), question, before }); return all ? a : { ...a, unsaid: '' }; } finally { this.asking = false; }
  }
  /** What a decree would mean, before it is announced. Nothing happens in the town. */
  previewing = false;
  async preview(text: string, form?: Partial<Form>) {
    this.previewing = true; try { const reading: Reading = form && Object.keys(form).length ? { measures: [] } : { measures: this.town.named((await this.mind.read(text)).measures) }, does = form ? formWords(form) : [...new Set(reading.measures.flatMap(m => inWords(m) ?? []))]; return { reading, does, ...outlook(this.town, form && does.length ? ['form'] : reading.measures.filter(inWords).map(m => m.kind)) }; } finally { this.previewing = false; }
  }
  /** Let days go by in seconds. Thoughts that have begun are finished first. It stops by itself. */
  async fast(days: number): Promise<void> {
    if (this.fastTo) return; this.fastTo = this.town.day + days; this.changed(); await this.settle(); if (!this.fastTo) return; // paused meanwhile
    this.fastTo = this.town.day + days; this.until = this.time + days * 3; this.running = true; this.failures = 0; void this.turn(); this.changed();
  }
  play(): void { if (this.fastTo) return; this.until = Infinity; if (this.running) return; this.running = true; this.failures = 0; clearTimeout(this.timer); void this.turn(); this.changed(); }
  pause(): void { this.fastTo = 0; this.halt(); }
  private halt(): void { this.running = false; clearTimeout(this.timer); if (!this.busy) this.set('paused'); else this.changed(); }
  /** One moment: a morning, an afternoon or an evening. */
  async moment(): Promise<void> { if (this.running || this.busy) return; this.once = true; try { await this.turn(); } finally { this.once = false; } }
  /** A new town with new people. The present one is kept beside it. */
  async replace(config: Config, name = 'New town'): Promise<void> { await this.still(); const town = new Civilization(config); this.store.add(name, [{ type: 'town', version: JOURNAL_VERSION, config: town.config }]); this.town = town; this.set('paused'); }
  async close(): Promise<void> { this.running = false; this.once = false; clearTimeout(this.timer); await this.busy; }

  private turn(): Promise<void> { return this.busy ??= this.live().finally(() => { this.busy = null; }); }
  private async live(): Promise<void> {
    const fast = this.fastTo > 0; let wait = fast ? 200 : this.gap; this.set('thinking');
    try {
      const whole = await this.town.step(fast ? this.habits : this.mind, { atOnce: this.atOnce, record: e => { this.store.append(e); if (!fast) this.changed(); }, started: () => { if (!fast) this.changed(); }, halted: () => !this.running && !this.once });
      this.failures = 0; if (!whole && this.running) wait = 0; // paused and resumed while the last thoughts came in
      const there = this.time >= this.until; if (there) { this.running = false; this.until = Infinity; this.fastTo = 0; }
      this.set(this.running ? 'waiting' : 'paused', there && fast ? `Fast forward is done. It is day ${this.town.day}. Press Play and people think for themselves again.` : there ? 'Both towns are now at the same time. You can compare them.' : '');
    } catch (e) {
      if (e instanceof BudgetSpent) { wait = 60_000; this.set(this.running ? 'resting' : 'paused', e.message); }
      else if (e instanceof MindStopped) { this.running = false; this.fastTo = 0; this.set('stopped', e.message); }
      else if (e instanceof Error && e.constructor.name === 'TooManySilent') { wait = Math.min(300_000, 5000 * 2 ** this.failures++); console.error(e.message); this.set(this.running ? 'waiting' : 'paused', 'The AI service is busy. Nothing is lost. The town will try again.'); }
      else { this.running = false; this.fastTo = 0; console.error(e); this.set('stopped', 'Something went wrong in the server. Its log says what.'); throw e; }
    }
    if (this.running) { this.timer = setTimeout(() => void this.turn(), wait); this.timer.unref(); }
  }
}
/** A comparison without what the ruler can't know. */
function discreet(x: ReturnType<typeof comparison>): ReturnType<typeof comparison> {
  const f = (y: typeof x.people[number]['a']) => ({ ...y, faith: y.faith.includes('in secret') ? 'no known faith' : y.faith, priv: null });
  return { ...x, figures: { a: { ...x.figures.a, priv: null }, b: { ...x.figures.b, priv: null } }, people: x.people.map(p => ({ ...p, a: f(p.a), b: f(p.b) })) };
}
export type Preview = Awaited<ReturnType<Keeper['preview']>>;
