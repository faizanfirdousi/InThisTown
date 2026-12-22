import { ASSUME, BASE_PRICE, FIRMS, MECHANISMS, ORDINARY, START_POPULATION, YEAR } from './config.ts';
import type { Assumptions, Mechanisms, Policy } from './config.ts';
import { clamp, exp, hash, pow } from './math.ts';
import { FIRST, LAST } from './names.ts';
import type { Counts, EventKind, Firm, Person, TownEvent, Week } from './types.ts';
import { work } from './phases/work.ts';
import { govern } from './phases/govern.ts';
import { market } from './phases/market.ts';
import { firms } from './phases/firms.ts';
import { body } from './phases/body.ts';
import { choices } from './phases/choices.ts';
import { protest } from './phases/protest.ts';
import { community } from './phases/community.ts';
import { election, fillCouncil } from './phases/council.ts';
import { weekly } from './phases/weekly.ts';

/** Facts about one day that several phases need. */
export interface Day {
  live: Person[]; dow: number; workday: boolean; ritualDay: number;
  /** Hours worked today, and waking hours left over. */
  hrs: number; free: number; tax: number;
  /** Share of what the state owes that it can actually pay. */
  share: number;
  /** Goods made today. */
  made: number; hours: number;
  crime: number; violent: number;
}

export interface TownOptions {
  policy?: Partial<Policy>; assume?: Partial<Assumptions>; mechanisms?: Partial<Mechanisms>;
  /** Record events and life stories. Never changes what happens. */
  log?: boolean;
}

/** One town. It knows nothing about screens, accounts or AI. One step is one day. */
export class Town {
  readonly seed: number;
  policy: Policy;
  readonly assume: Assumptions;
  readonly on: Mechanisms;
  readonly log: boolean;

  day = 0;
  people: Person[] = [];
  firms: Firm[] = [];
  price = BASE_PRICE;
  treasury = 6000;
  stock = 700;
  /** Money that entered or left town: printing, arrivals, departures. Keeps the books balanced. */
  minted = 0;
  readonly startMoney: number;

  pop = START_POPULATION; cops = 0; payCut = false; unemp = 0;
  protest = 0; protestRun = 0;
  /** How unsafe the town feels, and how much corruption is in the air. */
  unsafe = 0; graft = 0;

  events: TownEvent[] = [];
  hist: Week[] = [];
  count: Counts = { theft: 0, fraud: 0, assault: 0, sexual: 0, sexualReported: 0, murder: 0, graft: 0, stolen: 0, deaths: 0, left: 0, came: 0, votedOut: 0, falls: 0 };
  week = { gdp: 0, hours: 0, crime: 0, violent: 0, wanted: 0, missed: 0 };

  constructor(seed: number, options: TownOptions = {}) {
    this.seed = seed | 0;
    this.policy = { ...ORDINARY, ...options.policy };
    this.assume = { ...ASSUME, ...options.assume };
    this.on = { ...MECHANISMS, ...options.mechanisms };
    this.log = options.log ?? false;

    for (let i = 0; i < START_POPULATION; i++) this.add(true);
    for (let f = 0; f < FIRMS; f++) {
      const owner = this.person(f * 17 + 3);
      this.firms.push({ id: f, cash: 2300, wage: 10, owner: owner.id, staff: 0, out: 0 });
      owner.owns = f; owner.job = 'owner'; owner.cash += 400;
    }
    let officials = 0;
    for (const p of this.people) {
      if (p.job === 'owner' || p.age > 65) { if (p.age > 65 && p.job !== 'owner') p.job = 'retired'; continue; }
      if (!this.on.council && officials < 5 && p.greed + p.skill * 0.3 > 0.72) { p.job = 'official'; officials++; }
      else if (this.r(p.id, 9) < 0.94) { p.job = 'worker'; p.firm = p.id % FIRMS; this.firm(p.firm).staff++; }
    }
    for (const p of this.people) this.befriend(p, 5);
    this.staffPolice();
    if (this.on.council) fillCouncil(this, this.residents());
    this.startMoney = this.money();
  }

  /* ---- lookups. Ids are array positions and people are never removed, so these can't miss ---- */
  person(id: number): Person { return this.people[id]!; }
  firm(id: number): Firm { return this.firms[id]!; }
  residents(): Person[] { return this.people.filter(p => p.alive && p.here); }
  /** This person's luck today, for one purpose. Each purpose has its own channel number. */
  r(id: number, channel: number): number { return hash(this.seed, id, this.day, channel); }

  money(): number {
    let m = this.treasury;
    for (const f of this.firms) m += f.cash;
    for (const p of this.people) if (p.here && p.alive) m += p.cash;
    return m;
  }

