/* From what someone wants to what really happens. A person chooses an aim, a way and a target. Whether it works depends on
   who they are, how they feel, what they have, who stands against them and what is going on. It can also go wrong and do harm.
   Every result says what it came from and what it changed, so anyone can look it up later. */
import { hash } from '@inthistown/engine';
import { isChild } from './families.ts';
import { BREAKABLE, SPOT } from './free.ts';
import type { Act, Aim, Decision, Way } from './mind.ts';
import type { Resident } from './people.ts';
import { crowns } from './text.ts';
import type { Civilization, TownEvent } from './world.ts';

export type Result = 'great' | 'works' | 'fails' | 'backfires';
/** What someone tried, what spoke for and against it, and what it changed. */
export interface Outcome { event: number; who: number; aim: Aim; way: Way; target: number; /** 0 to 1. */ chance: number; result: Result; factors: { what: string; by: number }[]; effects: string[] }
type Danger = { by: number; to: number; event: number; turn: number };
const clip = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), good = (r: Result) => r === 'great' || r === 'works';

export class Deeds {
  outcomes: Outcome[] = [];
  /** Fights and threats that aren't over yet, and who watches over whom. */
  private dangers: Danger[] = []; private guards: { by: number; to: number; until: number }[] = [];
  /** Who knows who was behind which crime. */
  private evidence = new Map<number, Set<number>>();
  private t: Civilization;
  constructor(t: Civilization) { this.t = t; }

  /* ------------------------------------------------ what the town keeps track of */
  danger(by: Resident, to: Resident, event: number): void { this.dangers.push({ by: by.id, to: to.id, event, turn: this.t.turn }); }
  learn(event: number, id: number): void { const s = this.evidence.get(event); if (s) s.add(id); else this.evidence.set(event, new Set([id])); }
  knows(p: Resident, e: TownEvent): boolean { return this.evidence.get(e.id)?.has(p.id) ?? false; }
  tick(): void { const now = this.t.turn; this.dangers = this.dangers.filter(d => now - d.turn < 2); this.guards = this.guards.filter(g => g.until >= now); }
  private person(i: number): Resident { return this.t.people[i]!; }
  private roll(p: Resident, k: number): number { return hash(this.t.config.seed, p.id, this.t.turn, 9400 + k); }

  /** How strong and how convincing someone is, 0 to 1. */
  power(p: Resident): number { return clip(this.t.free.trait(p, 3) * 0.4 + p.health * 0.35 + p.energy * 0.25 - (p.age > 62 ? 0.15 : 0) + (p.job === 'police' || p.job === 'soldier' ? 0.15 : 0), 0, 1); }
  charm(p: Resident): number { const all = this.t.residents.filter(q => q.ties.has(p.id)), liked = all.length ? all.reduce((a, q) => a + q.ties.get(p.id)!, 0) / all.length : 0; return clip(this.t.free.trait(p, 4) * 0.45 + p.school * 0.25 + 0.15 + liked * 0.04, 0, 1); }

  private weigh(p: Resident, way: Way, k: number, base: number, more: [string, number][]): Pick<Outcome, 'chance' | 'result' | 'factors'> {
    const t = this.t, own: [string, number][] = way === 'force' ? [['How strong and brave they are', (this.power(p) - 0.5) * 0.7]] : way === 'skill' ? [['What they have learned', (p.school - 0.45) * 0.5]] : way === 'secretly' ? [['How careful they are', (t.free.trait(p, 1) - 0.5) * 0.7]] : [['How well they talk to people', (this.charm(p) - 0.45) * 0.6]];
    const all: [string, number][] = [...own, ...(p.energy < 0.5 ? [['They are tired', -0.1] as [string, number]] : []), ...(p.health < 0.5 ? [['They are ill or hurt', -0.1] as [string, number]] : []), ...more].filter(x => Math.abs(x[1]) >= 0.02) as [string, number][];
    const chance = clip(all.reduce((a, x) => a + x[1], base), 0.05, 0.95), x = this.roll(p, k); return { chance, result: x < chance * 0.35 ? 'great' : x < chance ? 'works' : x < chance + (1 - chance) * 0.6 ? 'fails' : 'backfires', factors: all.map(([what, by]) => ({ what, by })) };
  }

