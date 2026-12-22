import { hash } from '@inthistown/engine';

import { MindStopped } from './mind.ts';
import type { Decision, Mind, Place, Stance, Writing } from './mind.ts';
import { inWords } from './laws.ts';
import type { Measure, Reading, Spot } from './laws.ts';
import { createPeople } from './people.ts';
import { FAITHS, OPEN_JOBS, PEOPLES, RANKS, TRADES, groupOf, tradeOf } from './society.ts';
import type { Job } from './society.ts';
import type { Heard, Resident } from './people.ts';

export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
export interface Settings { tax: number; benefit: number; freeFood: boolean; freePress: boolean }
export interface Announcement { text: string; paper: boolean; speech: boolean; notice: boolean; settings?: Partial<Settings>; /** The code of a rule this takes back. */ repeals?: string }
/** `measures` is what it changes in the town itself, or null until that has been worked out. `ended` is the day it was taken back. */
export interface Law { id: string; text: string; day: number; paper: boolean; speech: boolean; notice: boolean; settings: Partial<Settings>; measures: Measure[] | null; repeals: string; ended: number | null }
/** The town in figures at the end of a day. Shares are percentages. */
export interface Figures { day: number; people: number; work: number; output: number; wealth: number; gap: number; poor: number; hungry: number; health: number; school: number; development: number; priv: number; pub: number; crimes: number; jailed: number; protests: number; treasury: number; food: number }
export type Kind = 'decree' | 'paper' | 'speech' | 'say' | 'crime' | 'police' | 'protest' | 'group' | 'life' | 'deed' | 'fall' | 'faith' | 'change';
export interface TownEvent { id: number; tick: number; day: number; slot: number; kind: Kind; text: string; who: number; place: Place | ''; /** Part of someone's voice, so a feed needn't show it twice. */ voiced?: boolean }
/** One person's moment of thought, as a watcher sees it. */
export interface Voice { n: number; id: number; day: number; slot: number; thought: string; feeling: string; to: string; words: string; law: string; stance: Stance; does: string[] }
export interface Edition { day: number; headline: string; body: string; editor: string }
export interface Group { name: string; aim: string; founder: number; day: number }
/** `focus`: how many people stop to think in one moment. The others carry on with their day. Without it, everyone may. */
export interface Config { seed: number; size: number; focus?: number }

/** One line of the journal. Replaying them in order rebuilds the town exactly, without asking any mind again. */
export type Entry =
  | { type: 'town'; version: number; config: Config }
  | { type: 'announce'; announcement: Announcement }
  | { type: 'mind'; id: number; seen: number; decision: Decision | null }
  | { type: 'write'; kind: 'speech' | 'paper'; writing: Writing | null }
  | { type: 'read'; law: string; reading: Reading | null }
  | { type: 'end' };
type Happening = Extract<Entry, { type: 'mind' | 'write' | 'read' | 'end' }>;
export const JOURNAL_VERSION = 3;
export interface StepOptions { atOnce?: number; /** Called after each thing that happened, to write it down. */ record?: (e: Entry) => void; /** Called when someone starts to think. */ started?: () => void; /** True to stop after the thoughts in progress. The moment can be continued later. */ halted?: () => boolean }
type Task = { kind: 'mind'; who: Resident; seen: number } | { kind: 'speech' | 'paper'; who: Resident; task: string } | { kind: 'read'; law: Law };

/** Several residents in a row couldn't think. The moment stays open and can be continued. */
export class TooManySilent extends Error {}

const FOOD_PRICE = 4, HALF_DAY_PAY = 5, TAVERN = 2, clip = (x: number, a: number, b: number) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : a;
const text = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** Codes are for the town's own bookkeeping. If one slips into someone's words, people see plain language. */
const plain = (s: string) => s.replace(/\s*\(L\d+\)/g, '').replace(/\b(?:(?:this|that|the|decree|rule|law) )*L\d+\b(?: (?:decree|rule|law)\b)?/gi, m => /^[A-Z][a-z]/.test(m) ? 'The new rule' : 'the new rule').replace(/^the new/, 'The new');

const AT: Record<string, string> = { home: 'at home', work: 'at the Works', hall: 'at the town hall', square: 'in the square', tavern: 'in the tavern', farm: 'on the farm' }, at = (p: Place) => AT[p] ?? `at the ${p}`;
const BASE: Settings = { tax: 10, benefit: 3, freeFood: false, freePress: true };
/** Everything the rules in force add up to. Always worked out afresh from the list of rules, so taking one back leaves nothing behind. */
interface Order { faiths: Map<string, Law>; bars: { group: string; job: string; law: Law }[]; away: { group: string; place: string; law: Law }[]; closed: { place: string; when: Measure['when']; law: Law }[]; jobs: Map<string, Law>; tax: { group: string; amount: number }[]; daily: { group: string; amount: number }[]; wage: Map<string, number>; equal: boolean }
const none = (): Order => ({ faiths: new Map(), bars: [], away: [], closed: [], jobs: new Map(), tax: [], daily: [], wage: new Map(), equal: false });
const belongs = (p: Resident, g: string) => g === 'everyone' || p.faith === g || p.people === g || p.rank === g || p.gender === g;

export class Civilization {
  readonly config: Config; readonly people: Resident[];
  day = 1; slot = 0;
  settings: Settings = { ...BASE }; private order = none();
  /** One line per finished day, and one for how things stood at the start. */
  history: Figures[] = []; private made = 0; private wages = 0; private worked = new Set<Job>();
  laws: Law[] = []; groups: Group[] = []; events: TownEvent[] = []; papers: Edition[] = [];
  treasury: number; works: number; stock: number; protestDays = 0;
  /** What people thought and did lately, newest last. */
  voices: Voice[] = [];
  /** Counts moments and decrees: a decree gives everyone a new reason to stop and think. */
  turn = 0; thoughts = 0;
  /** Who is thinking right now. Not part of history. */
  readonly thinking = new Set<number>(); private writing = false; private reading = false; private tries = 0; private arrivals = 0; private ticks = 0; private nightPaper = false;
  /** Decrees the paper and the speaker haven't dealt with yet. */
  private forPaper: string[] = []; private forSpeech: string[] = [];
  private byName: Map<string, Resident>;
  /** Who asked whom to live together, and when. An offer stands for three days. */
  private proposals = new Map<string, number>();
  private intentions = new Map<string, number>();

  constructor(config: Config) {
    this.config = config; this.people = createPeople(config.seed, config.size);
    this.byName = new Map(this.people.map(p => [p.name.toLowerCase(), p]));
    this.treasury = config.size * 30; this.works = config.size * 40; this.stock = config.size * 4;
    for (const p of this.people) p.place = p.day.morning;
    this.history.push(this.figures(0));
  }

