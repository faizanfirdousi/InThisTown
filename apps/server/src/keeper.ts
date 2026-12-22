import { Civilization, JOURNAL_VERSION, MindStopped, replay } from '@inthistown/civilization';
import type { Announcement, Config, Mind } from '@inthistown/civilization';
import { BudgetSpent } from './budget.ts';
import type { Store } from './store.ts';

export type Status = 'paused' | 'thinking' | 'waiting' | 'resting' | 'stopped';

/** Keeps one town alive: asks the minds, lets time pass, writes it down, and waits when minds can't be reached. */
export class Keeper {
  town: Civilization; status: Status = 'paused'; message = ''; version = 0; running = false;
  private store: Store; private mind: Mind; private gap: number; private atOnce: number; private once = false; private busy: Promise<void> | null = null; private timer: NodeJS.Timeout | undefined; private failures = 0;
  private listeners = new Set<() => void>();
  constructor(store: Store, mind: Mind, fresh: Config, secondsBetween: number, atOnce = 8) {
    this.store = store; this.mind = mind; this.gap = secondsBetween * 1000; this.atOnce = atOnce;
    const journal = store.read(), first = journal[0];
    if (first?.type === 'town' && first.version === JOURNAL_VERSION) this.town = replay(journal);
    else { if (first) store.archive(); this.town = this.begin(fresh); } // a town from an older version is put away, not deleted
  }
  private begin(config: Config): Civilization { this.store.append({ type: 'town', version: JOURNAL_VERSION, config }); return new Civilization(config); }
  listen(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private changed(): void { this.version++; for (const f of this.listeners) f(); }
  private set(status: Status, message = ''): void { this.status = status; this.message = message; this.changed(); }

  /** A decree takes effect at once, also while people are thinking. Then it wakes the town, if time was only passing. */
  announce(a: Announcement): void {
    this.town.announce(a); this.store.append({ type: 'announce', announcement: a }); this.changed();
    if (this.running && !this.busy) { clearTimeout(this.timer); void this.turn(); }
  }
  play(): void { if (this.running) return; this.running = true; this.failures = 0; clearTimeout(this.timer); void this.turn(); this.changed(); }
  pause(): void { this.running = false; clearTimeout(this.timer); if (!this.busy) this.set('paused'); else this.changed(); }
  /** One moment: a morning, an afternoon or an evening. */
  async moment(): Promise<void> { if (this.running || this.busy) return; this.once = true; try { await this.turn(); } finally { this.once = false; } }
  async replace(config: Config): Promise<void> { this.pause(); this.once = false; await this.busy; this.store.archive(); this.town = this.begin(config); this.set('paused'); }
  async close(): Promise<void> { this.running = false; this.once = false; clearTimeout(this.timer); await this.busy; }

  private turn(): Promise<void> { return this.busy ??= this.live().finally(() => { this.busy = null; }); }
  private async live(): Promise<void> {
    let wait = this.gap; this.set('thinking');
    try {
      const whole = await this.town.step(this.mind, { atOnce: this.atOnce, record: e => { this.store.append(e); this.changed(); }, started: () => this.changed(), halted: () => !this.running && !this.once });
      this.failures = 0; if (!whole && this.running) wait = 0; // paused and resumed while the last thoughts came in
      this.set(this.running ? 'waiting' : 'paused');
    } catch (e) {
      if (e instanceof BudgetSpent) { wait = 60_000; this.set(this.running ? 'resting' : 'paused', e.message); }
      else if (e instanceof MindStopped) { this.running = false; this.set('stopped', e.message); }
      else if (e instanceof Error && e.constructor.name === 'TooManySilent') { wait = Math.min(300_000, 5000 * 2 ** this.failures++); console.error(e.message); this.set(this.running ? 'waiting' : 'paused', 'The AI service is busy. Nothing was lost: the town will try this moment again.'); }
      else { this.running = false; console.error(e); this.set('stopped', 'Something went wrong in the server. Its log says what.'); throw e; }
    }
    if (this.running) { this.timer = setTimeout(() => void this.turn(), wait); this.timer.unref(); }
  }
}