  /* ------------------------------------------------ someone stands in the way */
  /** True if whoever watches over someone stops an attack on them. */
  shielded(p: Resident, q: Resident, kind: Act['kind']): boolean {
    const t = this.t, g = this.guards.find(g => g.to === q.id && g.by !== p.id && this.person(g.by).place === q.place && !this.person(g.by).jailed && this.person(g.by).alive && this.person(g.by).here); if (!g) return false;
    const by = this.person(g.by), w = this.weigh(by, 'force', 40 + q.id, 0.6, [[`${p.name} is ${this.power(p) > 0.55 ? 'strong' : 'weak'}`, (0.5 - this.power(p)) * 0.6]]), effects: string[] = [], what = kind === 'steal' ? 'stealing from' : kind === 'threaten' ? 'robbing' : 'hurting';
    const e = t.event('deed', good(w.result) ? `${by.name} stopped ${p.name} from ${what} ${q.name}` : `${by.name} tried to stop ${p.name} from ${what} ${q.name}, but could not`, by, { to: q.id, why: ' ', effect: good(w.result) ? 'gained' : 'hurt' });
    this.like(p, by, -3, effects); this.like(q, by, 2, effects); if (!good(w.result)) this.hurt(by, 0.1, effects); else { p.place = 'home'; effects.push(`${p.name} left`); }
    t.tell(q, `${e.text}.`, 8, e.id); t.tell(p, `${e.text}.`, 7, e.id); t.tell(by, `${e.text}.`, 6, e.id); t.memorise(q, good(w.result) ? `${by.name} protected me from ${p.name}` : `${by.name} tried to protect me`, 8); t.witness(by, `You see that ${e.text}.`, 6, e.id, q);
    this.keep({ event: e.id, who: by.id, aim: 'protect', way: 'force', target: q.id, ...w, effects }); return good(w.result);
  }

  /* ------------------------------------------------ the changes, each written down as it is made */
  private like(a: Resident, b: Resident, n: number, out: string[]): void { if (a === b) return; const was = a.ties.get(b.id) ?? 0, now = clip(was + n, -10, 10); a.ties.set(b.id, now); if (now !== was) out.push(`${a.name} ${n > 0 ? 'trusts' : 'trusts'} ${b.name} ${n > 0 ? 'more' : 'less'}`); }
  private hurt(p: Resident, n: number, out: string[]): void { p.health = Math.max(0.05, p.health - n); out.push(`${p.name} is hurt`); }
  private heal(p: Resident, n: number, out: string[]): void { const was = p.health; p.health = Math.min(1, p.health + n); if (p.health > was) out.push(`${p.name} is healthier`); }
  private pay(a: Resident, b: Resident, n: number, out: string[]): void { a.money -= n; b.money += n; if (n > 0) out.push(`${crowns(n)} went from ${a.name} to ${b.name}`); }
  private keep(o: Outcome): void { this.outcomes.push(o); if (this.outcomes.length > 300) this.outcomes.shift(); }
  /** Whom they mean: the one they named, or else someone nearby whom they wrote about. */
  private meant(p: Resident, q: Resident | undefined, detail: string): Resident[] {
    const near = this.t.around(p), said = near.filter(x => new RegExp(`\\b${x.name}\\b`, 'i').test(detail)); return [...new Set([...(q && q !== p ? [q] : []), ...said])];
  }

