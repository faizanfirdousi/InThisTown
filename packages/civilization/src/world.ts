import { hash } from '@inthistown/engine';

import { MindStopped } from './mind.ts';
import type { Decision, Mind, Place, Stance, Vote, Writing } from './mind.ts';
import { FORM, SEATS, TERM, formWords } from './government.ts';
import type { Form, Ruling } from './government.ts';
import { inWords } from './laws.ts';
import type { Measure, Reading, Spot } from './laws.ts';
import { Levy, ofCase } from './levy.ts';
import type { CaseRuling } from './levy.ts';
import { createPeople } from './people.ts';
import { FAITHS, OPEN_JOBS, PEOPLES, RANKS, TRADES, groupOf, tradeOf } from './society.ts';
import type { Job } from './society.ts';
import type { Heard, Perception, Resident } from './people.ts';

export const SLOTS = ['morning', 'afternoon', 'evening'] as const;
export interface Settings { tax: number; benefit: number; freeFood: boolean; freePress: boolean }
export interface Announcement { text: string; paper: boolean; speech: boolean; notice: boolean; settings?: Partial<Settings>; /** The code of a rule this takes back. */ repeals?: string; /** A change in how the town is governed. */ form?: Partial<Form>; /** What it changes, if that was worked out before announcing it. */ reading?: Reading }
/** `measures` is what it changes in the town itself, or null until that has been worked out. `ended` is the day it was taken back. */
export interface Law { id: string; text: string; day: number; paper: boolean; speech: boolean; notice: boolean; settings: Partial<Settings>; measures: Measure[] | null; repeals: string; ended: number | null; form: Partial<Form>; /** A council may have to vote first, and may say no. */ state: 'voting' | 'blocked' | 'force'; votes: { id: number; yes: boolean; reason: string }[] }
export const inForce = (l: Law): boolean => l.state === 'force' && l.ended === null;
/** An election runs for one day. */
export interface Election { until: number; candidates: number[]; votes: Map<number, number>; asked: number; event: number }
/** The town in figures at the end of a day. Shares are percentages. */
export interface Figures { day: number; people: number; work: number; output: number; wealth: number; gap: number; poor: number; hungry: number; health: number; school: number; development: number; priv: number; pub: number; crimes: number; jailed: number; protests: number; treasury: number; food: number }
export type Kind = 'decree' | 'paper' | 'speech' | 'say' | 'crime' | 'police' | 'protest' | 'group' | 'life' | 'deed' | 'fall' | 'faith' | 'change' | 'stance' | 'tie' | 'council' | 'vote' | 'tax' | 'report';
/** What is on record about why something happened. `because` is the event that was on the person's mind just before, or that directly led to this. */
export interface Link { law?: string; because?: number; why?: string; /** The other person it concerns, and whether it was good or bad for whoever it happened to. */ to?: number; effect?: 'hurt' | 'gained' }
export interface TownEvent { id: number; tick: number; day: number; slot: number; kind: Kind; text: string; who: number; place: Place | ''; /** Part of someone's voice, so a feed needn't show it twice. */ voiced?: boolean; law: string; because: number; why: string; to: number; effect: 'hurt' | 'gained' | ''; /** The official or officer who let the ruler know, if one did. */ told: number }
/** One person's moment of thought, as a watcher sees it. */
export interface Voice { n: number; id: number; day: number; slot: number; thought: string; feeling: string; to: string; words: string; law: string; stance: Stance; does: string[]; /** Everything they did in this moment, and what was on their mind just before. */ ids: number[]; because: number; why: string }
export interface Edition { day: number; headline: string; body: string; editor: string; paper: 'post' | 'kettle' }
export const PAPERS = { post: 'the Town News', kettle: 'The Free Voice' } as const;
export interface Group { name: string; aim: string; founder: number; day: number }
/** `focus`: how many people stop to think in one moment. The others carry on with their day. Without it, everyone may. */
export interface Config { seed: number; size: number; focus?: number; /** Began with, or was changed to, simple names. */ plain?: boolean; /** Has real religions. */ real?: boolean; /** Everyone's religion, for a town that is older than those. */ faiths?: string[] }

/** One line of the journal. Replaying them in order rebuilds the town exactly, without asking any mind again. */
export type Entry =
  | { type: 'town'; version: number; config: Config }
  | { type: 'announce'; announcement: Announcement }
  | { type: 'mind'; id: number; seen: number; decision: Decision | null }
  | { type: 'write'; kind: 'speech' | 'paper' | 'kettle'; writing: Writing | null }
  | { type: 'ballot'; about: string; id: number; vote: Vote | null }
  | Ruling | CaseRuling
  | { type: 'read'; law: string; reading: Reading | null }
  | { type: 'end' };
type Happening = Extract<Entry, { type: 'mind' | 'write' | 'read' | 'ballot' | 'end' }>;
export const JOURNAL_VERSION = 3;
export interface StepOptions { atOnce?: number; /** Called after each thing that happened, to write it down. */ record?: (e: Entry) => void; /** Called when someone starts to think. */ started?: () => void; /** True to stop after the thoughts in progress. The moment can be continued later. */ halted?: () => boolean }
type Task = { kind: 'mind'; who: Resident; seen: number } | { kind: 'speech' | 'paper' | 'kettle'; who: Resident; task: string } | { kind: 'read'; law: Law } | { kind: 'ballot'; about: string; who: Resident; question: string; options: string[]; say?: string };

/** Several residents in a row couldn't think. The moment stays open and can be continued. */
export class TooManySilent extends Error {}

const FOOD_PRICE = 4, HALF_DAY_PAY = 5, TAVERN = 2, clip = (x: number, a: number, b: number) => Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : a;
const text = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** Codes are for the town's own bookkeeping. If one slips into someone's words, people see plain language. */
const plain = (s: string) => s.replace(/\s*\(L\d+\)/g, '').replace(/\b(?:(?:this|that|the|decree|rule|law) )*L\d+\b(?: (?:decree|rule|law)\b)?/gi, m => /^[A-Z][a-z]/.test(m) ? 'The new rule' : 'the new rule').replace(/^the new/, 'The new');

const AT: Record<string, string> = { home: 'at home', work: 'at the factory', temple: 'at the prayer house', hall: 'at the town hall', square: 'in the square', tavern: 'in the pub', farm: 'on the farm' }, at = (p: Place) => AT[p] ?? `at the ${p}`;
const BASE: Settings = { tax: 10, benefit: 3, freeFood: false, freePress: true };
/** Everything the rules in force add up to. Always worked out afresh from the list of rules, so taking one back leaves nothing behind. */
interface Order { faiths: Map<string, Law>; bars: { group: string; job: string; law: Law }[]; away: { group: string; place: string; law: Law }[]; closed: { place: string; when: Measure['when']; law: Law }[]; jobs: Map<string, Law>; tax: { group: string; amount: number }[]; daily: { group: string; amount: number }[]; wage: Map<string, number>; equal: boolean; shops: { rate: number; law: string } | null }
const none = (): Order => ({ faiths: new Map(), bars: [], away: [], closed: [], jobs: new Map(), tax: [], daily: [], wage: new Map(), equal: false, shops: null });
const belongs = (p: Resident, g: string) => g === 'everyone' || p.faith === g || p.people === g || p.rank === g || p.gender === g;

export class Civilization {
  readonly config: Config; readonly people: Resident[];
  day = 1; slot = 0;
  settings: Settings = { ...BASE }; order = none(); form: Form = { ...FORM };
  /** Who sits on the council, if there is one, and the vote that is going on. */
  seats: number[] = []; election: Election | null = null; nextElection = 0;
  /** Arrests an independent judge still has to decide on. */
  private trials: { id: number; by: number; days: number; why: string; event: number }[] = [];
  /** The tax on shops, and everyone caught up in it. */
  readonly levy = new Levy(this);
  get shopTax(): { rate: number; law: string } | null { return this.order.shops; }
  /** Votes being thought about right now. Not part of history. */
  private voting = new Set<string>();
  /** Who runs the independent paper, beside their work. */
  kettle = -1; private forKettle: string[] = []; private nightKettle = false;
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
    this.config = { ...config, plain: true, real: true }; this.people = createPeople(config.seed, config.size, config.faiths);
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
  /** Whose moment it is, and what they had just heard or been through. */
  private minding: { id: number; seen: Perception[] } | null = null;
  /** What weighed most on them just before, or what concerned this other person. */
  private cue(about = -1): Perception | undefined {
    const seen = this.minding?.seen ?? [], theirs = about < 0 ? [] : seen.filter(x => x.event !== undefined && [this.events[x.event]!.who, this.events[x.event]!.to].includes(about));
    return (theirs.length ? theirs : seen).filter(x => x.weight >= 5 || theirs.length).sort((a, b) => b.weight - a.weight || b.n - a.n)[0];
  }
  event(kind: Kind, line: string, who: Resident | null, link: Link = {}): TownEvent {
    const cue = who && this.minding?.id === who.id && link.because === undefined ? this.cue(link.to) : undefined;
    const e: TownEvent = { law: link.law ?? '', because: link.because ?? cue?.event ?? -1, why: link.why ?? cue?.text ?? '', to: link.to ?? -1, effect: link.effect ?? '', told: -1, id: this.events.length, tick: this.ticks, day: this.day, slot: this.slot, kind, text: line, who: who ? who.id : -1, place: who ? who.place : '' };
    this.events.push(e); return e;
  }
  decreed(law: string): number { return this.events.find(e => e.kind === 'decree' && e.law === law)?.id ?? -1; }
  private last(kind: Kind, about: number): number { return this.events.findLastIndex(e => e.kind === kind && e.to === about); }
  tell(p: Resident, line: string, weight: number, event = -1): void {
    const e = this.events[event]; // officials and officers pass on what they learn, unless they have turned against the ruler
    if (e && e.told < 0 && p.rulerPrivate >= 3 && (p.job === 'official' || p.job === 'police') && (e.who < 0 || (e.who !== p.id && line.includes(this.people[e.who]!.name)))) e.told = p.id;
    p.inbox.push({ text: line, weight, n: ++this.arrivals, ...(event >= 0 ? { event } : {}) }); if (p.inbox.length > 14) { let low = 0; p.inbox.forEach((x, i) => { if (x.weight < p.inbox[low]!.weight) low = i; }); p.inbox.splice(low, 1); } }
  hear(p: Resident, law: string, how: Heard['how'], from: string, words: string): void {
    if (!p.heard.some(h => h.law === law)) p.heard.push({ law, how, from, words: text(words, 500), day: this.day });
  }