  /* ---- people ---- */
  add(start: boolean): Person {
    const id = this.people.length;
    const t = (k: number) => hash(this.seed, id, 7777, k);
    const bell = (k: number) => (t(k) + t(k + 50) + t(k + 100)) / 3;
    const young = !start && this.on.lifecycle;
    const p: Person = {
      id, name: FIRST[Math.floor(t(1) * FIRST.length)]! + ' ' + LAST[Math.floor(t(2) * LAST.length)]!,
      age: 19 + Math.floor(pow(t(3), 1.25) * (young ? 22 : 58)),
      empathy: bell(4), impulse: bell(5), greed: bell(6), conform: bell(7), caution: bell(8), courage: bell(9),
      skill: 0.6 + bell(10) * 0.8, lean: bell(14) - 0.5, desert: t(15),
      cash: start ? 60 + 140 * pow(t(11), 2) + 40 * t(12) : 90,
      job: 'none', firm: -1, owns: -1, fatigue: 0.28, stress: 0.25, health: 0.75 + 0.25 * t(13), belong: 0.5,
      griev: 0.05, legit: 0.72, poor: 0, hungry: 0, shock: 0, caught: 0.3,
      friends: [], partner: -1, enemy: -1, hate: 0, jail: 0, crimes: 0, alive: true, here: true,
      where: 'home', protesting: false, life: [], marks: { money: -1, hate: -1, blow: -1 },
    };
    this.people.push(p);
    if (!start) { this.minted += p.cash; this.befriend(p, 2); }
    return p;
  }

  befriend(p: Person, n: number): void {
    const N = this.people.length;
    for (let k = 0; k < n * 4 && p.friends.length < n; k++) {
      const near = hash(this.seed, p.id, 5555 + this.day, k) < 0.7, h = hash(this.seed, p.id, 6666 + this.day, k);
      const q = this.person(near ? (p.id + 1 + Math.floor(h * 9)) % N : Math.floor(h * N));
      if (q !== p && q.here && q.alive && !p.friends.includes(q.id)) {
        p.friends.push(q.id);
        if (q.friends.length < 9 && !q.friends.includes(p.id)) q.friends.push(p.id);
      }
    }
  }

  quit(p: Person): void {
    if (p.firm >= 0) { this.firm(p.firm).staff--; p.firm = -1; }
    if (p.job === 'worker') p.job = 'none';
  }

  /** Someone leaves the simulation, dead or departed. */
  gone(p: Person): void {
    this.quit(p);
    if (p.owns >= 0) { // the firm passes to a partner, or to whoever is free to take it on
      let h: Person | undefined = p.partner >= 0 ? this.person(p.partner) : undefined;
      if (!h || !h.here || !h.alive || h.owns >= 0) h = this.people.find(q => q.here && q.alive && q !== p && q.owns < 0 && !q.jail && (q.job === 'worker' || q.job === 'none'));
      if (h) {
        this.quit(h); h.owns = p.owns; h.job = 'owner'; this.firm(p.owns).owner = h.id;
        this.mem(h, 'Took over a business from ' + p.name);
      }
      p.owns = -1;
    }
    p.job = 'none';
    if (this.on.lifecycle) for (const i of p.friends) { const q = this.person(i); q.friends = q.friends.filter(j => j !== p.id); }
  }

  die(p: Person, how: string, event = -1): void {
    p.alive = false; this.count.deaths++;
    let heir: Person | undefined = p.partner >= 0 ? this.person(p.partner) : undefined;
    if (!heir || !heir.alive || !heir.here) heir = p.friends.map(i => this.person(i)).find(q => q.alive && q.here);
    if (heir) heir.cash += p.cash; else this.treasury += p.cash;
    p.cash = 0;
    const friends = p.friends;
    this.gone(p); this.mem(p, how, event);
    for (const i of friends) {
      const q = this.person(i);
      if (!q.alive || !q.here) continue;
      q.shock = clamp(q.shock + (i === p.partner ? 0.6 : 0.15));
      this.mem(q, (i === p.partner ? 'Lost their partner ' : 'Lost a friend, ') + p.name, event);
      if (event >= 0) q.marks.blow = event;
    }
    if (p.partner >= 0) this.person(p.partner).partner = -1;
  }

  /** Being wronged breaks the tie between two people and can leave hatred behind. */
  wrong(victim: Person, by: Person, hate: number, event: number): void {
    if (hate > victim.hate) { victim.enemy = by.id; victim.hate = clamp(hate); if (event >= 0) victim.marks.hate = event; }
    by.friends = by.friends.filter(i => i !== victim.id);
    victim.friends = victim.friends.filter(i => i !== by.id);
    if (victim.partner === by.id) { victim.partner = -1; by.partner = -1; }
  }