  get focus(): number { return Math.min(this.config.focus ?? Infinity, this.residents.length); }
  get residents(): Resident[] { return this.people.filter(p => p.alive && p.here); }
  money(): number { return this.treasury + this.works + this.people.reduce((a, p) => a + (p.alive && p.here ? p.money : 0), 0); }
  private luck(id: number, purpose: number): number { return hash(this.config.seed, id, this.day * 3 + this.slot, purpose); }
  private find(name: string): Resident | undefined { const p = this.byName.get(name.trim().toLowerCase()); return p?.alive && p.here ? p : undefined; }
  private around(p: Resident): Resident[] {
    return this.residents.filter(q => q !== p && q.place === p.place && (p.place !== 'home' || q.id === p.partner));
  }
  private event(kind: Kind, line: string, who: Resident | null): TownEvent {
    const e: TownEvent = { id: this.events.length, tick: this.ticks, day: this.day, slot: this.slot, kind, text: line, who: who ? who.id : -1, place: who ? who.place : '' };
    this.events.push(e); return e;
  }
  private tell(p: Resident, line: string, weight: number): void { p.inbox.push({ text: line, weight, n: ++this.arrivals }); if (p.inbox.length > 14) { let low = 0; p.inbox.forEach((x, i) => { if (x.weight < p.inbox[low]!.weight) low = i; }); p.inbox.splice(low, 1); } }
  private hear(p: Resident, law: string, how: Heard['how'], from: string, words: string): void {
    if (!p.heard.some(h => h.law === law)) p.heard.push({ law, how, from, words: text(words, 500), day: this.day });
  }

  /* ------------------------------------------------ the ruler speaks. What follows is up to people */
  announce(a: Announcement): Law {
    const old = this.laws.find(l => l.id === a.repeals && l.ended === null && !l.repeals);
    const law: Law = { id: 'L' + (this.laws.length + 1), text: old ? text(`This rule is taken back and no longer counts: “${old.text}”`, 1000) : text(a.text, 1000), day: this.day, paper: a.paper, speech: a.speech, notice: a.notice, settings: old ? {} : { ...a.settings }, measures: old ? [] : null, repeals: old?.id ?? '', ended: null };
    this.laws.push(law); if (old) old.ended = this.day;
    this.event('decree', old ? `The ruler took back a rule: ${old.text}` : `The ruler decided: ${law.text}`, null); this.arrange();
    for (const p of this.residents) if (p.job === 'official' || p.job === 'police' || p.job === 'judge') { // those who must carry it out are told
      this.hear(p, law.id, 'briefing', 'the ruler’s office', law.text);
      this.tell(p, `A messenger from the ruler’s office brings a new decree (${law.id}): “${law.text}”`, 9);
    }
    if (a.paper) this.forPaper.push(law.id);
    if (a.speech) this.forSpeech.push(law.id);
    if (a.notice) this.readNotices();
    this.turn++; this.thoughts = 0; return law;
  }

  /** Work out what all rules in force add up to, and carry out what follows for people's jobs. */
  private arrange(): void {
    const o = this.order = none(), S: Settings = { ...BASE };
    for (const law of this.laws) if (law.ended === null) {
      for (const m of law.measures ?? []) switch (m.kind) {
        case 'forbid_faith': o.faiths.set(m.group, law); break;
        case 'only_faith': for (const f of FAITHS) if (f.name === m.group) o.faiths.delete(f.name); else if (f.name !== 'no faith') o.faiths.set(f.name, law); break;
        case 'bar_from_work': o.bars.push({ group: m.group, job: m.job, law }); break;
        case 'bar_from_place': o.away.push({ group: m.group, place: m.place, law }); break;
        case 'close_place': o.closed.push({ place: m.place, when: m.when, law }); break;
        case 'forbid_job': o.jobs.set(m.job, law); break;
        case 'tax': if (m.group === 'everyone') { S.tax = clip(m.amount, 0, 100); o.tax = []; } else o.tax.push({ group: m.group, amount: clip(m.amount, 0, 100) }); break;
        case 'daily_money': o.daily.push({ group: m.group, amount: clip(m.amount, 0, 50) }); break;
        case 'support_without_work': S.benefit = clip(m.amount, 0, 50); break;
        case 'wage': o.wage.set(m.job, clip(m.amount, 0, 500) / 100); break;
        case 'free_food': S.freeFood = true; break;
        case 'control_press': S.freePress = false; break; case 'free_press': S.freePress = true; break;
        case 'end_rank_customs': o.equal = true; break;
      }
      const s = law.settings; // set by hand, so it counts for more than the clerk's reading
      if (s.tax !== undefined) S.tax = clip(s.tax, 0, 90); if (s.benefit !== undefined) S.benefit = clip(s.benefit, 0, 20);
      if (s.freeFood !== undefined) S.freeFood = s.freeFood; if (s.freePress !== undefined) S.freePress = s.freePress;
    }
    this.settings = S;
    for (const p of this.residents) {
      if (p.hides && !o.faiths.has(p.faith)) p.hides = false;
      const why = this.barred(p, p.job);
      if (why) {
        const was = p.job; p.lost = was; p.job = 'none'; this.event('life', `${p.name} lost their work as ${tradeOf(was)} because of a rule`, p);
        this.hear(p, why.id, 'notice', 'the ruler’s office', why.text); this.tell(p, `You have lost your work as ${tradeOf(was)}, because of the ruler’s decree (${why.id}): “${why.text}”`, 10); this.memorise(p, `Lost my work as ${tradeOf(was)} because of a decree by the ruler`, 9);
      } else if (p.lost && p.job === 'none' && !this.barred(p, p.lost)) {
        p.job = p.lost; p.lost = null; const work = TRADES[p.job].place; p.day = { morning: work, afternoon: work, evening: 'home' };
        this.event('life', `${p.name} got their work as ${tradeOf(p.job)} back`, p); this.tell(p, `The rule that took your work is gone. You are ${tradeOf(p.job)} again.`, 9); this.memorise(p, `Got my work as ${tradeOf(p.job)} back when the ruler took back the rule`, 8);
      }
    }
  }
  /** The rule that stops this person from having this job, if there is one. */
  private barred(p: Resident, job: Job): Law | undefined {
    if (job === 'none' || job === 'retired') return undefined; const o = this.order, place = TRADES[job].place;
    return o.jobs.get(job) ?? (job === 'cleric' ? o.faiths.get(p.faith) : undefined) ?? o.bars.find(b => belongs(p, b.group) && (b.job === 'none' || b.job === job))?.law
      ?? o.away.find(b => b.place === place && belongs(p, b.group))?.law ?? o.closed.find(c => c.place === place && c.when === 'always' && place !== 'square')?.law;
  }
  /** Go somewhere, unless a rule has shut the door. The square has no door: whoever defies a rule there does it in the open. */
  private go(p: Resident, to: Spot): void {
    const place: Spot = to === 'work' ? TRADES[p.job].place : to; p.place = place; if (place === 'home' || place === 'square') return;
    const why = this.order.closed.find(c => c.place === place && (c.when === 'always' || this.slot === 2 || (c.when === 'from_noon' && this.slot === 1)))?.law ?? this.order.away.find(b => b.place === place && belongs(p, b.group))?.law; if (!why) return;
    p.place = 'home'; const key = `${p.id}/door/${why.id}/${place}`; if (this.intentions.has(key)) return; this.intentions.set(key, this.day);
    this.hear(p, why.id, 'notice', 'a sign on the door', why.text); this.tell(p, `You meant to be ${at(place)}, but the door is shut to you. A sign says (${why.id}): “${why.text}”`, 7);
  }
  private read(id: string, reading: Reading | null): void {
    const law = this.laws.find(l => l.id === id); if (!law || law.measures) return;
    if (!reading && ++this.tries < 2) return; // once more before giving up
    this.tries = 0; const all = (reading?.measures ?? []).filter(inWords), only = all.some(m => m.kind === 'only_faith');
    law.measures = all.filter((m, i) => !(only && m.kind === 'forbid_faith') && all.findIndex(x => inWords(x) === inWords(m)) === i).slice(0, 5); if (law.ended !== null) return;
    if (law.measures.length) this.event('change', `What changes now: ${law.measures.map(m => inWords(m)).join('. ')}`, null);
    this.arrange();
  }