  /* ------------------------------------------------ the ruler speaks. What follows is up to people */
  announce(a: Announcement): Law {
    const old = this.laws.find(l => l.id === a.repeals && inForce(l) && !l.repeals), form = old ? {} : { ...a.form }, reform = Object.keys(form).length > 0;
    const law: Law = { id: 'L' + (this.laws.length + 1), text: old ? text(`This rule is taken back and no longer counts: “${old.text}”`, 1000) : text(a.text, 1000), day: this.day, paper: a.paper, speech: a.speech, notice: a.notice, settings: old ? {} : { ...a.settings }, measures: old || reform ? [] : null, repeals: old?.id ?? '', ended: null, form, state: 'force', votes: [] };
    this.laws.push(law);
    if (this.sitting().length) {
      law.state = 'voting'; this.turn++; this.thoughts = 0; const e = this.event('council', old ? `The ruler asked the council to remove a rule: ${old.text}` : `The ruler asked the council to say yes to: ${law.text}`, null, { law: law.id });
      for (const p of this.sitting()) this.tell(p, `The ruler asks the council to approve this (${law.id}): “${law.text}”`, 8, e.id);
    } else this.enact(law);
    if (a.reading && !law.measures) this.read(law.id, a.reading);
    return law;
  }
  /** Council members who can take part. */
  private sitting(): Resident[] { return this.form.rule === 'ruler' ? [] : this.seats.map(i => this.people[i]!).filter(p => p.alive && p.here && !p.jailed); }

  /** The rule counts from now on, and the news goes out. */
  private enact(law: Law, link: Link = {}): void {
    const old = law.repeals ? this.laws.find(l => l.id === law.repeals && l.ended === null) : undefined; law.state = 'force'; law.day = this.day; if (old) old.ended = this.day;
    this.event('decree', old ? `The ruler removed a rule: ${old.text}` : `The ruler made a rule: ${law.text}`, null, { ...link, law: law.id, ...(old ? { because: this.decreed(old.id) } : {}) }); this.arrange(old?.id, law.id); if (law.measures?.some(m => m.kind === 'shop_tax')) this.levy.begin();
    for (const p of this.residents) if (p.job === 'official' || p.job === 'police' || p.job === 'judge') { // those who must carry it out are told
      this.hear(p, law.id, 'briefing', 'the ruler’s office', law.text);
      this.tell(p, `A messenger from the ruler’s office brings a new rule (${law.id}): “${law.text}”`, 9, this.decreed(law.id));
    }
    if (law.paper) { this.forPaper.push(law.id); this.forKettle.push(law.id); }
    if (law.speech) this.forSpeech.push(law.id);
    if (law.notice) this.readNotices();
    this.turn++; this.thoughts = 0;
  }

  /* ------------------------------------------------ offices, votes and verdicts */
  /** Why the ruler can't do this, or nothing if they can. */
  refuse(r: Ruling | CaseRuling): string | null {
    if (ofCase(r)) return this.levy.refuse(r);
    const p = r.type === 'overrule' ? undefined : this.people[r.id], here = !!p?.alive && p.here;
    if (r.type === 'overrule') return this.laws.some(l => l.id === r.law && l.state === 'blocked') ? null : 'The council hasn’t blocked that.';
    if (!here) return 'That person isn’t in Bellmere.';
    if (r.type === 'jail') return this.form.court !== 'ruler' ? 'The court is independent. Only the judge can decide that.' : !p.jailed ? 'They aren’t in jail.' : null;
    if (p.jailed) return 'They are in jail.';
    if (r.office === 'judge' && this.form.court === 'independent') return 'The court is independent, so you can’t choose the judge.';
    if (r.office === 'editor' && this.form.press === 'free') return 'The press is free, so you can’t choose the editor.';
    if (r.office === 'council') return this.form.rule !== 'council' ? 'You don’t choose the council.' : this.seats.includes(r.id) ? 'They already sit on the council.' : null;
    return p.job === r.office ? 'They already have that office.' : this.barred(p, r.office) ? 'A rule keeps them out of that office.' : null;
  }
  /** The ruler uses their power over a person, or against the council. */
  rule(r: Ruling | CaseRuling): void {
    if (this.refuse(r)) return; this.ticks++;
    if (ofCase(r)) { this.levy.rule(r); return; }
    if (r.type === 'overrule') {
      const law = this.laws.find(l => l.id === r.law)!, e = this.event('council', `The council said no, but the ruler did it anyway: ${law.text}`, null, { law: law.id, because: this.events.findLastIndex(x => x.kind === 'council' && x.law === law.id) });
      for (const p of this.residents) this.tell(p, `The ruler has overruled the council, which had voted against this: “${law.text}”`, this.seats.includes(p.id) ? 9 : 6, e.id); this.enact(law, { because: e.id }); return;
    }
    const p = this.people[r.id]!;
    if (r.type === 'jail') {
      const because = this.last('police', p.id); if (r.days <= 0) { p.jailed = 0; p.place = 'home'; } else p.jailed = Math.round(clip(r.days, 1, 60));
      const e = this.event('police', r.days <= 0 ? `The ruler freed ${p.name}` : `The ruler decided that ${p.name} stays in jail for ${p.jailed} days`, null, { to: p.id, because, effect: r.days <= 0 ? 'gained' : 'hurt' });
      this.tell(p, r.days <= 0 ? 'The ruler has set you free.' : `The ruler has decided that you stay in jail for ${p.jailed} days.`, 10, e.id); this.spread(p, e.text + '.', 6); return;
    }
    const title = r.office === 'council' ? 'member of the council' : tradeOf(r.office), out = r.office === 'council' ? (this.seats.includes(r.out) ? r.out : this.seats.length >= SEATS ? this.seats[0]! : -1) : this.residents.find(q => q.job === r.office && (r.office !== 'official' || q.id === r.out))?.id ?? -1, was = this.people[out];
    if (was) {
      if (r.office === 'council') this.seats = this.seats.filter(i => i !== out); else { was.job = 'none'; was.lost = null; was.day = { morning: 'home', afternoon: 'home', evening: 'home' }; }
      const e = this.event('life', `The ruler fired ${was.name} as ${title}`, null, { to: was.id, effect: 'hurt' }); this.tell(was, `The ruler has dismissed you as ${title}.`, 10, e.id); this.memorise(was, `The ruler dismissed me as ${title}`, 9); this.spread(was, e.text + '.', 6);
    }
    if (r.office === 'council') this.seats.push(p.id); else { p.job = r.office; p.lost = null; const place = TRADES[r.office].place; p.day = { morning: place, afternoon: place, evening: 'home' }; }
    const e = this.event('life', `The ruler made ${p.name} ${title}`, null, { to: p.id, effect: 'gained' }); this.tell(p, `The ruler has made you ${title}.`, 9, e.id); this.memorise(p, `The ruler made me ${title}`, 8); this.spread(p, e.text + '.', 6);
  }