  /** Someone tries something that has no action of its own. */
  act(p: Resident, a: Act, target: Resident | undefined, detail: string): boolean {
    const t = this.t, aim = a.aim ?? 'none', all = this.meant(p, target, detail), q = all[0], here = !!q && q.place === p.place; if (aim === 'none' || p.jailed || p.place === 'jail') return false;
    const guess: Partial<Record<Aim, Way>> = { protect: 'force', heal: 'skill', teach: 'skill', repair: 'skill', trick: 'secretly', find_out: 'secretly' }, way = a.way && a.way !== 'none' ? a.way : guess[aim] ?? 'words', fx: string[] = [], tie = q ? q.ties.get(p.id) ?? 0 : 0, bond: [string, number][] = q ? [[`${q.name} ${tie >= 0 ? 'likes them' : 'doesn’t like them'}`, clip(tie * 0.03, -0.25, 0.2)]] : [];
    const say = detail ? `: ${detail}` : '', cost = way === 'money' ? Math.floor(clip(a.amount, 0, Math.max(0, p.money))) : 0, gift: [string, number][] = cost ? [[`They offer ${crowns(cost)}`, Math.min(0.3, cost * 0.02)]] : [];
    const done = (w: Pick<Outcome, 'chance' | 'result' | 'factors'>, line: string, kind: 'deed' | 'crime' | 'scene' = 'deed', effect: 'hurt' | 'gained' | '' = '', to = q): TownEvent => { const e = t.event(kind, line, p, { ...(to ? { to: to.id } : {}), ...(effect ? { effect } : {}) }); this.keep({ event: e.id, who: p.id, aim, way, target: to?.id ?? -1, ...w, effects: fx }); return e; };
    const sure = { chance: 1, result: 'works' as const, factors: [] };
    switch (aim) {
      case 'protect': {
        const inDanger = this.dangers.filter(d => { const by = this.person(d.by), to = this.person(d.to); return by !== p && to !== p && !by.jailed && by.alive && by.here && by.place === p.place && to.place === p.place; }), d = inDanger.find(d => all.some(x => x.id === d.to)) ?? inDanger.find(d => all.some(x => x.id === d.by)); if (!q && !d) return false;
        if (!d) { if (!here || isChild(p)) return false; this.guards.push({ by: p.id, to: q!.id, until: t.turn + 3 }); fx.push(`${p.name} stands up for ${q!.name} for the rest of the day`); const e = done(sure, `${p.name} stays close to ${q!.name} to protect them${say}`, 'deed', 'gained'); this.like(q!, p, 1, fx); t.tell(q!, `${p.name} stays close to you, to protect you.`, 6, e.id); return true; }
        if (isChild(p)) return false; // children are kept out of fights
        const x = this.person(d.by), v = this.person(d.to), w = this.weigh(p, way, 1, 0.55, [[`${x.name} is ${this.power(x) > 0.5 ? 'strong' : 'weak'}`, (0.5 - this.power(x)) * 0.7], ...gift, [`${x.name} knows them`, clip((x.ties.get(p.id) ?? 0) * 0.03, -0.15, 0.2)]]);
        const e = done(w, w.result === 'great' ? `${p.name} stood between ${x.name} and ${v.name}, and ${x.name} left` : w.result === 'works' ? `${p.name} stopped ${x.name} from hurting ${v.name}` : w.result === 'fails' ? `${p.name} tried to protect ${v.name}, but ${x.name} pushed them away` : `${p.name} tried to protect ${v.name}, but it made the fight worse`, 'deed', good(w.result) ? 'gained' : 'hurt', v);
        if (good(w.result)) { this.dangers = this.dangers.filter(o => o.by !== x.id); if (t.free.stop(x.id)) fx.push(`${x.name} gave up the threat`); if (cost) this.pay(p, x, cost, fx); x.place = 'home'; fx.push(`${x.name} left`); this.like(v, p, 3, fx); this.like(x, p, -2, fx); if (w.result === 'works' && way === 'force' && this.roll(p, 2) < 0.4) this.hurt(p, 0.08, fx); }
        else { if (way === 'force' || w.result === 'backfires') this.hurt(p, 0.1, fx); this.like(x, p, -2, fx); this.like(v, p, 1, fx); if (w.result === 'backfires') { this.hurt(v, 0.08, fx); this.danger(x, p, e.id); fx.push(`${x.name} is now angry at ${p.name} too`); } }
        t.tell(v, `${e.text}.`, 9, e.id); t.tell(x, `${e.text}.`, 8, e.id); t.memorise(v, good(w.result) ? `${p.name} protected me from ${x.name}` : `${p.name} tried to protect me from ${x.name}`, 8); t.memorise(p, e.text.replace(p.name + ' ', 'I '), 7); for (const z of t.around(p).slice(0, 10)) if (z !== v && z !== x) { t.tell(z, `You see it: ${e.text}.`, 6, e.id); if (good(w.result) && this.roll(z, 3) < 0.5) this.like(z, p, 1, fx); } return true;
      }
      case 'calm': {
        if (!q || !here) return false; const foe = all[1] ?? this.dangers.filter(d => d.by === q.id || d.to === q.id).map(d => this.person(d.by === q.id ? d.to : d.by))[0], w = this.weigh(p, way === 'force' ? 'words' : way, 4, 0.55, [...bond, ...gift, [`${q.name} ${t.free.trait(q, 2) > 0.5 ? 'gets angry fast' : 'is mostly calm'}`, (0.5 - t.free.trait(q, 2)) * 0.6]]);
        const e = done(w, good(w.result) ? `${p.name} calmed ${q.name} down${say}` : w.result === 'fails' ? `${p.name} tried to calm ${q.name}, but it didn’t help` : `${p.name} tried to calm ${q.name}, but made them angrier`, 'deed', good(w.result) ? 'gained' : 'hurt');
        if (good(w.result)) { q.feeling = 'calm'; if (cost) this.pay(p, q, cost, fx); this.dangers = this.dangers.filter(d => d.by !== q.id); if (t.free.stop(q.id)) fx.push(`${q.name} gave up the threat`); this.like(q, p, 1, fx); if (foe) { this.like(q, foe, 2, fx); this.like(foe, q, w.result === 'great' ? 2 : 1, fx); } }
        else if (w.result === 'backfires') { q.feeling = 'angry'; this.like(q, p, -2, fx); if (t.free.trait(q, 2) > 0.55 && !isChild(p) && !isChild(q)) { this.hurt(p, 0.08, fx); this.danger(q, p, e.id); } }
        t.tell(q, `${p.name} tries to calm you down${say}`, good(w.result) ? 6 : 7, e.id); if (foe) t.tell(foe, `${e.text}.`, 6, e.id); return true;
      }
      case 'comfort': {
        if (!q) return false; const w = this.weigh(p, way === 'force' ? 'words' : way, 5, 0.65, [...bond, ...gift]), e = done(w, good(w.result) ? `${p.name} comforted ${q.name}${say}` : `${p.name} tried to comfort ${q.name}, but it didn’t help`, 'deed', good(w.result) ? 'gained' : '');
        if (good(w.result)) { if (cost) this.pay(p, q, cost, fx); q.energy = Math.min(1, q.energy + 0.15); fx.push(`${q.name} has more strength`); if (q.grief) { q.grief.until -= w.result === 'great' ? 3 : 2; fx.push(`${q.name}’s grief gets lighter`); } if (['sad', 'afraid', 'ashamed', 'worried'].includes(q.feeling)) q.feeling = 'hopeful'; this.like(q, p, 2, fx); this.like(p, q, 1, fx); } else if (w.result === 'backfires') this.like(q, p, -1, fx);
        t.tell(q, `${p.name} tries to comfort you${say}`, 6, e.id); return true;
      }
      case 'heal': {
        if (!q || !here) return false; const trained = p.job === 'doctor' || p.job === 'nurse', w = this.weigh(p, 'skill', 6, trained ? 0.8 : 0.35, [['They work at the clinic', trained ? 0.1 : 0]]), e = done(w, good(w.result) ? `${p.name} treated ${q.name}, who feels better` : w.result === 'fails' ? `${p.name} tried to treat ${q.name}, but it didn’t help` : `${p.name} treated ${q.name} the wrong way, and it got worse`, 'deed', good(w.result) ? 'gained' : 'hurt');
        if (good(w.result)) { this.heal(q, w.result === 'great' ? 0.25 : 0.12, fx); this.like(q, p, 2, fx); } else if (w.result === 'backfires') { this.hurt(q, 0.06, fx); this.like(q, p, -2, fx); } t.tell(q, `${e.text}.`, 6, e.id); return true;
      }
      case 'persuade': {
        if (!q || !detail) return false; const w = this.weigh(p, way === 'force' ? 'words' : way, 7, 0.45, [...bond, ...gift, [`${q.name} thinks before acting`, (0.5 - t.free.trait(q, 1)) * 0.3]]), e = done(w, good(w.result) ? `${p.name} made ${q.name} think again${say}` : `${p.name} tried to persuade ${q.name}, without success${say}`);
        // What they believe stays their own business. Good words only make sure that they remember them.
        if (good(w.result)) { if (cost) this.pay(p, q, cost, fx); t.memorise(q, `${p.name} convinced me: ${detail}`, w.result === 'great' ? 9 : 7); fx.push(`${q.name} will remember these words`); t.tell(q, `${p.name} says something that makes you think: ${detail}`, 8, e.id); this.like(q, p, 1, fx); } else { t.tell(q, `${p.name} wants to change your mind: ${detail}. You don’t believe it.`, 5, e.id); if (w.result === 'backfires') this.like(q, p, -2, fx); } return true;
      }
      case 'trick': {
        if (!q || !here || isChild(q) || isChild(p) || q.money < 2) return false; const n = Math.max(1, Math.floor(Math.min(a.amount > 0 ? a.amount : 10, 60, q.money * 0.5))), w = this.weigh(p, 'secretly', 8, 0.4, [...bond, ['How well they talk to people', (this.charm(p) - 0.45) * 0.4], [`${q.name} ${t.free.trait(q, 1) > 0.5 ? 'is careful' : 'is not careful'}`, (0.5 - t.free.trait(q, 1)) * 0.6]]);
        const e = done(w, good(w.result) ? `${p.name} tricked ${q.name} and got ${crowns(n)}${w.result === 'great' ? '. Nobody noticed' : ''}` : `${p.name} tried to trick ${q.name} out of ${crowns(n)}, but was caught`, 'crime', 'hurt');
        if (good(w.result)) { this.pay(q, p, n, fx); t.memorise(p, `Tricked ${q.name} out of ${crowns(n)}`, 7); } if (w.result !== 'great') { t.tell(q, good(w.result) ? `You gave ${p.name} ${crowns(n)}. Now you see that it was a trick.` : `${p.name} tried to trick you to get ${crowns(n)}.`, 9, e.id); t.memorise(q, `${p.name} tried to cheat me`, 8); this.like(q, p, -5, fx); }
        if (w.result === 'backfires') { const saw = t.witness(p, `You see that ${p.name} tried to trick ${q.name}.`, 7, e.id, q); if (saw) for (const z of t.around(p)) if (this.knows(z, e)) this.like(z, p, -1, fx); } return true;
      }
      case 'shame': case 'accuse': {
        if (!q || !here || isChild(q)) return false; const crimes = t.events.filter(c => c.kind === 'crime' && c.who === q.id && t.day - c.day < 40), proof = aim === 'accuse' ? crimes.findLast(c => this.knows(p, c)) : undefined, near = t.around(p).filter(z => z !== q && z.age >= 6 && !z.jailed).slice(0, 10);
        const w = this.weigh(p, 'words', 9, aim === 'accuse' ? 0.3 : 0.4, [...(aim === 'accuse' ? [[proof ? 'They really know something' : 'They have no proof', proof ? 0.35 : -0.05] as [string, number]] : []), [`People ${this.charm(q) > 0.45 ? 'like' : 'don’t like'} ${q.name}`, (0.45 - this.charm(q)) * 0.6]]);
        const e = done(w, aim === 'accuse' ? (good(w.result) ? `${p.name} accused ${q.name} in front of others, and people believed it${proof ? `: ${proof.text}` : say}` : `${p.name} accused ${q.name}, but nobody believed it${say}`) : good(w.result) ? `${p.name} shamed ${q.name} in front of others${say}` : `${p.name} tried to shame ${q.name}, but people found it cruel${say}`, 'scene', 'hurt');
        this.like(q, p, -4, fx); if (good(w.result)) { q.feeling = 'ashamed'; for (const z of near) { this.like(z, q, w.result === 'great' ? -2 : -1, fx); t.tell(z, `${p.name} says in front of everyone: ${proof?.text ?? detail}.`, 7, proof?.id ?? e.id); } if (proof) { fx.push(`${near.length} people now know what ${q.name} did`); for (const c of t.residents) if (c.job === 'police' && c !== q && !c.jailed) t.tell(c, `${p.name} accuses ${q.name}: ${proof.text}. You can arrest ${q.name}.`, 9, proof.id); } }
        else for (const z of near) { if (w.result === 'backfires' || this.roll(z, 11) < 0.4) this.like(z, p, -1, fx); t.tell(z, `${e.text}.`, 5, e.id); } t.tell(q, `${e.text}.`, 9, e.id); t.memorise(q, `${p.name} ${aim === 'accuse' ? 'accused' : 'shamed'} me in front of others`, 8); return true;
      }
      case 'find_out': {
        const open = t.events.filter(c => c.kind === 'crime' && c.who !== p.id && c.who >= 0 && t.day - c.day < 20 && !this.knows(p, c)), c = open.findLast(c => c.to === p.id) ?? open.findLast(c => q && (c.who === q.id || c.to === q.id)) ?? open.at(-1), w = this.weigh(p, way === 'force' ? 'words' : way, 12, 0.35, [['Police know how to do this', p.job === 'police' ? 0.2 : 0], [c ? 'There is something to find' : 'There is nothing to find', c ? 0.1 : -0.2], [`${c ? t.day - c.day : 0} days have passed`, c ? -0.015 * (t.day - c.day) : 0]]);
        if (!c || !good(w.result)) { const e = done(w, `${p.name} asked around, but found nothing out${say}`); t.tell(p, 'You asked around, but found nothing out.', 5, e.id); if (c && w.result === 'backfires') { const x = this.person(c.who); if (x.alive && x.here) { t.tell(x, `${p.name} is asking questions about what you did.`, 8, e.id); fx.push('The one who did it now knows about the questions'); } } return true; }
        const x = this.person(c.who); fx.push(`${p.name} now knows who did it`); const e = done(w, `${p.name} found out what really happened: ${c.text}`, 'deed', '', x); this.learn(c.id, p.id); t.tell(p, `You found it out: ${c.text}.`, 9, e.id); t.memorise(p, `I found out: ${c.text}`, 9); this.like(p, x, -3, fx); return true;
      }
      case 'teach': {
        if (!q || q.age < 6) return false; const w = this.weigh(p, 'skill', 13, 0.6, [...bond, ['They work as a teacher', p.job === 'teacher' ? 0.2 : 0], [`${q.name} knows as much as they do`, q.school >= p.school ? -0.4 : 0]]), e = done(w, good(w.result) ? `${p.name} taught ${q.name} something${say}` : `${p.name} tried to teach ${q.name}, but it was too hard`, 'deed', good(w.result) ? 'gained' : '');
        if (good(w.result)) { q.school = Math.min(1, q.school + (w.result === 'great' ? 0.05 : 0.03)); fx.push(`${q.name} has learned something`); this.like(q, p, 1, fx); } p.energy = Math.max(0, p.energy - 0.04); t.tell(q, `${e.text}.`, 5, e.id); return true;
      }
      case 'repair': {
        const place = [...t.free.broken].find(([k, d]) => d >= t.day && (BREAKABLE[k]?.test(a.target + ' ' + detail) ?? false))?.[0] ?? [...t.free.broken].find(([, d]) => d >= t.day)?.[0]; if (!place) return false; const spent = Math.min(10, Math.floor(p.money)), w = this.weigh(p, 'skill', 14, 0.5, [['They work as a builder', p.job === 'builder' ? 0.3 : 0], [spent >= 5 ? 'They pay for wood and nails' : 'They can’t pay for wood and nails', spent >= 5 ? 0.15 : -0.1]]);
        p.money -= spent; t.works += spent; p.energy = Math.max(0, p.energy - 0.1); fx.push(`${p.name} spent ${crowns(spent)}`); const e = done(w, good(w.result) ? `${p.name} repaired ${SPOT[place]}, and it is open again` : `${p.name} tried to repair ${SPOT[place]}, but it is still broken`, 'scene', good(w.result) ? 'gained' : '');
        if (good(w.result)) { t.free.broken.delete(place); fx.push(`${SPOT[place]} is open again`); for (const z of t.residents) if (z !== p && z.age >= 6) t.tell(z, `${e.text}.`, 4, e.id); for (const z of t.around(p).slice(0, 8)) this.like(z, p, 1, fx); t.memorise(p, `I repaired ${SPOT[place]}`, 8); } return true;
      }
      case 'work_on_goal': return t.self.work(p, detail, () => this.weigh(p, way, 15, 0.6, [['They act before they think', (0.5 - t.free.trait(p, 1)) * -0.2]]), (w, line, effects) => { fx.push(...effects); return done(w, line, 'deed', '', undefined); });
      default: return false; // an aim of a deal or a group
    }
  }
}