  /* ---- order ---- */
  staffPolice(): void {
    const have = this.residents().filter(p => p.job === 'police');
    const want = this.policy.police;
    while (have.length > want) { const p = have.pop()!; p.job = 'none'; this.mem(p, 'Let go from the police'); }
    for (const p of this.people) {
      if (have.length >= want) break;
      if (p.here && p.alive && !p.jail && p.job === 'none' && p.age < 60 && p.crimes === 0) { p.job = 'police'; p.firm = -1; have.push(p); }
    }
    for (const p of this.people) {
      if (have.length >= want) break;
      if (p.here && p.alive && !p.jail && p.job === 'worker' && p.age < 55 && p.conform > 0.55) { this.quit(p); p.job = 'police'; have.push(p); }
    }
    this.cops = have.length;
  }

  /** Chance the town actually catches someone. Depends on officers per head and honest courts. */
  catchChance(k: number): number {
    const per = this.cops * 100 / Math.max(1, this.pop);
    return (1 - exp(-k * per * (this.payCut ? 0.6 : 1))) * (this.policy.courts ? 1 : 0.75);
  }

  arrest(p: Person, days: number, what: string, event = -1): void {
    if (days <= 0) { this.mem(p, 'Caught for ' + what + ' but not jailed', event); return; }
    p.jail = Math.round(days); this.quit(p);
    if (p.job === 'police' || p.job === 'official') p.job = 'none';
    this.mem(p, 'Jailed ' + p.jail + ' days for ' + what, event);
  }

  /** People update the risk they believe in from what happened to them and to their friends. */
  learn(p: Person, caught: boolean): void {
    const seen = caught ? 1 : 0;
    p.caught += 0.35 * (seen - p.caught);
    for (const i of p.friends) { const q = this.person(i); q.caught += 0.06 * (seen - q.caught); }
  }

  /* ---- opinion ---- */
  approves(p: Person): boolean { return p.legit - p.griev * 1.3 + 0.1 * p.belong + 0.7 * p.lean > 0.63; }
  /** What they tell a pollster, which fear can bend. */
  says(p: Person): boolean {
    const P = this.policy, fear = (P.press ? 0 : 0.35) + (P.crackdown ? 0.3 : 0) + (P.courts ? 0 : 0.2);
    return this.approves(p) || p.courage < fear;
  }

  /* ---- the record ---- */
  note(kind: EventKind, text: string, who: Person | null, why = '', whom: Person | null = null, because: number[] = []): number {
    if (!this.log) return -1;
    const id = this.events.length;
    this.events.push({ id, day: this.day, kind, text, why, who: who ? who.id : -1, whom: whom ? whom.id : -1, because: [...new Set(because)].filter(e => e >= 0 && e < id) });
    return id;
  }
  mem(p: Person, text: string, event = -1): void {
    if (!this.log) return;
    p.life.push({ day: this.day, text, event });
    if (p.life.length > 60) p.life.splice(0, 10);
  }

  /* ---- time ---- */
  step(): void {
    const P = this.policy, live = this.residents(), dow = this.day % 7, workday = dow < P.days, ritualDay = P.ritual / 7;
    this.pop = live.length;
    if (dow === 0) this.staffPolice();
    const hrs = workday ? Math.max(1, P.hours - 0.4 * ritualDay) : 0;
    const d: Day = {
      live, dow, workday, ritualDay, hrs, tax: P.tax / 100, share: 1, made: 0, hours: 0, crime: 0, violent: 0,
      free: clamp(14 - (workday ? hrs : 1) - ritualDay * 0.6, 0.5, 13),
    };
    work(this, d);
    govern(this, d);
    market(this, d);
    if (dow === 6) firms(this, d);
    body(this, d);
    choices(this, d);
    protest(this, d);
    if (this.day % 10 === 5) community(this, d);
    this.day++;
    this.week.hours += d.hours; this.week.crime += d.crime; this.week.violent += d.violent;
    if (this.day % 7 === 0) weekly(this);
    if (this.day % YEAR === 0) election(this, live);
  }

  run(days: number): this { for (let i = 0; i < days; i++) this.step(); return this; }
}

/** The strongest few reasons, in words. */
export function reasons(parts: [number, string][]): string {
  return parts.filter(a => a[0] > 0.12).sort((a, b) => b[0] - a[0]).slice(0, 3).map(a => a[1]).join(', ');
}