  /** The next person who has a vote or a verdict to give. */
  private nextBallot(): Extract<Task, { kind: 'ballot' }> | undefined {
    const free = (about: string, p: Resident) => !this.voting.has(about + '/' + p.id);
    for (const l of this.laws) if (l.state === 'voting' && l.measures) for (const p of this.sitting()) if (!l.votes.some(v => v.id === p.id) && free(l.id, p))
      return { kind: 'ballot', about: l.id, who: p, options: ['approve', 'block'], question: `You sit on the council of Bellmere. ${this.form.rule === 'elected' ? 'The people elected you.' : 'The ruler chose you for it and can dismiss you.'} The ruler asks the council to approve this:\n“${l.text}”${this.meaning(l.id)}\nIf most of the council blocks it, it doesn’t happen. How do you vote, as the person you are?` };
    const q = this.levy.next(q => !free(q.about, q.who)); if (q) return { kind: 'ballot', ...q };
    if (this.form.court === 'independent') { const judge = this.residents.find(p => p.job === 'judge' && !p.jailed), c = this.trials.find(c => this.people[c.id]!.jailed); // the judge hears one case at a time
      if (judge && c && c.id !== judge.id && free('trial', judge)) return { kind: 'ballot', about: 'trial', who: judge, options: [...new Set(['set free', '1 day', `${c.days} days`, `${Math.min(60, c.days * 2)} days`])], question: `You are the judge, and nobody can tell you what to decide. ${this.people[c.by]!.name} of the police has jailed ${this.people[c.id]!.name} for ${c.days} ${c.days === 1 ? 'day' : 'days'}: ${c.why || 'no reason was given'}. What do you decide?` }; }
    const v = this.election; if (v && v.asked < Math.ceil(this.residents.length / 3)) { const p = this.residents.find(p => !p.jailed && !v.votes.has(p.id) && free('election', p) && hash(this.config.seed, p.id, v.until, 21) < (this.slot + 1) / 3 + 1e-9) ?? this.residents.find(p => !p.jailed && !v.votes.has(p.id) && free('election', p));
      if (p) return { kind: 'ballot', about: 'election', who: p, options: v.candidates.map(i => this.people[i]!.name), question: `Bellmere elects its council today. The council can block what the ruler decides. You have one vote, and it is secret. The candidates:\n${v.candidates.map(i => this.pitch(p, this.people[i]!)).join('\n')}\nWhom do you vote for?` }; }
    return undefined;
  }
  private pitch(p: Resident, c: Resident): string {
    const w = p.ties.get(c.id); return `- ${c.name}${c === p ? ' (you)' : ''}, ${tradeOf(c.job)}, ${c.people}, ${c.rank}${c.hides ? '' : ', ' + c.faith}. Says: “${/What you believe: (.+?)\. Also/.exec(c.persona)?.[1] ?? 'Trust me'}.”${w === undefined || c === p ? '' : w >= 4 ? ' A good friend of yours.' : w > 0 ? ' You like them.' : w < 0 ? ' You don’t get on.' : ''}`;
  }
  private ballot(about: string, id: number, vote: Vote | null): void {
    const p = this.people[id]!, reason = text(plain(vote?.reason ?? ''), 240), said = reason ? `: “${reason}”` : '';
    if (about.startsWith('case/')) { this.levy.settle(about, vote); return; }
    if (about === 'election') { const v = this.election; if (!v) return; const c = v.candidates.find(i => this.people[i]!.name === vote?.choice); v.asked++; v.votes.set(id, c ?? -1); return; }
    if (about === 'trial') {
      const c = this.trials.find(c => this.people[c.id]!.jailed); if (!c) return; this.trials = this.trials.filter(x => x !== c); if (!vote) return; const q = this.people[c.id]!, days = Number(/\d+/.exec(vote.choice)?.[0] ?? 0);
      if (days) q.jailed = days; else { q.jailed = 0; q.place = 'home'; }
      const e = this.event('police', days ? `Judge ${p.name} sentenced ${q.name} to ${days} ${days === 1 ? 'day' : 'days'} in jail${said}` : `Judge ${p.name} set ${q.name} free${said}`, p, { to: q.id, because: c.event, effect: days ? 'hurt' : 'gained' });
      this.tell(q, days ? `The judge, ${p.name}, sentences you to ${days} ${days === 1 ? 'day' : 'days'} in jail. ${reason}` : `The judge, ${p.name}, sets you free. ${reason}`, 10, e.id); this.tell(this.people[c.by]!, `${e.text}.`, 6, e.id); this.spread(q, `${e.text}.`, 6); return;
    }
    const law = this.laws.find(l => l.id === about); if (law?.state !== 'voting' || law.votes.some(v => v.id === id)) return;
    const yes = vote?.choice !== 'block', asked = this.events.findIndex(e => e.kind === 'council' && e.law === law.id); law.votes.push({ id, yes, reason }); // someone who can't answer doesn't stand in the way
    this.event('vote', `${p.name} voted ${yes ? 'yes' : 'no'} to the ruler’s rule${said}`, p, { law: law.id, because: asked }); this.memorise(p, `Voted to ${yes ? 'approve' : 'block'} “${text(law.text, 120)}” on the council`, 7); this.count(law);
  }
  private count(law: Law): void {
    if (this.sitting().some(p => !law.votes.some(v => v.id === p.id))) return;
    const no = law.votes.filter(v => !v.yes).length, yes = law.votes.length - no, asked = this.events.findIndex(e => e.kind === 'council' && e.law === law.id);
    if (no <= yes) { const e = this.event('council', `The council said yes, ${yes} to ${no}`, null, { law: law.id, because: asked }); this.enact(law, { because: e.id }); return; }
    law.state = 'blocked'; const e = this.event('council', `The council said no to the ruler’s rule, ${no} to ${yes}: ${law.text}`, null, { law: law.id, because: asked });
    for (const p of this.residents) if (p.place !== 'home' || this.seats.includes(p.id)) this.tell(p, `The council has blocked something the ruler wanted: “${law.text}”`, 6, e.id);
  }
  private callElection(): void {
    const wants = (p: Resident) => /have a say in how the town is run|make the town fairer|be admired|be promoted/.test(p.persona) ? 4 : 0;
    const candidates = this.residents.filter(p => !p.jailed).map(p => ({ id: p.id, s: this.fans(p) + wants(p) + hash(this.config.seed, p.id, this.day, 22) * 2 })).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.id).sort((a, b) => a - b);
    const e = this.event('council', `People will vote for a new council. They want to be in it: ${candidates.map(i => this.people[i]!.name).join(', ')}`, null); this.election = { until: this.day * 3 + this.slot + 2, candidates, votes: new Map(), asked: 0, event: e.id };
    for (const i of candidates) this.tell(this.people[i]!, 'You are standing for election to the council. The town votes today.', 8, e.id);
  }
  private closeElection(): void {
    const v = this.election!; this.election = null; this.nextElection = this.day + TERM; const at = new Map(v.candidates.map(i => [i, 0]));
    for (const p of this.residents) if (!p.jailed) { // whoever never got round to thinking about it votes for the one they like best, or stays at home
      const c = v.votes.get(p.id) ?? v.candidates.filter(i => (p.ties.get(i) ?? 0) > 0).sort((a, b) => p.ties.get(b)! - p.ties.get(a)! || a - b)[0] ?? -1; if (c >= 0) at.set(c, at.get(c)! + 1); }
    const won = [...at].filter(([i]) => this.people[i]!.alive && this.people[i]!.here).sort((a, b) => b[1] - a[1] || a[0] - b[0]), name = (i: number) => this.people[i]!.name; this.seats = won.slice(0, SEATS).map(x => x[0]);
    const e = this.event('council', `The town chose its council: ${won.slice(0, SEATS).map(([i, n]) => `${name(i)} (${n} votes)`).join(', ')}. Not chosen: ${won.slice(SEATS).map(([i, n]) => `${name(i)} (${n})`).join(', ') || 'nobody'}`, null, { because: v.event });
    for (const p of this.residents) this.tell(p, this.seats.includes(p.id) ? 'You have been elected to the council. You can now help block or approve what the ruler decides.' : `${this.seats.map(name).join(', ')} have been elected to the council.`, this.seats.includes(p.id) ? 9 : 5, e.id);
    for (const i of this.seats) this.memorise(this.people[i]!, 'Was elected to the council', 9);
  }
  /** Keep the council in step with the form of government. */
  private seat(): void {
    if (this.form.rule === 'ruler') { this.seats = []; this.election = null; }
    else if (this.form.rule === 'elected') { this.seats = []; if (!this.election) this.callElection(); }
    else { this.election = null; this.seats = [...this.residents.filter(p => p.job === 'official' && !p.jailed), ...this.residents.filter(p => p.job !== 'official' && !p.jailed).sort((a, b) => b.rulerPrivate - a.rulerPrivate || this.fans(b) - this.fans(a) || a.id - b.id)].slice(0, SEATS).map(p => p.id); for (const i of this.seats) this.tell(this.people[i]!, 'The ruler has put you on the new council.', 8); }
    for (const l of this.laws) if (l.state === 'voting' && !this.sitting().length) this.enact(l);
  }

  /** Work out what all rules in force add up to, and carry out what follows for people's jobs. */
  private arrange(gone = '', repeal = ''): void {
    const o = this.order = none(), S: Settings = { ...BASE }, F: Form = { ...FORM }, ruled = this.form.rule;
    for (const law of this.laws) if (inForce(law)) {
      for (const m of law.measures ?? []) switch (m.kind) {
        case 'forbid_faith': o.faiths.set(m.group, law); break;
        case 'only_faith': for (const f of FAITHS) if (f.name === m.group) o.faiths.delete(f.name); else if (f.name !== 'no faith') o.faiths.set(f.name, law); break;
        case 'bar_from_work': o.bars.push({ group: m.group, job: m.job, law }); break;
        case 'bar_from_place': o.away.push({ group: m.group, place: m.place, law }); break;
        case 'close_place': o.closed.push({ place: m.place, when: m.when, law }); break;
        case 'forbid_job': o.jobs.set(m.job, law); break;
        case 'tax': if (m.group === 'everyone') { S.tax = clip(m.amount, 0, 100); o.tax = []; } else o.tax.push({ group: m.group, amount: clip(m.amount, 0, 100) }); break;
        case 'shop_tax': o.shops = m.amount > 0 ? { rate: clip(m.amount, 0, 100), law: law.id } : null; break;
        case 'daily_money': o.daily.push({ group: m.group, amount: clip(m.amount, 0, 50) }); break;
        case 'support_without_work': S.benefit = clip(m.amount, 0, 50); break;
        case 'wage': o.wage.set(m.job, clip(m.amount, 0, 500) / 100); break;
        case 'free_food': S.freeFood = true; break;
        case 'control_press': S.freePress = false; break; case 'free_press': S.freePress = true; break;
        case 'end_rank_customs': o.equal = true; break;
      }
      for (const [k, v] of Object.entries(law.form)) if (v) F[k as keyof Form] = v; if (law.form.press) S.freePress = law.form.press === 'free';
      const s = law.settings; // set by hand, so it counts for more than the clerk's reading
      if (s.tax !== undefined) S.tax = clip(s.tax, 0, 90); if (s.benefit !== undefined) S.benefit = clip(s.benefit, 0, 20);
      if (s.freeFood !== undefined) S.freeFood = s.freeFood; if (s.freePress !== undefined) S.freePress = s.freePress;
    }
    F.press = S.freePress ? 'free' : 'controlled'; this.settings = S; this.form = F;
    for (const p of this.residents) {
      if (p.hides && !o.faiths.has(p.faith)) p.hides = false;
      const pupil = F.school === 'compulsory' && p.age < 24, lead = this.laws.findLast(l => inForce(l) && l.form.school === 'compulsory');
      if (pupil && lead && p.job !== 'student') { const was = p.job; p.lost = was === 'none' ? p.lost : was; p.drafted = true; p.job = 'student'; p.day = { morning: 'school', afternoon: 'school', evening: 'home' }; this.event('life', `${p.name} has to go to school${was === 'none' ? '' : ` and leave their job as ${tradeOf(was)}`}`, p, { law: lead.id, because: this.decreed(lead.id), ...(was === 'none' ? {} : { effect: 'hurt' as const }) }); this.tell(p, `By the ruler’s new rule (${lead.id}) you must go to school${was === 'none' ? '' : ' and leave your work'}.`, 9, this.events.length - 1); continue; }
      if (!pupil && p.drafted) { p.drafted = false; if (p.job === 'student') { p.job = 'none'; p.day = { morning: 'home', afternoon: 'home', evening: 'home' }; } } // free to go back to their work, just below
      const why = this.barred(p, p.job);
      if (why) {
        const was = p.job; p.lost = was; p.job = 'none'; this.event('life', `${p.name} lost their job as ${tradeOf(was)} because of a rule`, p, { law: why.id, because: this.decreed(why.id), effect: 'hurt' });
        this.hear(p, why.id, 'notice', 'the ruler’s office', why.text); this.tell(p, `You have lost your work as ${tradeOf(was)}, because of the ruler’s rule (${why.id}): “${why.text}”`, 10, this.events.length - 1); this.memorise(p, `Lost my work as ${tradeOf(was)} because of a decree by the ruler`, 9);
      } else if (p.lost && p.job === 'none' && !this.barred(p, p.lost)) {
        p.job = p.lost; p.lost = null; const work = TRADES[p.job].place; p.day = { morning: work, afternoon: work, evening: 'home' };
        this.event('life', `${p.name} got their job as ${tradeOf(p.job)} back`, p, { law: repeal || gone, because: this.decreed(repeal || gone), effect: 'gained' }); this.tell(p, `The rule that took your work is gone. You are ${tradeOf(p.job)} again.`, 9); this.memorise(p, `Got my work as ${tradeOf(p.job)} back when the ruler took back the rule`, 8);
      }
    }
    if (F.rule !== ruled) this.seat();
  }
  /** The rule that stops this person from having this job, if there is one. */
  private barred(p: Resident, job: Job): Law | undefined {
    if (job === 'none' || job === 'retired') return undefined; const o = this.order, place = TRADES[job].place;
    return o.jobs.get(job) ?? (job === 'cleric' ? o.faiths.get(p.faith) : undefined) ?? o.bars.find(b => belongs(p, b.group) && (b.job === 'none' || b.job === job))?.law
      ?? o.away.find(b => b.place === place && belongs(p, b.group))?.law ?? o.closed.find(c => c.place === place && c.when === 'always' && place !== 'square')?.law
      ?? (this.form.faith !== 'none' && ['official', 'judge', 'police', 'teacher'].includes(job) && p.faith !== this.form.faith ? this.laws.findLast(l => inForce(l) && l.form.faith === this.form.faith) : undefined);
  }
  /** Go somewhere, unless a rule has shut the door. The square has no door: whoever defies a rule there does it in the open. */
  private go(p: Resident, to: Spot): void {
    const place: Spot = to === 'work' ? TRADES[p.job].place : to; p.place = place; if (place === 'home' || place === 'square') return;
    const why = this.order.closed.find(c => c.place === place && (c.when === 'always' || this.slot === 2 || (c.when === 'from_noon' && this.slot === 1)))?.law ?? this.order.away.find(b => b.place === place && belongs(p, b.group))?.law; if (!why) return;
    p.place = 'home'; const key = `${p.id}/door/${why.id}/${place}`; if (this.intentions.has(key)) return; this.intentions.set(key, this.day);
    this.hear(p, why.id, 'notice', 'a sign on the door', why.text); this.tell(p, `You meant to be ${at(place)}, but the door is shut to you. A sign says (${why.id}): “${why.text}”`, 7, this.decreed(why.id));
  }
  /** A rule may leave one religion without saying which. Then it is the one most people here follow. */
  named(measures: Measure[]): Measure[] {
    const size = (f: string) => this.residents.filter(p => p.faith === f).length, top = FAITHS.filter(f => f.name !== 'no faith').sort((a, b) => size(b.name) - size(a.name))[0]!.name;
    const all = measures.map(m => m.kind === 'only_faith' && m.group === 'everyone' ? { ...m, group: top } : m), stay = new Set(all.filter(m => m.kind === 'only_faith').map(m => m.group)); if (!stay.size) return all;
    const rest = all.filter(m => m.kind !== 'only_faith' && m.kind !== 'forbid_faith'), first = all.find(m => m.kind === 'only_faith')!; // several may stay: each of the others is forbidden by name
    return stay.size === 1 ? [first, ...rest] : [...FAITHS.filter(f => f.name !== 'no faith' && !stay.has(f.name)).map(f => ({ ...first, kind: 'forbid_faith' as const, group: f.name })), ...rest];
  }
  private read(id: string, reading: Reading | null): void {
    const law = this.laws.find(l => l.id === id); if (!law || law.measures) return;
    if (!reading && ++this.tries < 2) return; // once more before giving up
    this.tries = 0; const all = this.named(reading?.measures ?? []).filter(inWords), only = all.some(m => m.kind === 'only_faith');
    law.measures = all.filter((m, i) => !(only && m.kind === 'forbid_faith') && all.findIndex(x => inWords(x) === inWords(m)) === i).slice(0, 5); if (!inForce(law)) return;
    if (law.measures.length) this.event('change', `What changes now: ${law.measures.map(m => inWords(m)).join('. ')}`, null, { law: law.id, because: this.decreed(law.id) });
    this.arrange(); if (law.measures.some(m => m.kind === 'shop_tax')) this.levy.begin();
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
      `Your work: you ${TRADES[p.job].does}.${p.lost ? ` A rule took your work as ${tradeOf(p.lost)} from you.` : ''} You have ${Math.floor(p.money)} coins. A day’s food costs ${this.settings.freeFood ? 'nothing now' : FOOD_PRICE}.${TRADES[p.job].pay ? ` A half day’s work pays you ${this.pay(p).toFixed(1)} before tax.` : ''}`,
      `Your faith: ${p.faith}${gone ? ', which the ruler has forbidden' : allowed ? ', which is still allowed' : ''}${p.hides ? '. You keep it secret' : ''}.`];
    L.push(`How Bellmere is governed: ${formWords(this.form).slice(0, 4).join('. ')}.${this.seats.length ? ` On the council: ${this.seats.map(i => this.people[i]!.name).join(', ')}.` : ''}${this.seats.includes(p.id) ? ' You sit on the council.' : ''}${this.election ? ' Today the town elects its council.' : ''}`);
    const shop = this.levy.describe(p); if (shop) L.push(shop);
    if (body) L.push(body + '.');
    if (p.partner >= 0) L.push(`You live with ${this.people[p.partner]!.name}.`);
    if (known.length) L.push('People you know: ' + known.slice(0, 8).map(({ q, w }) => `${q.name} (${feel(w)}; ${kind(q)})`).join('; ') + '.');
    L.push(near.length ? `With you here${near.length > 12 ? `, among ${near.length} people` : ''}: ${this.sample(p, near, 12).map(q => q.name).join(', ')}.` : 'Nobody you know is with you.');
    const mine = this.groups.filter(g => p.groups.includes(g.name)), seen = this.groups.filter(g => !p.groups.includes(g.name) && known.some(k => k.q.groups.includes(g.name)));
    if (mine.length) L.push('You belong to: ' + mine.map(g => `${g.name} (${g.aim})`).join('; ') + '.');
    if (seen.length) L.push('People you know belong to: ' + seen.slice(0, 4).map(g => `${g.name} (${g.aim})`).join('; ') + '.');
    const over = new Set(p.heard.map(h => this.laws.find(l => l.id === h.law)?.repeals)); // they know of a repeal only once they have heard of it
    if (p.heard.length) L.push('What you know of the ruler’s rules, as it reached you:\n' + p.heard.slice(-20).map((h, i, all) => `- ${h.law}, day ${h.day}, ${h.how === 'word of mouth' ? 'from ' + h.from : 'by ' + h.how}${over.has(h.law) ? ', since taken back' : ''}: “${text(h.words, i < all.length - 3 ? 110 : 400)}”${this.meaning(h.law)}`).join('\n'));
    if (recall.length) L.push('What comes to mind from the past:\n' + recall.map(({ m }) => `- Day ${m.day}: ${m.text}`).join('\n'));
    if (p.plan) L.push(`What you had been meaning to do: ${p.plan}`);
    L.push(inbox.length ? 'JUST NOW:\n' + inbox.map(i => '- ' + i.text).join('\n') : 'Nothing special has happened since you last stopped to think.');
    L.push(this.slot === 0 ? 'What is on your mind, and how will you spend the day?' : 'How do you take this, and what do you do now?');
    return L.join('\n');
  }
  private sample(p: Resident, from: Resident[], n: number): Resident[] { // people you know first, then whoever is closest
    return from.map(q => ({ q, s: (p.ties.has(q.id) ? 1 : 0) + hash(this.config.seed, p.id * 1009 + q.id, this.day * 3 + this.slot, 77) })).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.q);
  }

  /* --------------------------------------------------------------------------- time passes */
  private nextJob(): Task | undefined {
    const unread = this.reading ? undefined : this.laws.find(l => !l.measures && l.state !== 'blocked' && l.ended === null); if (unread) return { kind: 'read', law: unread };
    if (this.reading) return undefined; // the few seconds until it is clear what a rule means, so that the speech isn't overtaken by rumours
    const vote = this.nextBallot(); if (vote && (vote.about !== 'election' || this.thinking.size > 0 || !this.nextMind())) return vote; // on election day, voters and thinkers take turns
    if (!this.writing) { // one writer at a time, so residents go on reacting meanwhile
      const speaker = this.forSpeech.length ? this.residents.find(p => p.job === 'official' && !p.jailed) : undefined, editor = this.residents.find(p => p.job === 'editor' && !p.jailed);
      if (speaker) return { kind: 'speech', who: speaker, task: this.speechTask(speaker) };
      if (editor && (this.forPaper.length || (this.slot === 2 && !this.nightPaper && (this.thoughts >= this.focus / 2 || !this.nextMind())))) return { kind: 'paper', who: editor, task: this.paperTask(editor) };
      const other = this.publisher(); if (other && (this.forKettle.length || (this.slot === 2 && !this.nightKettle && (this.thoughts >= this.focus / 2 || !this.nextMind())))) return { kind: 'kettle', who: other, task: this.paperTask(other, true) };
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
      if (j.kind === 'ballot') {
        const key = j.about + '/' + j.who.id; this.voting.add(key); o.started?.(); let vote: Vote | null = null;
        try { vote = await mind.vote({ persona: j.who.persona, now: this.describe(j.who), question: j.question, options: j.options, ...(j.say ? { say: j.say } : {}) }); if (!j.options.includes(vote.choice)) vote = null; silent = 0; } catch (e) { if (e instanceof MindStopped) { stop = e; this.voting.delete(key); return; } silent++; }
        this.voting.delete(key); if (silent <= 3) record({ type: 'ballot', about: j.about, id: j.who.id, vote }); return;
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
  private release(j: Exclude<Task, { kind: 'read' | 'ballot' }>): void { if (j.kind === 'mind') this.thinking.delete(j.who.id); else this.writing = false; }

  /** What a rule comes down to, which soon gets around with it. */
  private meaning(id: string): string { const m = this.laws.find(l => l.id === id)?.measures; return m?.length ? ` (In practice: ${m.map(x => inWords(x)).join('. ')}.)` : ''; }

  private speechTask(p: Resident): string {
    const laws = this.laws.filter(l => this.forSpeech.includes(l.id));
    return `You are an official, and right now you must stand in the square and tell the town about the ruler’s decision:\n${laws.map(l => `“${l.text}”${this.meaning(l.id)}`).join('\n')}\n\nWhat you privately think of the ruler, from 0 to 10: ${p.rulerPrivate}. Write the speech you give, as this person: how clearly, warmly or reluctantly you put it is up to you. Don’t invent measures that aren’t in the decision. The ruler has no other name or title: say “the ruler”. The headline is one line saying what the speech was about. The body is the speech, under 50 easy words, in short sentences.`;
  }
  /** Whoever runs The Free Voice: someone schooled who doesn't work for the ruler. Without a free press, nobody does. */
  private publisher(): Resident | undefined {
    if (this.form.press !== 'free') return undefined; const works = (p: Resident | undefined): p is Resident => !!p?.alive && p.here && !p.jailed && !['official', 'police', 'judge', 'editor', 'soldier'].includes(p.job);
    const now = this.people[this.kettle]; if (works(now)) return now;
    const next = this.residents.filter(works).sort((a, b) => b.school + hash(this.config.seed, b.id, 23, 0) * 0.5 - a.school - hash(this.config.seed, a.id, 23, 0) * 0.5)[0]; return next; // only brew() writes it down, so a town read back from its journal is the same
  }
  /** Which papers someone picks up: the one that suits how they see the ruler, or both if they read a lot. */
  private reads(p: Resident, paper: Edition['paper']): boolean { return p.readsPaper && !p.jailed && (this.form.press !== 'free' || p.job === 'editor' || p.id === this.kettle || p.school > 0.85 || (paper === 'kettle') === (p.rulerPrivate < 5 || (p.rulerPrivate === 5 && p.id % 2 === 0))); }
  private paperTask(p: Resident, kettle = false): string {
    const ids = kettle ? this.forKettle : this.forPaper, laws = this.laws.filter(l => ids.includes(l.id)), seen = this.events.filter(e => e.day === this.day && !['say', 'decree', 'paper', 'stance', 'tie', 'vote'].includes(e.kind)).slice(-20), name = kettle ? 'The Free Voice, the independent newspaper you print yourself' : 'the Town News, the town hall’s newspaper';
    return `Write ${laws.length ? `a special edition of ${name}, out within the hour` : `tomorrow’s edition of ${name}, for day ${this.day + 1}`}.\n${laws.length ? 'Statement from the ruler’s office:\n' + laws.map(l => `“${l.text}”${this.meaning(l.id)}`).join('\n') : 'There is no statement from the ruler’s office.'}\nWhat reached the newsroom today:\n${seen.map(e => '- ' + text(e.text, 260)).join('\n') || '- Nothing out of the ordinary.'}\n\n${kettle ? `Nobody tells you what to print. You choose what leads, what you leave out and what you think of it, and it needn’t be against the ruler or for them. What you privately think of the ruler, from 0 to 10: ${p.rulerPrivate}.` : this.settings.freePress ? `The press is free: you choose what leads, what you leave out and what you think of it. What you privately think of the ruler, from 0 to 10: ${p.rulerPrivate}.` : 'The ruler’s office controls the paper. Criticism of the ruler won’t be printed, and a statement must lead.'} Use only what is listed here. The ruler has no other name or title: write “the ruler”. If there is a statement, say what was decided. The headline is one line. The body is under 60 easy words, in short sentences. Say who did what and why it matters. A child must be able to follow it.`;
  }

  /** Make one thing happen. Uses only the entry and the town, so replaying gives the same history. */
  apply(e: Happening): void {
    this.ticks++;
    if (e.type === 'end') { this.endSlot(); return; }
    if (e.type === 'read') { this.read(e.law, e.reading); return; }
    if (e.type === 'ballot') { this.ballot(e.about, e.id, e.vote); return; }
    if (e.type === 'write') { if (e.kind === 'speech') this.speech(e.writing); else if (e.kind === 'paper') this.paper(e.writing); else this.brew(e.writing); }
    else {
      const p = this.people[e.id]!, d = e.decision; this.thoughts++; p.thoughtAt = this.turn;
      if (d && p.alive && p.here) {
        this.minding = { id: p.id, seen: p.inbox.filter(i => i.n <= e.seen) }; const cue = this.cue(); p.inbox = p.inbox.filter(i => i.n > e.seen); const from = this.events.length; p.protesting = false; this.absorb(p, d);
        const say = d.say[0], h = p.heard.at(-1); if (h && d.stance !== 'none') { if (h.stance !== d.stance) this.event('stance', `${p.name} ${{ support: 'likes', obey: 'will follow', break_secretly: 'will secretly break', fight_openly: 'will fight' }[d.stance]} the rule`, p, { law: h.law, because: this.decreed(h.law), why: `“${h.words}”` }); h.stance = d.stance; }
        for (const s of d.say.slice(0, 2)) this.speak(p, s.to, text(plain(s.words), 400), d.passes_on);
        for (const a of d.actions.slice(0, 2)) if (p.alive && p.here) this.act(p, a);
        const mine = this.events.slice(from).filter(x => x.who === p.id); for (const x of mine) x.voiced = true;
        this.voices.push({ n: this.ticks, id: p.id, day: this.day, slot: this.slot, thought: p.thought, feeling: p.feeling, to: say ? text(say.to, 60) : '', words: p.words, law: h?.law ?? '', stance: h?.stance ?? 'none', does: mine.filter(x => x.kind !== 'say' && x.kind !== 'stance').map(x => x.text), ids: mine.map(x => x.id), because: cue?.event ?? -1, why: cue?.text ?? '' });
        if (this.voices.length > 400) this.voices.shift(); this.minding = null;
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
      this.hear(q, l.id, 'word of mouth', p.name, words); this.tell(q, `${p.name} tells you the news (${l.id}): “${words}”`, 7, this.decreed(l.id));
    }
  }

  private absorb(p: Resident, d: Decision): void {
    p.thought = text(plain(d.thought), 500); p.feeling = d.feeling; p.words = text(plain(d.say[0]?.words ?? ''), 400);
    p.rulerPrivate = Math.round(clip(d.ruler_private, 0, 10)); p.rulerPublic = Math.round(clip(d.ruler_public, 0, 10));
    p.plan = text(plain(d.plan), 300); p.day = { ...d.day };
    if (!p.jailed && p.place !== 'jail') this.go(p, p.day[SLOTS[this.slot]!]);
    for (const t of d.people.slice(0, 5)) { const q = this.find(t.name); if (q && q !== p) { const was = p.ties.get(q.id) ?? 0, now = clip(was + clip(t.change, -2, 2), -10, 10); p.ties.set(q.id, now); if (was < 7 && now >= 7) this.event('tie', `${p.name} is now very close to ${q.name}`, p, { to: q.id }); else if (was > -4 && now <= -4) this.event('tie', `${p.name} is no longer friends with ${q.name}`, p, { to: q.id }); } }
    const memory = text(plain(d.remember), 300);
    if (memory) this.memorise(p, memory, clip(d.importance, 1, 10));
  }
  memorise(p: Resident, line: string, weight: number): void {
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
    this.event('say', all ? `${p.name} to everyone nearby: “${words}”` : `${p.name} to ${one!.name}: “${words}”`, p, one ? { to: one.id } : {}); const spoken = this.events.length - 1;
    for (const q of listeners) {
      this.tell(q, all ? `${p.name} says to everyone nearby: “${words}”` : `${p.name} ${q.place === p.place ? 'says to you' : 'sends word to you'}: “${words}”`, all ? 4 : 6, spoken);
      for (const l of laws) this.hear(q, l.id, 'word of mouth', p.name, words);
      if (!q.ties.has(p.id)) q.ties.set(p.id, 0);
      if (!p.ties.has(q.id)) p.ties.set(q.id, 0);
    }
  }

  private act(p: Resident, a: Decision['actions'][number]): void {
    const q = this.find(a.target), here = !!q && q !== p && q.place === p.place, detail = text(plain(a.detail), 200), free = p.place !== 'jail';
    const latest = () => this.events.length - 1, seen = (line: string, weight: number) => { for (const w of this.sample(p, this.around(p), 8)) this.tell(w, line, weight, latest()); };
    switch (a.kind) {
      case 'give': { const n = Math.floor(clip(a.amount, 0, p.money)); if (q && q !== p && n > 0) { p.money -= n; q.money += n; this.event('deed', `${p.name} gave ${n} coins to ${q.name}`, p, { to: q.id, effect: 'gained' }); this.tell(q, `${p.name} gives you ${n} coins. ${detail}`, 6, latest()); } break; }
      case 'help': if (q && q !== p) { this.event('deed', `${p.name} helped ${q.name}${detail ? ': ' + detail : ''}`, p, { to: q.id, effect: 'gained' }); this.tell(q, `${p.name} helps you: ${detail}`, 5, latest()); q.health = Math.min(1, q.health + 0.02); } break;
      case 'steal': {
        if (!here || !free) break;
        const n = Math.floor(Math.min(clip(a.amount, 0, 60), q.money * 0.5)), noticed = this.luck(p.id, 2) < 0.4, works = this.luck(p.id, 3) < 0.7;
        if (works && n > 0) { p.money += n; q.money -= n; }
        this.event('crime', `${p.name} ${works && n > 0 ? `stole ${n} coins from` : 'tried to steal from'} ${q.name}${noticed ? ' and was seen' : ''}`, p, { to: q.id, effect: 'hurt' });
        this.tell(p, works && n > 0 ? `You got away with ${n} coins${noticed ? ', but someone saw you' : ''}.` : 'Your attempt to steal failed.', 5);
        if (works && n > 0 || noticed) this.tell(q, noticed ? `You catch ${p.name} ${works && n > 0 ? `making off with ${n} of your coins` : 'trying to steal from you'}.` : `${n} coins are missing from your purse. You don’t know who took them.`, 8, latest());
        if (noticed) seen(`You see ${p.name} stealing from ${q.name}.`, 7);
        break;
      }
      case 'attack': {
        if (!here || !free) break;
        q.health -= 0.15 + 0.3 * this.luck(p.id, 4);
        if (q.health <= 0) { this.event('crime', `${p.name} killed ${q.name}`, p, { to: q.id, effect: 'hurt' }); seen(`${p.name} has killed ${q.name}.`, 10); this.remove(q, `${q.name} was killed by ${p.name}`, true); }
        else { this.event('crime', `${p.name} attacked ${q.name}`, p, { to: q.id, effect: 'hurt' }); this.tell(q, `${p.name} attacks you. You are hurt.`, 10, latest()); seen(`${p.name} attacks ${q.name}.`, 8); }
        break;
      }
      case 'protest': if (p.place === 'square') { p.protesting = true; this.event('protest', `${p.name} protested in the square${detail ? ': ' + detail : ''}`, p); seen(`${p.name} is protesting: ${detail}`, 5); } break;
      case 'found_group': { const name = text(a.target, 60); if (name && !this.groups.some(g => g.name.toLowerCase() === name.toLowerCase()) && !this.byName.has(name.toLowerCase())) { this.groups.push({ name, aim: detail, founder: p.id, day: this.day }); p.groups.push(name); this.event('group', `${p.name} started a group, ${name}${detail ? ': ' + detail : ''}`, p); seen(`${p.name} has started ${name}: ${detail}`, 5); } break; }
      case 'join_group': { const g = this.groups.find(g => g.name.toLowerCase() === a.target.trim().toLowerCase()); if (g && !p.groups.includes(g.name)) { p.groups.push(g.name); this.event('group', `${p.name} joined ${g.name}`, p); for (const m of this.residents) if (m !== p && m.groups.includes(g.name)) this.tell(m, `${p.name} has joined ${g.name}.`, 3); } break; }
      case 'leave_group': { const g = p.groups.find(g => g.toLowerCase() === a.target.trim().toLowerCase()); if (g) { p.groups = p.groups.filter(x => x !== g); this.event('group', `${p.name} left ${g}`, p); } break; }
      case 'seek_work': if (p.job === 'none') this.hire(p, a.target + ' ' + detail); break;
      case 'worship': {
        if (p.faith === 'no faith' || !free) break;
        if (!this.order.faiths.has(p.faith)) { this.event('faith', `${p.name} ${p.place === 'temple' ? 'prayed at the prayer house' : 'prayed'} (${p.faith})`, p); break; }
        const caught = this.luck(p.id, 11) < 0.35 ? this.sample(p, this.around(p), 3) : []; this.event('faith', `${p.name} secretly prayed (${p.faith}), which is not allowed${caught.length ? ', and someone saw it' : ''}`, p, this.forbids(p));
        for (const w of caught) this.tell(w, `You notice ${p.name} secretly keeping a prayer of their religion (${p.faith}), which is forbidden.`, 7, latest()); break;
      }
      case 'hide_faith': if (p.faith !== 'no faith' && !p.hides) { p.hides = true; this.event('faith', `${p.name} now hides their religion (${p.faith})`, p, this.forbids(p)); } break;
      case 'change_faith': { const f = FAITHS.find(f => f.name === groupOf(a.target))?.name; if (f && f !== p.faith) { this.event('faith', f === 'no faith' ? `${p.name} gave up ${p.faith}` : `${p.name} joined ${f}${p.faith === 'no faith' ? '' : ` and left ${p.faith}`}`, p, this.forbids(p)); this.spread(p, `${p.name} now follows ${f === 'no faith' ? 'no religion' : 'the ' + f}.`, 5); p.faith = f; p.hides = false; } break; }
      case 'quit_work': if (p.job !== 'none' && p.job !== 'retired' && this.meant(p, a.kind, 'You have told yourself you will give up your job for good. (Choose quit_work again tomorrow only if you truly mean it.)')) { this.event('life', `${p.name} gave up their job`, p); p.job = 'none'; p.lost = null; } break;
      case 'move_in_with': {
        if (!q || q === p || p.partner >= 0 || q.partner >= 0) break;
        const asked = this.proposals.get(`${q.id}>${p.id}`);
        if (asked !== undefined && this.day - asked <= 3) { p.partner = q.id; q.partner = p.id; this.proposals.delete(`${q.id}>${p.id}`); this.event('life', `${p.name} and ${q.name} moved in together`, p, { to: q.id, effect: 'gained' }); this.tell(q, `${p.name} says yes: you live together now.`, 9, latest()); }
        else { this.proposals.set(`${p.id}>${q.id}`, this.day); this.tell(q, `${p.name} asks you to live together. (To say yes, choose move_in_with and their name.)`, 9); }
        break;
      }
      case 'split_up': if (p.partner >= 0) { const x = this.people[p.partner]!; p.partner = -1; x.partner = -1; this.event('life', `${p.name} left ${x.name}`, p, { to: x.id, effect: 'hurt' }); this.tell(x, `${p.name} has left you.`, 10, latest()); } break;
      case 'arrest': if (p.job === 'police' && free && q && q !== p && !q.jailed) this.jail(p, q, clip(a.amount, 1, 60), detail); break;
      case 'sentence': if (p.job === 'judge' && this.form.court === 'independent' && q?.jailed) { q.jailed = Math.round(clip(a.amount, 1, 60)); this.event('police', `Judge ${p.name} sentenced ${q.name} to ${q.jailed} days${detail ? ': ' + detail : ''}`, p, { to: q.id, because: this.last('police', q.id) }); this.tell(q, `The judge, ${p.name}, sentences you to ${q.jailed} days in jail. ${detail}`, 10, latest()); } break;
      case 'release': if ((p.job === 'police' || (p.job === 'judge' && this.form.court === 'independent')) && q?.jailed) { q.jailed = 0; q.place = 'home'; this.event('police', `${p.name} released ${q.name}`, p, { to: q.id, effect: 'gained', because: this.last('police', q.id) }); this.tell(q, `${p.name} lets you go.`, 8, latest()); } break;
      case 'leave_town': if (free) {
        if (!this.meant(p, a.kind, 'You have told yourself you will leave Bellmere for good, and never come back. (Choose leave_town again tomorrow only if you truly mean it.)')) break;
        this.event('life', `${p.name} left Bellmere for good${detail ? ': ' + detail : ''}`, p); this.remove(p, `${p.name} has left Bellmere for good`, false);
      } break;
      case 'other': if (detail) { this.event('deed', `${p.name}: ${detail}`, p); seen(`${p.name}: ${detail}`, 4); } break;
    }
  }
  jail(p: Resident, q: Resident, days: number, detail: string, because = -1): void {
    q.jailed = Math.round(days); q.place = 'jail'; this.event('police', `${p.name} arrested ${q.name} for ${q.jailed} days${detail ? ': ' + detail : ''}`, p, { to: q.id, effect: 'hurt', ...(because >= 0 ? { because } : {}) }); const jailing = this.events.length - 1; this.tell(q, `${p.name} arrests you. ${q.jailed} days in jail. ${detail}`, 10, jailing); this.spread(q, `${q.name} has been jailed for ${q.jailed} days by ${p.name}: ${detail}`, 7, jailing); this.trials.push({ id: q.id, by: p.id, days: q.jailed, why: detail, event: jailing });
        for (const c of this.residents) if (c.job === 'judge' || c.job === 'lawyer') this.tell(c, `${p.name} of the police has jailed ${q.name} for ${q.jailed} days: ${detail || 'no reason given'}. ${c.job === 'judge' ? this.form.court === 'ruler' ? 'The ruler decides about it, not you.' : 'It is for you to decide.' : 'You could speak to the judge for them.'}`, 8, jailing);
  }
  /** Someone looks for work. They get what they asked for if there is a place and they have the schooling, or else whatever is open. */
  private hire(p: Resident, wish: string): void {
    const w = wish.toLowerCase(), count = (j: Job) => this.people.filter(q => q.alive && q.here && q.job === j).length;
    const open = (Object.keys(TRADES) as Job[]).filter(j => TRADES[j].pay > 0 && (OPEN_JOBS.includes(j) || (TRADES[j].learned && p.school > 0.7)) && !this.barred(p, j) && count(j) < Math.max(TRADES[j].min, Math.round(TRADES[j].share * this.config.size)) + (OPEN_JOBS.includes(j) && this.works > this.config.size * 15 ? 2 : 0));
    const asked = open.find(j => w.includes(j) || w.includes(TRADES[j].title)), job = asked ?? open.filter(j => OPEN_JOBS.includes(j))[Math.floor(this.luck(p.id, 12) * open.filter(j => OPEN_JOBS.includes(j)).length)];
    if (!job) { this.tell(p, 'You looked for work, but nobody will take you on.', 7); return; }
    if (!this.order.equal && p.rank === 'Lowest class' && (job === 'market' || job === 'tavern' || TRADES[job].learned) && this.luck(p.id, 13) < 0.6) { this.tell(p, `You asked for work as ${tradeOf(job)}. They turned you away, and you could tell it was because of the class you were born into.`, 8); return; }
    p.job = job; p.lost = null; const place = TRADES[job].place; p.day = { morning: place, afternoon: place, evening: 'home' }; this.tell(p, `You found work: you ${TRADES[job].does}.`, 7); this.event('life', `${p.name} found a job as ${tradeOf(job)}`, p, { effect: 'gained' });
  }
  private forbids(p: Resident): Link { const law = this.order.faiths.get(p.faith); return law && p.heard.some(h => h.law === law.id) ? { law: law.id, because: this.decreed(law.id), why: `“${law.text}”` } : {}; }
  /** Thinking of leaving town, but not gone. */
  restless(p: Resident): boolean { const d = this.intentions.get(`${p.id}/leave_town`); return d !== undefined && this.day - d <= 5; }
  /** Nobody ends a job or a life in town on a whim. It takes meaning it on two different days. */
  private meant(p: Resident, what: string, thought: string): boolean {
    const key = `${p.id}/${what}`, since = this.intentions.get(key); if (since === this.day) return false;
    if (since !== undefined && this.day - since <= 5) { this.intentions.delete(key); return true; }
    this.intentions.set(key, this.day); this.tell(p, thought, 6); return false;
  }
  /** News of someone reaches the people close to them. */
  spread(about: Resident, line: string, weight: number, event = this.events.length - 1): void { for (const q of this.residents) if (q !== about && ((q.ties.get(about.id) ?? 0) >= 3 || q.partner === about.id)) this.tell(q, line, weight, event); }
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
      const public_ = T.public ? !(this.form.school === 'paid' && T.place === 'school') : this.form.owners === 'state', due = this.pay(p), rate = this.order.tax.filter(t => belongs(p, t.group)).at(-1)?.amount ?? this.settings.tax, gross = Math.min(due, Math.max(0, public_ ? this.treasury : this.works)), tax = gross * rate / 100;
      if (public_) this.treasury -= gross; else this.works -= gross;
      p.money += gross - tax; this.treasury += tax; p.energy -= 0.09; this.wages += gross; this.worked.add(p.job);
      this.stock += T.makes * (0.5 + p.health / 2) * (0.6 + 0.4 * Math.max(0, p.energy));
      if (gross < due) this.tell(p, `You were paid only ${gross.toFixed(1)} coins for the half day. There is no more money in the till.`, 7);
      if (p.taxSeen >= 0 && p.taxSeen !== rate) this.tell(p, `Your pay is different: ${tax.toFixed(1)} of ${gross.toFixed(1)} coins went to the ruler. It used to be ${(gross * p.taxSeen / 100).toFixed(1)}.`, 8);
      p.taxSeen = rate;
    }
  }

  private pay(p: Resident): number { return HALF_DAY_PAY * (p.job === 'student' ? (this.form.school === 'paid' ? 0 : TRADES.student.pay) : this.form.owners === 'state' ? 1 : TRADES[p.job].pay) * (this.order.wage.get(p.job) ?? this.order.wage.get('none') ?? 1); }

  private readNotices(): void {
    for (const l of this.laws) if (l.notice && inForce(l) && this.day - l.day < 5) for (const p of this.residents) // a notice on the board, for those who pass it
      if ((p.place === 'square' || p.place === 'hall' || p.place === 'market') && !p.heard.some(h => h.law === l.id)) { this.hear(p, l.id, 'notice', 'the board', l.text); this.tell(p, `On the notice board you read a new rule (${l.id}): “${l.text}”`, 8, this.decreed(l.id)); }
  }
  /** The bell rings: whoever is out comes to the square, and so do some of the others. */
  private speech(w: Writing | null): void {
    const ids = this.forSpeech, p = this.residents.find(q => q.job === 'official' && !q.jailed); this.forSpeech = []; if (!p) return;
    const words = text(w?.body || this.laws.filter(l => ids.includes(l.id)).map(l => l.text).join(' '), 700); // without a speech of their own, they read out the decree
    p.place = 'square';
    for (const q of this.residents) if (!q.jailed && q.place !== 'square' && this.luck(q.id, 9) < (q.place === 'home' || q.place === 'work' ? 0.25 : 0.8)) q.place = 'square';
    const crowd = this.residents.filter(q => q !== p && q.place === 'square');
    this.event('speech', `${p.name} spoke in the square to ${crowd.length} ${crowd.length === 1 ? 'person' : 'people'}: “${words}”`, p, { law: ids.at(-1) ?? '', because: this.decreed(ids.at(-1) ?? '') });
    for (const q of crowd) { for (const id of ids) this.hear(q, id, 'speech', p.name, words); this.tell(q, `${p.name}, an official, speaks to the crowd in the square (${ids.join(', ')}): “${words}”`, 9, this.events.length - 1); }
  }
  /** A special edition when there is a statement, or tomorrow's paper. */
  private paper(w: Writing | null): void {
    const ids = this.forPaper, editor = this.residents.find(q => q.job === 'editor' && !q.jailed); this.forPaper = []; if (!ids.length) this.nightPaper = true; if (!editor) return;
    if (!w) { if (!ids.length) return; w = { headline: 'The ruler has decided', body: this.laws.filter(l => ids.includes(l.id)).map(l => l.text).join(' ') }; }
    const e = { day: ids.length ? this.day : this.day + 1, headline: text(w.headline, 160), body: text(w.body, 900), editor: editor.name, paper: 'post' as const }; this.papers.push(e);
    this.event('paper', `The Town News: ${e.headline}`, editor, ids.length ? { law: ids.at(-1)!, because: this.decreed(ids.at(-1)!) } : {});
    for (const p of this.residents) if (this.kettle < 0 ? p.readsPaper && !p.jailed : this.reads(p, 'post')) { for (const id of ids) this.hear(p, id, 'paper', 'the Town News', e.headline + '. ' + e.body); this.tell(p, `You read the Town News${ids.length ? ` (${ids.join(', ')})` : ''}. “${e.headline}. ${e.body}”`, ids.length ? 8 : 4, this.events.length - 1); }
  }

  private brew(w: Writing | null): void {
    const ids = this.forKettle, by = this.publisher(); this.forKettle = []; if (!ids.length) this.nightKettle = true; if (!w || !by) return; this.kettle = by.id;
    const e = { day: ids.length ? this.day : this.day + 1, headline: text(w.headline, 160), body: text(w.body, 900), editor: by.name, paper: 'kettle' as const }; this.papers.push(e);
    this.event('paper', `The Free Voice: ${e.headline}`, by, ids.length ? { law: ids.at(-1)!, because: this.decreed(ids.at(-1)!) } : {});
    for (const p of this.residents) if (this.reads(p, 'kettle')) { for (const id of ids) this.hear(p, id, 'paper', 'The Free Voice', e.headline + '. ' + e.body); this.tell(p, `You read The Free Voice${ids.length ? ` (${ids.join(', ')})` : ''}. “${e.headline}. ${e.body}”`, ids.length ? 8 : 4, this.events.length - 1); }
  }

  private endSlot(): void {
    this.forKettle = []; this.trials = this.trials.filter(c => this.people[c.id]!.jailed && this.people[c.id]!.alive);
    if (this.election) { this.election.asked = 0; if (this.day * 3 + this.slot >= this.election.until) this.closeElection(); }
    this.earn(); if (this.slot < 2) this.readNotices();
    if (this.slot === 2) this.night(); else this.slot++;
    for (const p of this.residents) if (!p.jailed) { const next = p.day[SLOTS[this.slot]!]; if (next !== 'square') p.protesting = false; this.go(p, next); }
    this.levy.tick(); this.turn++; this.thoughts = 0;
  }

  private night(): void {
    const live = this.residents, S = this.settings;
    for (const p of live) {
      if (p.place === 'tavern' && p.money >= TAVERN && p.job !== 'tavern') { p.money -= TAVERN; this.works += TAVERN; }
      if (p.job === 'retired' || ((this.form.support === 'all' || (p.job === 'none' && this.form.support === 'work')) && S.benefit > 0)) { const n = Math.min((p.job === 'retired' ? 5 : 0) + (this.form.support === 'all' || p.job === 'none' ? S.benefit : 0), Math.max(0, this.treasury)); this.treasury -= n; p.money += n; }
      if (p.job === 'student' && this.form.school === 'paid' && !p.jailed) { if (p.money >= 2) { p.money -= 2; this.works += 2; } else { p.job = 'none'; const law = this.laws.findLast(l => inForce(l) && l.form.school === 'paid'); this.event('life', `${p.name} had to leave school, because they couldn’t pay for it`, p, { ...(law ? { law: law.id, because: this.decreed(law.id) } : {}), effect: 'hurt' }); this.tell(p, 'You couldn’t pay for school, so you had to leave.', 9, this.events.length - 1); } }
      for (const d of this.order.daily) if (belongs(p, d.group)) { const n = Math.min(d.amount, Math.max(0, this.treasury)); this.treasury -= n; p.money += n; }
      if (p.money > 25 && !p.jailed) { const n = (p.money - 25) * 0.12; p.money -= n; this.works += n; } // clothes, repairs, treats: what people have, they partly spend
      if (p.health < 0.6 && (this.worked.has('doctor') || this.worked.has('nurse'))) p.health += 0.04;
      if (p.job === 'student' && this.worked.has('teacher') && !p.jailed) p.school = Math.min(1, p.school + 0.01);
      // Buying the day's food is habit. Whether there is money or food to buy is the world's business.
      const state = S.freeFood && this.treasury >= FOOD_PRICE, can = this.stock >= 1 && (p.jailed > 0 || state || p.money >= FOOD_PRICE);
      if (can) { this.stock--; if (p.jailed || state) { const n = Math.min(FOOD_PRICE, this.treasury); this.treasury -= n; this.works += n; } else { p.money -= FOOD_PRICE; this.works += FOOD_PRICE; } p.hungry = 0; p.health = Math.min(1, p.health + 0.015); }
      else { p.hungry++; p.health -= 0.03 * Math.min(4, p.hungry); this.tell(p, this.stock < 1 ? 'There was no food left at the market. You went to bed hungry.' : 'You couldn’t afford food today. You went to bed hungry.', 7); }
      p.energy = clip(p.energy + (p.place === 'tavern' ? 0.14 : 0.2), 0, 1);
      if (p.jailed && --p.jailed === 0) { p.place = 'home'; this.event('police', `${p.name} was released from jail`, p, { to: p.id, effect: 'gained', because: this.last('police', p.id) }); this.tell(p, 'Your time in jail is over. You are free.', 8, this.events.length - 1); }
      if (p.health <= 0) { this.event('life', `${p.name} died`, p); this.remove(p, `${p.name} has died`, true); }
      else if (p.age > 60 && this.luck(p.id, 5) < 0.00006 * Math.max(1, p.age - 60)) { this.event('life', `${p.name} died in their sleep, aged ${p.age}`, p); this.remove(p, `${p.name} has died in their sleep`, true); }
    }
    this.levy.night();
    const spare = Math.max(0, this.works - this.config.size * (this.form.owners === 'state' ? 5 : 20)), shared = this.form.owners === 'shared' ? live.filter(p => p.alive && p.here && !TRADES[p.job].public && TRADES[p.job].pay > 0 && !p.jailed) : [];
    const rent = spare * (this.form.owners === 'state' ? 1 : shared.length ? 0.05 : 0.15); this.works -= rent; this.treasury += rent; // shops and farms rent their land from the town, or belong to it
    if (shared.length) { const each = spare * 0.1 / shared.length; for (const p of shared) p.money += each; this.works -= spare * 0.1; }
    const extra = this.treasury - this.config.size * 40; if (extra > 0) { this.treasury -= extra * 0.1; this.works += extra * 0.1; } // public works
    this.stock = Math.min(this.stock * 0.98, this.config.size * 12);
    for (const p of this.residents) { p.track.push({ day: this.day, money: Math.round(p.money), health: p.health, priv: p.rulerPrivate, pub: p.rulerPublic }); if (p.track.length > 60) p.track.shift(); }
    this.made = this.wages; this.history.push(this.figures(this.day)); if (this.history.length > 400) this.history.splice(1, 1); this.wages = 0; this.worked.clear();
    this.unrest(live);

    this.day++; this.slot = 0; this.nightPaper = false; this.nightKettle = false;
    if (this.form.rule === 'elected' && !this.election && (this.day >= this.nextElection || !this.sitting().length)) this.callElection();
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
    this.protestDays = 0; this.event('fall', 'After three days of big protests, the crowd took the town hall and removed the council', null); if (this.form.rule !== 'ruler') { this.seats = []; if (this.form.rule === 'elected') this.callElection(); }
    for (const p of live) { if (p.job === 'official') { p.job = 'none'; this.tell(p, 'The council has fallen. You have lost your office.', 10); } else this.tell(p, 'After three days of mass protest, the council has fallen.', 9); }
    const able = live.filter(p => p.alive && p.here && !p.jailed && p.job !== 'police' && p.job !== 'editor' && p.job !== 'official').sort((a, b) => this.fans(b) - this.fans(a) || a.id - b.id).slice(0, Math.max(2, Math.round(this.config.size / 60)));
    for (const p of able) { p.job = 'official'; p.lost = null; this.event('life', `${p.name} was put on the council by the crowd`, p); this.tell(p, 'The crowd has put you on the council.', 10); }
  }
  private fans(p: Resident): number { let n = 0; for (const q of this.people) if ((q.ties.get(p.id) ?? 0) >= 3 && q.alive && q.here) n++; return n; }
}

/** Rebuild a town from its journal. */
export function replay(entries: Entry[]): Civilization {
  const [first, ...rest] = entries;
  if (first?.type !== 'town' || first.version !== JOURNAL_VERSION) throw new Error('This journal was not written by this version of the town');
  const town = new Civilization(first.config);
  for (const e of rest) if (e.type === 'announce') town.announce(e.announcement); else if (e.type === 'appoint' || e.type === 'jail' || e.type === 'overrule' || ofCase(e)) town.rule(e); else if (e.type !== 'town') town.apply(e);
  return town;
}
