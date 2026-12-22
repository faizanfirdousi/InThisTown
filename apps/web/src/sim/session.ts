import { ASSUME, ENGINE_VERSION, MAX_DAYS, ORDINARY, WorldError, decodeWorld, encodeWorld, parseWorld, replay } from '@inthistown/engine';
import type { Assumptions, Change, Policy, Town, World } from '@inthistown/engine';

const KEY = 'inthistown:town', WARM_UP = 56;
const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* private mode or full: the town still runs */ } };

/** The live pair of towns, the clock, and saving. The engine stays unaware of all of it. */
export class Session {
  mine!: Town; ordinary!: Town;
  seed = 11; assume: Assumptions = { ...ASSUME }; changes: Change[] = [];
  playing = true; speed = 4; picked = 0;
  /** Fraction of the current day that has passed, for smooth movement on the map. */
  clock = 0;
  notice = '';
  /** Looking at someone else's town. It is never saved over your own unless you choose to keep it. */
  visiting = false;
  private version = 0;
  private listeners = new Set<() => void>();
  private painted = 0; private saved = 0;

  constructor() { this.open(); }

  subscribe = (f: () => void): (() => void) => { this.listeners.add(f); return () => this.listeners.delete(f); };
  snapshot = (): number => this.version;
  changed(): void { this.version++; for (const f of this.listeners) f(); }

  get policy(): Policy { return this.mine.policy; }
  world(): World { return { version: ENGINE_VERSION, seed: this.seed, assume: this.assume, changes: this.changes, day: this.mine.day }; }

  private load(w: World): void {
    const { mine, ordinary } = replay(w);
    this.mine = mine; this.ordinary = ordinary; this.seed = w.seed; this.assume = { ...w.assume }; this.changes = [...w.changes]; this.clock = 0;
    this.picked = mine.residents().sort((a, b) => b.life.length - a.life.length)[0]?.id ?? 0;
  }
  private fresh(seed = this.seed, changes: Change[] = []): void {
    this.load({ version: ENGINE_VERSION, seed, assume: this.assume, changes, day: WARM_UP });
  }

  /** A shared link is shown first, and the saved town waits untouched. */
  open(): void {
    const link = /^#town=(.+)$/.exec(location.hash)?.[1], saved = read(KEY);
    this.notice = ''; this.visiting = false;
    if (link) {
      history.replaceState(null, '', location.pathname + location.search);
      try {
        this.load(decodeWorld(link)); this.playing = false;
        this.visiting = !!saved;
        this.notice = 'You are looking at a shared town, paused where its ruler left it. Press Play to carry on from here.';
        this.changed(); return;
      } catch (e) { this.notice = (e instanceof WorldError ? e.message : 'This link could not be opened') + '.'; }
    }
    if (saved) {
      try { this.load(parseWorld(JSON.parse(saved))); this.changed(); return; }
      catch (e) { if (!link) this.notice = 'Your saved town could not be reopened, so a new one has started. ' + (e instanceof WorldError ? e.message + '.' : ''); }
    }
    this.fresh(); this.changed();
  }
  goBack(): void { this.open(); }
  keep(): void { this.visiting = false; this.notice = ''; this.save(); this.changed(); }
  save(): void { if (!this.visiting) write(KEY, JSON.stringify(this.world())); }
  link(): string { return location.origin + location.pathname + '#town=' + encodeWorld(this.world()); }

  decide(set: Partial<Policy>): void {
    const real = Object.fromEntries(Object.entries(set).filter(([k, v]) => this.policy[k as keyof Policy] !== v)) as Partial<Policy>;
    if (!Object.keys(real).length || this.mine.day >= MAX_DAYS) return;
    Object.assign(this.mine.policy, real);
    const last = this.changes.at(-1); // several decisions on the same day are one entry
    if (last?.day === this.mine.day) this.changes[this.changes.length - 1] = { day: last.day, set: { ...last.set, ...real } };
    else this.changes.push({ day: this.mine.day, set: real });
    this.save(); this.changed();
  }
  /** Start over, keeping the current rules so only the thing you changed is different. */
  restart(options: { seed?: number; assume?: Assumptions } = {}): void {
    const keep = Object.fromEntries(Object.entries(this.policy).filter(([k, v]) => ORDINARY[k as keyof Policy] !== v)) as Partial<Policy>;
    if (options.assume) this.assume = options.assume;
    this.fresh(options.seed ?? this.seed, Object.keys(keep).length ? [{ day: 0, set: keep }] : []);
    this.save(); this.changed();
  }
  play(on: boolean): void { this.playing = on && this.mine.day < MAX_DAYS; this.changed(); }
  setSpeed(speed: number): void { this.speed = speed; this.play(true); }
  pick(id: number): void { this.picked = id; this.changed(); }

  /** Called every animation frame. */
  tick(now: number, seconds: number): void {
    if (this.playing) {
      this.clock += Math.min(0.1, seconds) * this.speed;
      while (this.clock >= 1) {
        this.clock--;
        if (this.mine.day >= MAX_DAYS) { this.playing = false; this.notice = 'Twenty years have passed, and this town’s record ends here. Start again with new people from the Test tab.'; this.changed(); break; }
        this.mine.step(); this.ordinary.step();
      }
      if (now - this.painted > (this.speed > 10 ? 300 : 600)) { this.painted = now; this.changed(); }
    }
    if (now - this.saved > 5000) { this.saved = now; if (this.playing) this.save(); }
  }
}