/** What someone clearly wants, in their own words, when they left the aim empty. In order: the first that fits counts. */
const MEANT: [Aim, RegExp][] = [
  ['heal', /\b(wounds?|bruises?|bandage|bleed\w*|medicine|treat (him|her|them|his|their)|heal)\b/i], ['repair', /\b(repair|mend|fix) |\bbroken (things|window|door|bench|wall)/i], ['teach', /\bteach|\bshow \S+ how\b/i],
  ['protect', /\bprotect|\bguard\b|stand (between|beside|in front)|\b(push|pull|shove) .*(away|back|off)\b|\bstop \S+ from\b|\bkeep \S+ safe|\bwalk beside\b/i], ['calm', /\bcalm|\b(tell|ask) .*\bto stop\b|\bstop (fighting|shouting|arguing)|\bmake peace\b/i],
  ['comfort', /\bcomfort|\bhug\b|\bhold \S+ hand|\bsit (with|beside|next to)|\blisten to\b|\bgive \S+ .*(water|food|bread|soup|tea)|\bcheer .* up\b|\b(help|lift|pull) .*\bup\b/i], ['accuse', /\baccus|\bcall \S+ a (thief|liar|killer)/i], ['find_out', /\bfind out|\binvestigat|\blook for (clues|the thief)|\bask (around|who)\b/i],
  ['shame', /\bshame|\bmock|\binsult|\bmake fun of|\blaugh at\b/i], ['persuade', /\bpersuade|\bconvince|\btell \S+ (that|why|to)\b|\bask \S+ to\b/i]];
/** Fill in the aim. This happens before a decision is written down, so what was decided earlier stays as it was. */
export function meaning<T extends Decision>(d: T): T {
  return { ...d, actions: d.actions.map(a => { if ((a.kind !== 'other' && a.kind !== 'help') || a.aim !== 'none') return a; const aim = MEANT.find(([, r]) => r.test(a.detail))?.[0]; return aim && (a.kind === 'other' || ['heal', 'protect', 'calm'].includes(aim)) ? { ...a, aim } : a; }) };
}