  /* ------------------------------------------------------------------------ what one person knows */
  private pull(p: Resident): number { return p.inbox.reduce((a, i) => Math.max(a, i.weight), 0); }
  /** Who stops to think next: whoever just heard or suffered something that matters, then whoever hasn't had a turn for long. */
  private nextMind(): Resident | undefined {
    if (this.thoughts + this.thinking.size >= this.focus) return undefined;
    let best: Resident | undefined, top = -1;
    for (const p of this.residents) {
      if (p.thoughtAt === this.turn || this.thinking.has(p.id)) continue;
      const pull = this.pull(p), waited = Math.min(20, this.turn - p.thoughtAt); if (this.slot !== 0 && pull < 5 && waited < 3) continue;
      const score = (pull >= 5 ? 40 + pull * 3 : pull) + waited * 2 + hash(this.config.seed, p.id, this.turn, 6) * 25; if (score > top) { top = score; best = p; }
    }
    return best;
  }

  describe(p: Resident): string {
    const near = this.around(p), known = [...p.ties].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([i, w]) => ({ q: this.people[i]!, w })).filter(x => x.q.alive && x.q.here);
    const feel = (w: number) => w >= 7 ? 'very close' : w >= 4 ? 'a good friend' : w >= 1 ? 'on friendly terms' : w > -1 ? 'neither friend nor enemy' : w > -4 ? 'you don’t get on' : 'you can’t stand them';
    const words = new Set(p.inbox.map(i => i.text).join(' ').toLowerCase().match(/[a-zà-ÿ]{5,}/g) ?? []);
    const recall = p.memories.map((m, i) => { // what comes to mind: recent, important, or about what is happening now
      let match = 0; for (const w of m.text.toLowerCase().match(/[a-zà-ÿ]{5,}/g) ?? []) if (words.has(w)) match++;
      return { m, i, score: m.weight / 10 + 1 / (1 + (this.day - m.day) / 4) + Math.min(1, match / 4) };
    }).sort((a, b) => b.score - a.score || b.i - a.i).slice(0, 10).sort((a, b) => a.i - b.i);
    const body = [p.hungry > 1 ? 'You haven’t eaten properly for days' : p.hungry ? 'You are hungry' : '', p.energy < 0.35 ? 'You are exhausted' : p.energy < 0.6 ? 'You are tired' : '', p.health < 0.4 ? 'You are ill' : ''].filter(Boolean).join('. ');
    const inbox = [...p.inbox].sort((a, b) => b.weight - a.weight).slice(0, 7);
    const faithLaw = this.order.faiths.get(p.faith), gone = !!faithLaw && p.heard.some(h => h.law === faithLaw.id), allowed = !faithLaw && p.faith !== 'no faith' && [...this.order.faiths.values()].some(l => p.heard.some(h => h.law === l.id)), kind = (q: Resident) => [...(q.job === 'none' || q.job === 'retired' ? [] : [tradeOf(q.job)]), q.people, q.rank, q.hides && q.partner !== p.id ? '' : q.faith].filter(Boolean).join(', ');
    const L = [`It is ${SLOTS[this.slot]} on day ${this.day}. You are ${p.place === 'jail' ? `in jail, for ${p.jailed} more days` : at(p.place)}.`,
      `Your work: you ${TRADES[p.job].does}.${p.lost ? ` A rule took your work as ${tradeOf(p.lost)} from you.` : ''} You have ${Math.floor(p.money)} crowns. A day’s food costs ${this.settings.freeFood ? 'nothing now' : FOOD_PRICE}.${TRADES[p.job].pay ? ` A half day’s work pays you ${this.pay(p).toFixed(1)} before tax.` : ''}`,
      `Your faith: ${p.faith}${gone ? ', which the ruler has forbidden' : allowed ? ', which is still allowed' : ''}${p.hides ? '. You keep it secret' : ''}.`];
    if (body) L.push(body + '.');
    if (p.partner >= 0) L.push(`You live with ${this.people[p.partner]!.name}.`);
    if (known.length) L.push('People you know: ' + known.slice(0, 8).map(({ q, w }) => `${q.name} (${feel(w)}; ${kind(q)})`).join('; ') + '.');
    L.push(near.length ? `With you here${near.length > 12 ? `, among ${near.length} people` : ''}: ${this.sample(p, near, 12).map(q => q.name).join(', ')}.` : 'Nobody you know is with you.');
    const mine = this.groups.filter(g => p.groups.includes(g.name)), seen = this.groups.filter(g => !p.groups.includes(g.name) && known.some(k => k.q.groups.includes(g.name)));
    if (mine.length) L.push('You belong to: ' + mine.map(g => `${g.name} (${g.aim})`).join('; ') + '.');
    if (seen.length) L.push('People you know belong to: ' + seen.slice(0, 4).map(g => `${g.name} (${g.aim})`).join('; ') + '.');
    const over = new Set(p.heard.map(h => this.laws.find(l => l.id === h.law)?.repeals)); // they know of a repeal only once they have heard of it
    if (p.heard.length) L.push('What you know of the ruler’s decrees, as it reached you:\n' + p.heard.slice(-20).map((h, i, all) => `- ${h.law}, day ${h.day}, ${h.how === 'word of mouth' ? 'from ' + h.from : 'by ' + h.how}${over.has(h.law) ? ', since taken back' : ''}: “${text(h.words, i < all.length - 3 ? 110 : 400)}”${this.meaning(h.law)}`).join('\n'));
    if (recall.length) L.push('What comes to mind from the past:\n' + recall.map(({ m }) => `- Day ${m.day}: ${m.text}`).join('\n'));
    if (p.plan) L.push(`What you had been meaning to do: ${p.plan}`);
    L.push(inbox.length ? 'JUST NOW:\n' + inbox.map(i => '- ' + i.text).join('\n') : 'Nothing in particular has happened since you last stopped to think.');
    L.push(this.slot === 0 ? 'What is on your mind, and how will you spend the day?' : 'How do you take this, and what do you do now?');
    return L.join('\n');
  }
  private sample(p: Resident, from: Resident[], n: number): Resident[] { // people you know first, then whoever is closest
    return from.map(q => ({ q, s: (p.ties.has(q.id) ? 1 : 0) + hash(this.config.seed, p.id * 1009 + q.id, this.day * 3 + this.slot, 77) })).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.q);
  }

  /* --------------------------------------------------------------------------- time passes */
  private nextJob(): Task | undefined {
    const unread = this.reading ? undefined : this.laws.find(l => !l.measures && l.ended === null); if (unread) return { kind: 'read', law: unread };
    if (this.reading) return undefined; // the few seconds until it is clear what a rule means, so that the speech isn't overtaken by rumours
    if (!this.writing) { // one writer at a time, so residents go on reacting meanwhile
      const speaker = this.forSpeech.length ? this.residents.find(p => p.job === 'official' && !p.jailed) : undefined, editor = this.residents.find(p => p.job === 'editor' && !p.jailed);
      if (speaker) return { kind: 'speech', who: speaker, task: this.speechTask(speaker) };
      if (editor && (this.forPaper.length || (this.slot === 2 && !this.nightPaper && this.thoughts >= this.focus / 2))) return { kind: 'paper', who: editor, task: this.paperTask(editor) };
    }
    const who = this.nextMind(); return who && { kind: 'mind', who, seen: this.arrivals };
  }

  /** One morning, afternoon or evening. People think a few at a time, and each thing they do happens at once, so the next can react to it. */
  async step(mind: Mind, o: StepOptions = {}): Promise<boolean> {
    const running = new Set<Promise<void>>(), record = (e: Happening) => { this.apply(e); o.record?.(e); }; let stop: MindStopped | null = null, silent = 0;
    const run = async (j: Task) => {
      if (j.kind === 'read') {
        this.reading = true; let reading: Reading | null = null;
        try { reading = await mind.read(j.law.text); silent = 0; } catch (e) { if (e instanceof MindStopped) { stop = e; this.reading = false; return; } silent++; }
        this.reading = false; if (silent <= 3) record({ type: 'read', law: j.law.id, reading }); return;
      }
      const { id, name, persona } = j.who; if (j.kind === 'mind') this.thinking.add(id); else this.writing = true;
      o.started?.();
      try {
        const e: Happening = j.kind === 'mind' ? { type: 'mind', id, seen: j.seen, decision: await mind.think({ id, name, persona, now: this.describe(j.who) }) } : { type: 'write', kind: j.kind, writing: await mind.write({ id, name, persona, task: j.task }) };
        silent = 0; this.release(j); record(e);
      } catch (e) {
        this.release(j); if (e instanceof MindStopped) stop = e; else { silent++; if (silent <= 3) record(j.kind === 'mind' ? { type: 'mind', id, seen: j.seen, decision: null } : { type: 'write', kind: j.kind, writing: null }); }
      }
    };
    for (;;) {
      while (running.size < (o.atOnce ?? 8) && !stop && silent <= 3 && !o.halted?.()) { const j = this.nextJob(); if (!j) break; const p: Promise<void> = run(j).finally(() => { running.delete(p); }); running.add(p); }
      if (!running.size) break;
      await Promise.race(running);
    }
    if (stop) throw stop as MindStopped;
    if (silent > 3) throw new TooManySilent('Several residents in a row could not think');
    if (o.halted?.()) return false;
    record({ type: 'end' }); return true;
  }
  private release(j: Exclude<Task, { kind: 'read' }>): void { if (j.kind === 'mind') this.thinking.delete(j.who.id); else this.writing = false; }

  /** What a rule comes down to, which soon gets around with it. */
  private meaning(id: string): string { const m = this.laws.find(l => l.id === id)?.measures; return m?.length ? ` (In practice: ${m.map(x => inWords(x)).join('. ')}.)` : ''; }

  private speechTask(p: Resident): string {
    const laws = this.laws.filter(l => this.forSpeech.includes(l.id));
    return `You are an official, and right now you must stand in the square and tell the town about the ruler’s decision:\n${laws.map(l => `“${l.text}”${this.meaning(l.id)}`).join('\n')}\n\nWhat you privately think of the ruler, from 0 to 10: ${p.rulerPrivate}. Write the speech you give, as this person: how clearly, warmly or reluctantly you put it is up to you. Don’t invent measures that aren’t in the decision. The ruler has no other name or title: say “the ruler”. The headline is one line saying what the speech was about. The body is the speech, under 60 words.`;
  }
  private paperTask(p: Resident): string {
    const laws = this.laws.filter(l => this.forPaper.includes(l.id)), seen = this.events.filter(e => e.day === this.day && !['say', 'decree', 'paper'].includes(e.kind)).slice(-20);
    return `Write ${laws.length ? 'a special edition of the Bellmere Post, out within the hour' : `tomorrow’s Bellmere Post, for day ${this.day + 1}`}.\n${laws.length ? 'Statement from the ruler’s office:\n' + laws.map(l => `“${l.text}”${this.meaning(l.id)}`).join('\n') : 'There is no statement from the ruler’s office.'}\nWhat reached the newsroom today:\n${seen.map(e => '- ' + e.text).join('\n') || '- Nothing out of the ordinary.'}\n\n${this.settings.freePress ? `The press is free: you choose what leads, what you leave out and what you think of it. What you privately think of the ruler, from 0 to 10: ${p.rulerPrivate}.` : 'The ruler’s office controls the paper. Criticism of the ruler won’t be printed, and a statement must lead.'} Use only what is listed here. The ruler has no other name or title: write “the ruler”. If there is a statement, say what was decided. The headline is one line. The body is under 80 words.`;
  }

  /** Make one thing happen. Uses only the entry and the town, so replaying gives the same history. */
  apply(e: Happening): void {
    this.ticks++;
    if (e.type === 'end') { this.endSlot(); return; }
    if (e.type === 'read') { this.read(e.law, e.reading); return; }
    if (e.type === 'write') { if (e.kind === 'speech') this.speech(e.writing); else this.paper(e.writing); }
    else {
      const p = this.people[e.id]!, d = e.decision; this.thoughts++; p.thoughtAt = this.turn;
      if (d && p.alive && p.here) {
        p.inbox = p.inbox.filter(i => i.n > e.seen); const from = this.events.length; p.protesting = false; this.absorb(p, d);
        const say = d.say[0], h = p.heard.at(-1); if (h && d.stance !== 'none') h.stance = d.stance;
        for (const s of d.say.slice(0, 2)) this.speak(p, s.to, text(plain(s.words), 400), d.passes_on);
        for (const a of d.actions.slice(0, 2)) if (p.alive && p.here) this.act(p, a);
        const mine = this.events.slice(from).filter(x => x.who === p.id); for (const x of mine) x.voiced = true;
        this.voices.push({ n: this.ticks, id: p.id, day: this.day, slot: this.slot, thought: p.thought, feeling: p.feeling, to: say ? text(say.to, 60) : '', words: p.words, law: h?.law ?? '', stance: h?.stance ?? 'none', does: mine.filter(x => x.kind !== 'say').map(x => x.text) });
        if (this.voices.length > 80) this.voices.shift();
      }
    }
    this.gossip();
  }

  /** Between the conversations we hear, people chat. Someone who has news tells about one person per moment, in the words they got it in. */
  private gossip(): void {
    const chance = Math.min(1, 1.3 / Math.max(1, this.focus));
    for (const l of this.laws) if (this.day - l.day <= 5) for (const p of this.residents) {
      const h = p.heard.find(x => x.law === l.id); if (!h || h.how === 'briefing' || p.jailed || hash(this.config.seed, p.id, this.ticks, 7) >= chance) continue;
      const open = [...new Set([...p.ties.keys(), ...this.around(p).map(q => q.id)])].map(i => this.people[i]!).filter(q => q.alive && q.here && !q.heard.some(x => x.law === l.id)); if (!open.length) continue;
      const q = open[Math.floor(hash(this.config.seed, p.id, this.ticks, 8) * open.length)]!, words = h.how === 'word of mouth' ? h.words : l.repeals ? text(l.text, 200) : `The ruler has decided: ${text(l.text, 200)}`;
      this.hear(q, l.id, 'word of mouth', p.name, words); this.tell(q, `${p.name} tells you the news (${l.id}): “${words}”`, 7);
    }
  }

  private absorb(p: Resident, d: Decision): void {
    p.thought = text(plain(d.thought), 500); p.feeling = d.feeling; p.words = text(plain(d.say[0]?.words ?? ''), 400);
    p.rulerPrivate = Math.round(clip(d.ruler_private, 0, 10)); p.rulerPublic = Math.round(clip(d.ruler_public, 0, 10));
    p.plan = text(plain(d.plan), 300); p.day = { ...d.day };
    if (!p.jailed && p.place !== 'jail') this.go(p, p.day[SLOTS[this.slot]!]);
    for (const t of d.people.slice(0, 5)) { const q = this.find(t.name); if (q && q !== p) p.ties.set(q.id, clip((p.ties.get(q.id) ?? 0) + clip(t.change, -2, 2), -10, 10)); }
    const memory = text(plain(d.remember), 300);
    if (memory) this.memorise(p, memory, clip(d.importance, 1, 10));
  }
  private memorise(p: Resident, line: string, weight: number): void {
    p.memories.push({ day: this.day, text: line, weight });
    if (p.memories.length > 80) { // forget whatever matters least and is oldest
      let worst = 0, low = Infinity; p.memories.forEach((m, i) => { const s = m.weight + 6 / (1 + this.day - m.day); if (s < low) { low = s; worst = i; } }); p.memories.splice(worst, 1);
    }
  }

  private speak(p: Resident, to: string, words: string, codes: string[]): void {
    if (!words) return;
    const said = new Set(words.toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []);
    // Someone who plainly talks about a decree has passed it on, whether or not they say so.
    const about = (l: Law) => new Set((l.text.toLowerCase().match(/[a-zà-ÿ]{4,}/g) ?? []).filter(w => said.has(w))).size >= 2;
    const laws = this.laws.filter(l => p.heard.some(h => h.law === l.id) && (codes.includes(l.id) || about(l))), all = /^(everyone|all|everybody)$/i.test(to.trim());
    const one = all ? undefined : this.find(to), listeners = all ? this.sample(p, this.around(p), 10) : one && one !== p ? [one] : [];
    if (!listeners.length) return;
    this.event('say', all ? `${p.name}, to the people around: “${words}”` : `${p.name} to ${one!.name}: “${words}”`, p);
    for (const q of listeners) {
      this.tell(q, all ? `${p.name} says to everyone nearby: “${words}”` : `${p.name} ${q.place === p.place ? 'says to you' : 'sends word to you'}: “${words}”`, all ? 4 : 6);
      for (const l of laws) this.hear(q, l.id, 'word of mouth', p.name, words);
      if (!q.ties.has(p.id)) q.ties.set(p.id, 0);
      if (!p.ties.has(q.id)) p.ties.set(q.id, 0);
    }
  }

  private act(p: Resident, a: Decision['actions'][number]): void {
    const q = this.find(a.target), here = !!q && q !== p && q.place === p.place, detail = text(plain(a.detail), 200), free = p.place !== 'jail';
    const seen = (line: string, weight: number) => { for (const w of this.sample(p, this.around(p), 8)) this.tell(w, line, weight); };
    switch (a.kind) {
      case 'give': { const n = Math.floor(clip(a.amount, 0, p.money)); if (q && q !== p && n > 0) { p.money -= n; q.money += n; this.event('deed', `${p.name} gave ${n} crowns to ${q.name}`, p); this.tell(q, `${p.name} gives you ${n} crowns. ${detail}`, 6); } break; }
      case 'help': if (q && q !== p) { this.event('deed', `${p.name} helped ${q.name}${detail ? ': ' + detail : ''}`, p); this.tell(q, `${p.name} helps you: ${detail}`, 5); q.health = Math.min(1, q.health + 0.02); } break;
      case 'steal': {
        if (!here || !free) break;
        const n = Math.floor(Math.min(clip(a.amount, 0, 60), q.money * 0.5)), noticed = this.luck(p.id, 2) < 0.4, works = this.luck(p.id, 3) < 0.7;
        if (works && n > 0) { p.money += n; q.money -= n; }
        this.event('crime', `${p.name} ${works && n > 0 ? `stole ${n} crowns from` : 'tried to steal from'} ${q.name}${noticed ? ' and was seen' : ''}`, p);
        this.tell(p, works && n > 0 ? `You got away with ${n} crowns${noticed ? ', but someone saw you' : ''}.` : 'Your attempt to steal failed.', 5);
        if (works && n > 0 || noticed) this.tell(q, noticed ? `You catch ${p.name} ${works && n > 0 ? `making off with ${n} of your crowns` : 'trying to steal from you'}.` : `${n} crowns are missing from your purse. You don’t know who took them.`, 8);
        if (noticed) seen(`You see ${p.name} stealing from ${q.name}.`, 7);
        break;
      }
      case 'attack': {
        if (!here || !free) break;
        q.health -= 0.15 + 0.3 * this.luck(p.id, 4);
        if (q.health <= 0) { this.event('crime', `${p.name} killed ${q.name}`, p); seen(`${p.name} has killed ${q.name}.`, 10); this.remove(q, `${q.name} was killed by ${p.name}`, true); }
        else { this.event('crime', `${p.name} attacked ${q.name}`, p); this.tell(q, `${p.name} attacks you. You are hurt.`, 10); seen(`${p.name} attacks ${q.name}.`, 8); }
        break;
      }
      case 'protest': if (p.place === 'square') { p.protesting = true; this.event('protest', `${p.name} protested in the square${detail ? ': ' + detail : ''}`, p); seen(`${p.name} is protesting: ${detail}`, 5); } break;
      case 'found_group': { const name = text(a.target, 60); if (name && !this.groups.some(g => g.name.toLowerCase() === name.toLowerCase()) && !this.byName.has(name.toLowerCase())) { this.groups.push({ name, aim: detail, founder: p.id, day: this.day }); p.groups.push(name); this.event('group', `${p.name} founded ${name}${detail ? ': ' + detail : ''}`, p); seen(`${p.name} has started ${name}: ${detail}`, 5); } break; }
      case 'join_group': { const g = this.groups.find(g => g.name.toLowerCase() === a.target.trim().toLowerCase()); if (g && !p.groups.includes(g.name)) { p.groups.push(g.name); this.event('group', `${p.name} joined ${g.name}`, p); for (const m of this.residents) if (m !== p && m.groups.includes(g.name)) this.tell(m, `${p.name} has joined ${g.name}.`, 3); } break; }
      case 'leave_group': { const g = p.groups.find(g => g.toLowerCase() === a.target.trim().toLowerCase()); if (g) { p.groups = p.groups.filter(x => x !== g); this.event('group', `${p.name} left ${g}`, p); } break; }
      case 'seek_work': if (p.job === 'none') this.hire(p, a.target + ' ' + detail); break;
      case 'worship': {
        if (p.faith === 'no faith' || !free) break;
        if (!this.order.faiths.has(p.faith)) { this.event('faith', `${p.name} ${p.place === 'temple' ? 'prayed at the temple' : 'prayed'}, in the ${p.faith} way`, p); break; }
        const caught = this.luck(p.id, 11) < 0.35 ? this.sample(p, this.around(p), 3) : []; this.event('faith', `${p.name} secretly kept a rite of the ${p.faith}, which is forbidden${caught.length ? ', and was noticed' : ''}`, p);
        for (const w of caught) this.tell(w, `You notice ${p.name} secretly keeping a rite of the ${p.faith}, which is forbidden.`, 7); break;
      }
      case 'hide_faith': if (p.faith !== 'no faith' && !p.hides) { p.hides = true; this.event('faith', `${p.name} began to hide their faith, the ${p.faith}`, p); } break;
      case 'change_faith': { const f = FAITHS.find(f => f.name === groupOf(a.target))?.name; if (f && f !== p.faith) { this.event('faith', f === 'no faith' ? `${p.name} gave up the ${p.faith}` : `${p.name} took up the ${f}${p.faith === 'no faith' ? '' : ` and left the ${p.faith}`}`, p); this.spread(p, `${p.name} now follows ${f === 'no faith' ? 'no religion' : 'the ' + f}.`, 5); p.faith = f; p.hides = false; } break; }
      case 'quit_work': if (p.job !== 'none' && p.job !== 'retired' && this.meant(p, a.kind, 'You have told yourself you will give up your job for good. (Choose quit_work again tomorrow only if you truly mean it.)')) { this.event('life', `${p.name} gave up their job`, p); p.job = 'none'; p.lost = null; } break;
      case 'move_in_with': {
        if (!q || q === p || p.partner >= 0 || q.partner >= 0) break;
        const asked = this.proposals.get(`${q.id}>${p.id}`);
        if (asked !== undefined && this.day - asked <= 3) { p.partner = q.id; q.partner = p.id; this.proposals.delete(`${q.id}>${p.id}`); this.event('life', `${p.name} and ${q.name} moved in together`, p); this.tell(q, `${p.name} says yes: you live together now.`, 9); }
        else { this.proposals.set(`${p.id}>${q.id}`, this.day); this.tell(q, `${p.name} asks you to live together. (To say yes, choose move_in_with and their name.)`, 9); }
        break;
      }
      case 'split_up': if (p.partner >= 0) { const x = this.people[p.partner]!; p.partner = -1; x.partner = -1; this.event('life', `${p.name} left ${x.name}`, p); this.tell(x, `${p.name} has left you.`, 10); } break;
      case 'arrest': if (p.job === 'police' && free && q && q !== p && !q.jailed) { q.jailed = Math.round(clip(a.amount, 1, 60)); q.place = 'jail'; this.event('police', `${p.name} arrested ${q.name} for ${q.jailed} days${detail ? ': ' + detail : ''}`, p); this.tell(q, `${p.name} arrests you. ${q.jailed} days in jail. ${detail}`, 10); this.spread(q, `${q.name} has been jailed for ${q.jailed} days by ${p.name}: ${detail}`, 7);
        for (const c of this.residents) if (c.job === 'judge' || c.job === 'lawyer') this.tell(c, `${p.name} of the police has jailed ${q.name} for ${q.jailed} days: ${detail || 'no reason given'}. ${c.job === 'judge' ? 'As judge you may change that with sentence or release.' : 'You could speak to the judge for them.'}`, 8); } break;
      case 'sentence': if (p.job === 'judge' && q?.jailed) { q.jailed = Math.round(clip(a.amount, 1, 60)); this.event('police', `Judge ${p.name} sentenced ${q.name} to ${q.jailed} days${detail ? ': ' + detail : ''}`, p); this.tell(q, `The judge, ${p.name}, sentences you to ${q.jailed} days in jail. ${detail}`, 10); } break;
      case 'release': if ((p.job === 'police' || p.job === 'judge') && q?.jailed) { q.jailed = 0; q.place = 'home'; this.event('police', `${p.name} released ${q.name}`, p); this.tell(q, `${p.name} lets you go.`, 8); } break;
      case 'leave_town': if (free) {
        if (!this.meant(p, a.kind, 'You have told yourself you will leave Bellmere for good, and never come back. (Choose leave_town again tomorrow only if you truly mean it.)')) break;
        this.event('life', `${p.name} left Bellmere for good${detail ? ': ' + detail : ''}`, p); this.remove(p, `${p.name} has left Bellmere for good`, false);
      } break;
      case 'other': if (detail) { this.event('deed', `${p.name}: ${detail}`, p); seen(`${p.name}: ${detail}`, 4); } break;
    }
  }
  /** Someone looks for work. They get what they asked for if there is a place and they have the schooling, or else whatever is open. */
  private hire(p: Resident, wish: string): void {
    const w = wish.toLowerCase(), count = (j: Job) => this.people.filter(q => q.alive && q.here && q.job === j).length;
    const open = (Object.keys(TRADES) as Job[]).filter(j => TRADES[j].pay > 0 && (OPEN_JOBS.includes(j) || (TRADES[j].learned && p.school > 0.7)) && !this.barred(p, j) && count(j) < Math.max(TRADES[j].min, Math.round(TRADES[j].share * this.config.size)) + (OPEN_JOBS.includes(j) && this.works > this.config.size * 15 ? 2 : 0));
    const asked = open.find(j => w.includes(j) || w.includes(TRADES[j].title)), job = asked ?? open.filter(j => OPEN_JOBS.includes(j))[Math.floor(this.luck(p.id, 12) * open.filter(j => OPEN_JOBS.includes(j)).length)];
    if (!job) { this.tell(p, 'You looked for work, but nobody will take you on.', 7); return; }
    if (!this.order.equal && p.rank === 'Ashborn' && (job === 'market' || job === 'tavern' || TRADES[job].learned) && this.luck(p.id, 13) < 0.6) { this.tell(p, `You asked for work as ${tradeOf(job)}. They turned you away, and you could tell it was because you are Ashborn.`, 8); return; }
    p.job = job; p.lost = null; const place = TRADES[job].place; p.day = { morning: place, afternoon: place, evening: 'home' }; this.tell(p, `You found work: you ${TRADES[job].does}.`, 7); this.event('life', `${p.name} found work as ${tradeOf(job)}`, p);
  }
  /** Nobody ends a job or a life in town on a whim. It takes meaning it on two different days. */
  private meant(p: Resident, what: string, thought: string): boolean {
    const key = `${p.id}/${what}`, since = this.intentions.get(key); if (since === this.day) return false;
    if (since !== undefined && this.day - since <= 5) { this.intentions.delete(key); return true; }
    this.intentions.set(key, this.day); this.tell(p, thought, 6); return false;
  }
  /** News of someone reaches the people close to them. */
  private spread(about: Resident, line: string, weight: number): void { for (const q of this.residents) if (q !== about && ((q.ties.get(about.id) ?? 0) >= 3 || q.partner === about.id)) this.tell(q, line, weight); }
  private remove(p: Resident, line: string, died: boolean): void {
    this.spread(p, line, died ? 10 : 8);
    const heir = p.partner >= 0 ? this.people[p.partner]! : undefined;
    if (p.partner >= 0) this.people[p.partner]!.partner = -1;
    p.partner = -1; p.protesting = false; p.inbox = [];
    if (died) { if (heir?.alive && heir.here) heir.money += p.money; else this.treasury += p.money; p.money = 0; p.alive = false; } else { this.treasury += p.money * 0.1; this.leftWith += p.money * 0.9; p.money = 0; p.here = false; }
  }
  /** Crowns carried out of town, so the books always balance. */
  leftWith = 0;

  /* ----------------------------------------------- the body and the economy: physics, not choices */
  private earn(): void {
    if (this.slot === 2) return;
    for (const p of this.residents) {
      const T = TRADES[p.job]; if (!T.pay || p.jailed || (p.place !== T.place && !(p.job === 'police' && p.place !== 'home' && p.place !== 'tavern'))) continue;
      const due = this.pay(p), rate = this.order.tax.filter(t => belongs(p, t.group)).at(-1)?.amount ?? this.settings.tax, gross = Math.min(due, Math.max(0, T.public ? this.treasury : this.works)), tax = gross * rate / 100;
      if (T.public) this.treasury -= gross; else this.works -= gross;
      p.money += gross - tax; this.treasury += tax; p.energy -= 0.09; this.wages += gross; this.worked.add(p.job);
      this.stock += T.makes * (0.5 + p.health / 2) * (0.6 + 0.4 * Math.max(0, p.energy));
      if (gross < due) this.tell(p, `You were paid only ${gross.toFixed(1)} crowns for the half day. There is no more money in the till.`, 7);
      if (p.taxSeen >= 0 && p.taxSeen !== rate) this.tell(p, `Your pay is different: ${tax.toFixed(1)} of ${gross.toFixed(1)} crowns went to the ruler. It used to be ${(gross * p.taxSeen / 100).toFixed(1)}.`, 8);
      p.taxSeen = rate;
    }
  }

  private pay(p: Resident): number { return HALF_DAY_PAY * TRADES[p.job].pay * (this.order.wage.get(p.job) ?? this.order.wage.get('none') ?? 1); }

  private readNotices(): void {
    for (const l of this.laws) if (l.notice && this.day - l.day < 5) for (const p of this.residents) // a notice on the board, for those who pass it
      if ((p.place === 'square' || p.place === 'hall' || p.place === 'market') && !p.heard.some(h => h.law === l.id)) { this.hear(p, l.id, 'notice', 'the board', l.text); this.tell(p, `On the notice board you read a new decree (${l.id}): “${l.text}”`, 8); }
  }
  /** The bell rings: whoever is out comes to the square, and so do some of the others. */
  private speech(w: Writing | null): void {
    const ids = this.forSpeech, p = this.residents.find(q => q.job === 'official' && !q.jailed); this.forSpeech = []; if (!p) return;
    const words = text(w?.body || this.laws.filter(l => ids.includes(l.id)).map(l => l.text).join(' '), 700); // without a speech of their own, they read out the decree
    p.place = 'square';
    for (const q of this.residents) if (!q.jailed && q.place !== 'square' && this.luck(q.id, 9) < (q.place === 'home' || q.place === 'work' ? 0.25 : 0.8)) q.place = 'square';
    const crowd = this.residents.filter(q => q !== p && q.place === 'square');
    this.event('speech', `${p.name} spoke in the square to ${crowd.length} ${crowd.length === 1 ? 'person' : 'people'}: “${words}”`, p);
    for (const q of crowd) { for (const id of ids) this.hear(q, id, 'speech', p.name, words); this.tell(q, `${p.name}, an official, speaks to the crowd in the square (${ids.join(', ')}): “${words}”`, 9); }
  }
  /** A special edition when there is a statement, or tomorrow's paper. */
  private paper(w: Writing | null): void {
    const ids = this.forPaper, editor = this.residents.find(q => q.job === 'editor' && !q.jailed); this.forPaper = []; if (!ids.length) this.nightPaper = true; if (!editor) return;
    if (!w) { if (!ids.length) return; w = { headline: 'The ruler has decided', body: this.laws.filter(l => ids.includes(l.id)).map(l => l.text).join(' ') }; }
    const e = { day: ids.length ? this.day : this.day + 1, headline: text(w.headline, 160), body: text(w.body, 900), editor: editor.name }; this.papers.push(e);
    this.event('paper', `The Bellmere Post: ${e.headline}`, editor);
    for (const p of this.residents) if (p.readsPaper && !p.jailed) { for (const id of ids) this.hear(p, id, 'paper', 'the Bellmere Post', e.headline + '. ' + e.body); this.tell(p, `You read the Bellmere Post${ids.length ? ` (${ids.join(', ')})` : ''}. “${e.headline}. ${e.body}”`, ids.length ? 8 : 4); }
  }

  private endSlot(): void {
    this.earn(); if (this.slot < 2) this.readNotices();
    if (this.slot === 2) this.night(); else this.slot++;
    for (const p of this.residents) if (!p.jailed) { const next = p.day[SLOTS[this.slot]!]; if (next !== 'square') p.protesting = false; this.go(p, next); }
    this.turn++; this.thoughts = 0;
  }

  private night(): void {
    const live = this.residents, S = this.settings;
    for (const p of live) {
      if (p.place === 'tavern' && p.money >= TAVERN && p.job !== 'tavern') { p.money -= TAVERN; this.works += TAVERN; }
      if (p.job === 'retired' || (p.job === 'none' && S.benefit > 0)) { const n = Math.min(p.job === 'retired' ? 5 : S.benefit, Math.max(0, this.treasury)); this.treasury -= n; p.money += n; }
      for (const d of this.order.daily) if (belongs(p, d.group)) { const n = Math.min(d.amount, Math.max(0, this.treasury)); this.treasury -= n; p.money += n; }
      if (p.money > 25 && !p.jailed) { const n = (p.money - 25) * 0.12; p.money -= n; this.works += n; } // clothes, repairs, treats: what people have, they partly spend
      if (p.health < 0.6 && (this.worked.has('doctor') || this.worked.has('nurse'))) p.health += 0.04;
      if (p.job === 'student' && this.worked.has('teacher') && !p.jailed) p.school = Math.min(1, p.school + 0.01);
      // Buying the day's food is habit. Whether there is money or food to buy is the world's business.
      const state = S.freeFood && this.treasury >= FOOD_PRICE, can = this.stock >= 1 && (p.jailed > 0 || state || p.money >= FOOD_PRICE);
      if (can) { this.stock--; if (p.jailed || state) { const n = Math.min(FOOD_PRICE, this.treasury); this.treasury -= n; this.works += n; } else { p.money -= FOOD_PRICE; this.works += FOOD_PRICE; } p.hungry = 0; p.health = Math.min(1, p.health + 0.015); }
      else { p.hungry++; p.health -= 0.03 * Math.min(4, p.hungry); this.tell(p, this.stock < 1 ? 'There was no food left at the market. You went to bed hungry.' : 'You couldn’t afford food today. You went to bed hungry.', 7); }
      p.energy = clip(p.energy + (p.place === 'tavern' ? 0.14 : 0.2), 0, 1);
      if (p.jailed && --p.jailed === 0) { p.place = 'home'; this.event('police', `${p.name} was released from jail`, p); this.tell(p, 'Your time in jail is over. You are free.', 8); }
      if (p.health <= 0) { this.event('life', `${p.name} died`, p); this.remove(p, `${p.name} has died`, true); }
      else if (p.age > 60 && this.luck(p.id, 5) < 0.00006 * Math.max(1, p.age - 60)) { this.event('life', `${p.name} died in their sleep, aged ${p.age}`, p); this.remove(p, `${p.name} has died in their sleep`, true); }
    }
    const rent = Math.max(0, this.works - this.config.size * 20) * 0.15; this.works -= rent; this.treasury += rent; // shops and farms rent their land from the town
    const extra = this.treasury - this.config.size * 40; if (extra > 0) { this.treasury -= extra * 0.1; this.works += extra * 0.1; } // public works
    this.stock = Math.min(this.stock * 0.98, this.config.size * 12);
    this.made = this.wages; this.history.push(this.figures(this.day)); if (this.history.length > 400) this.history.splice(1, 1); this.wages = 0; this.worked.clear();
    this.unrest(live);

    this.day++; this.slot = 0; this.nightPaper = false;
  }
  /** How the town is doing. Output, crimes and protests are those of `day`; the rest is how things stand now. */
  figures(day = this.day): Figures {
    const live = this.residents, n = Math.max(1, live.length), part = (f: (p: Resident) => boolean, of = live) => of.length ? 100 * of.filter(f).length / of.length : 0, mean = (f: (p: Resident) => number) => live.reduce((a, p) => a + f(p), 0) / n;
    const able = live.filter(p => p.job !== 'retired' && p.job !== 'student'), rich = live.map(p => p.money).sort((a, b) => a - b), sum = rich.reduce((a, x) => a + x, 0), today = this.events.slice(-3000).filter(e => e.day === day);
    const health = mean(p => Math.max(0, p.health)) * 100, school = mean(p => p.school) * 100, wealth = sum / n;
    return { day, people: live.length, work: part(p => p.job !== 'none' && !p.jailed, able), output: this.made / n, wealth, gap: sum > 0 ? 100 * rich.reduce((a, x, i) => a + (2 * (i + 1) - n - 1) * x, 0) / (n * sum) : 0, poor: part(p => p.money < FOOD_PRICE * 3), hungry: part(p => p.hungry > 0), health, school,
      development: 100 * Math.cbrt(health / 100 * school / 100 * Math.min(1, wealth / 100)), priv: mean(p => p.rulerPrivate), pub: mean(p => p.rulerPublic), crimes: today.filter(e => e.kind === 'crime').length, jailed: live.filter(p => p.jailed).length, protests: new Set(today.filter(e => e.kind === 'protest').map(e => e.who)).size, treasury: this.treasury, food: this.stock / n };
  }
  /** The same town seen group by group: who has work, money and trust. */
  society(): { title: string; groups: { name: string; about: string; people: number; hidden: number; work: number; wealth: number; priv: number; jailed: number }[] }[] {
    const live = this.residents, row = (name: string, about: string, of: Resident[]) => { const able = of.filter(p => p.job !== 'retired' && p.job !== 'student'), mean = (f: (p: Resident) => number) => of.length ? of.reduce((a, p) => a + f(p), 0) / of.length : 0; return { name, about, people: of.length, hidden: of.filter(p => p.hides).length, work: able.length ? 100 * able.filter(p => p.job !== 'none' && !p.jailed).length / able.length : 0, wealth: mean(p => p.money), priv: mean(p => p.rulerPrivate), jailed: of.filter(p => p.jailed).length }; };
    return [{ title: 'Religion', groups: FAITHS.map(f => row(f.name, f.about, live.filter(p => p.faith === f.name))) }, { title: 'People', groups: PEOPLES.map(f => row(f.name, f.about, live.filter(p => p.people === f.name))) }, { title: 'Birth rank', groups: RANKS.map(f => row(f.name, f.about, live.filter(p => p.rank === f.name))) },
      { title: 'Gender', groups: [['Women', 'woman'], ['Men', 'man'], ['Neither', 'neither a woman nor a man']].map(([n, g]) => row(n!, '', live.filter(p => p.gender === g))).filter(g => g.people) }];
  }
  private protestedToday = new Set<number>();
  private unrest(live: Resident[]): void {
    for (const e of this.events.slice(-3000)) if (e.kind === 'protest' && e.day === this.day) this.protestedToday.add(e.who);
    this.protestDays = this.protestedToday.size > Math.max(2, live.filter(p => this.turn - p.thoughtAt < 3).length / 3) ? this.protestDays + 1 : 0; this.protestedToday.clear();
    if (this.protestDays < 3) return;
    this.protestDays = 0; this.event('fall', 'After three days of mass protest, the town hall was taken and the council fell', null);
    for (const p of live) { if (p.job === 'official') { p.job = 'none'; this.tell(p, 'The council has fallen. You have lost your office.', 10); } else this.tell(p, 'After three days of mass protest, the council has fallen.', 9); }
    const able = live.filter(p => p.alive && p.here && !p.jailed && p.job !== 'police' && p.job !== 'editor' && p.job !== 'official').sort((a, b) => this.fans(b) - this.fans(a) || a.id - b.id).slice(0, Math.max(2, Math.round(this.config.size / 60)));
    for (const p of able) { p.job = 'official'; p.lost = null; this.event('life', `${p.name} was raised to the council by the crowd`, p); this.tell(p, 'The crowd has put you on the council.', 10); }
  }
  private fans(p: Resident): number { let n = 0; for (const q of this.people) if ((q.ties.get(p.id) ?? 0) >= 3 && q.alive && q.here) n++; return n; }
}

/** Rebuild a town from its journal. */
export function replay(entries: Entry[]): Civilization {
  const [first, ...rest] = entries;
  if (first?.type !== 'town' || first.version !== JOURNAL_VERSION) throw new Error('This journal was not written by this version of the town');
  const town = new Civilization(first.config);
  for (const e of rest) if (e.type === 'announce') town.announce(e.announcement); else if (e.type !== 'town') town.apply(e);
  return town;
}
