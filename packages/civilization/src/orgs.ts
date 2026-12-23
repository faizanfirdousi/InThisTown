/* Groups that can really do things. A business, a union, a party, a gang, an aid group and a club are one and the same here:
   money of their own, someone who leads, members who owe something, things they own, and a name that people trust or don't.
   They differ only in what they can decide. Every decision is somebody's own: the leader's, a member's, a banker's, an official's. */
import { hash } from '@inthistown/engine';
import { THINKS, isChild } from './families.ts';
import type { Act, Aim, Vote } from './mind.ts';
import type { Resident } from './people.ts';
import { TRADES, tradeOf } from './society.ts';
import type { Job } from './society.ts';
import { crowns, plain, text } from './text.ts';
import type { Civilization } from './world.ts';

export type OrgKind = 'business' | 'union' | 'party' | 'faith' | 'gang' | 'aid' | 'paper' | 'club';
export const ORGS: Record<OrgKind, string> = { business: 'business', union: 'workers’ union', party: 'party', faith: 'prayer group', gang: 'gang', aid: 'aid group', paper: 'newspaper', club: 'club' };
export interface Firm { sells: string; price: number; /** Coins a day for each worker. */ wage: number; staff: number[]; loan: number; /** Customers and profit each day, newest last. */ sales: number[]; profit: number[]; /** Evenings in a row without money for the bills. */ short: number; /** Since when they have worked for less than they earn. */ hired: number }
export interface Strike { n: number; since: number; jobs: Job[]; out: number[]; asked: number[]; /** Whose decision it is to pay more. */ boss: number; from: number }
export interface Group { name: string; aim: string; founder: number; day: number; kind: OrgKind; leader: number; till: number; /** Coins a day each member owes. */ dues: number; behind: Record<number, number>; /** What the town thinks of it, 0 to 100. */ trust: number; assets: string[]; /** The day of the last meeting. */ met: number; ended: number | null; why: string; firm: Firm | null; strike: Strike | null }
/** Something a group asks the ruler for. */
export interface Petition { id: number; group: string; by: number; text: string; day: number; backers: number; state: 'open' | 'yes' | 'no'; event: number; /** The day the ruler answered. */ answered?: number; /** Whether a yes was followed by a rule. */ kept?: boolean }
type AskKind = 'invite' | 'strike' | 'pay' | 'loan';
interface Ask { n: number; g: number; kind: AskKind; who: number; amount: number; turn: number; said: string }
interface Question { about: string; who: Resident; question: string; options: string[]; say: string }
export type Reply = { type: 'reply'; petition: number; yes: boolean };

const YES = 'yes', NO = 'no', JOIN = 'stop work with them', WORK = 'go on working', PAY = 'pay 20% more', DENY = 'refuse', FORCE = 'ask the police to end it', RENT = 1, CROWD = 10;
type Choice = 'nothing' | 'recruit' | 'dues_up' | 'dues_off' | 'share' | 'help' | 'tell' | 'petition' | 'strike' | 'strike_end' | 'rob' | 'price_up' | 'price_down' | 'hire' | 'fire' | 'wage_up' | 'borrow' | 'draw' | 'end';
const LINES: Record<Choice, string> = { nothing: 'leave things as they are', recruit: 'invite someone new', dues_up: 'ask each member for one more coin a day', dues_off: 'stop asking members for money', share: 'share the money among the members', help: 'use the money to help members who have too little', tell: 'tell the whole town something', petition: 'ask the ruler for something', strike: 'stop work together until pay is higher', strike_end: 'end the strike and go back to work', rob: 'make a shop owner pay you, or else', price_up: 'raise the price by 1 coin', price_down: 'lower the price by 1 coin', hire: 'hire someone', fire: 'let one worker go', wage_up: 'pay the workers 1 coin more a day', borrow: 'ask the bank for a loan', draw: 'take most of the money home', end: 'close it for good' };
const BY_AIM: Partial<Record<Aim, Choice>> = { recruit: 'recruit', ask_money: 'dues_up', share_money: 'share', help_members: 'help', petition: 'petition', strike: 'strike', tell_town: 'tell', hire: 'hire', borrow: 'borrow' };
const kindOf = (words: string): OrgKind => /\bunion|workers?\b/i.test(words) ? 'union' : /\bparty\b|elect|council|vote/i.test(words) ? 'party' : /\bgang\b|mafia|thie(f|ves)|\brob|smuggl|crew\b/i.test(words) ? 'gang' : /pray|faith|worship|temple|church|mosque|holy/i.test(words) ? 'faith' : /\baid\b|help|poor|feed|care|support/i.test(words) ? 'aid' : /newspaper|\bnews\b|\bpress\b|\btruth/i.test(words) ? 'paper' : 'club';

export class Orgs {
  /** True once people here decide things in the new way. Until then groups stay what they were. */
  awake = false;
  petitions: Petition[] = [];
  /** Pay rises that were won, by job. */
  raises = new Map<Job, number>();
  private asks: Ask[] = []; private n = 0; private t: Civilization;
  constructor(t: Civilization) { this.t = t; }

  private person(i: number): Resident { return this.t.people[i]!; }
  private there(i: number): boolean { const p = this.t.people[i]; return !!p && p.alive && p.here && !p.jailed; }
  private luck(a: number, k: number): number { return hash(this.t.config.seed, a, this.t.turn, 9600 + k); }
  find(name: string): Group | undefined { const w = name.trim().toLowerCase(); return w ? this.t.groups.find(g => g.ended === null && g.name.toLowerCase() === w) : undefined; }
  members(g: Group): Resident[] { return g.ended !== null ? [] : this.t.residents.filter(p => p.groups.includes(g.name)); }
  of(p: Resident): Group[] { return this.t.groups.filter(g => g.ended === null && p.groups.includes(g.name)); }
  leads(p: Resident): Group | undefined { return this.t.groups.find(g => g.ended === null && g.firm && g.leader === p.id); }
  /** The business someone works in, as its owner or for a wage. */
  firm(p: Resident): Group | undefined { return this.awake ? this.t.groups.find(g => g.firm && g.ended === null && (g.leader === p.id || g.firm.staff.includes(p.id))) : undefined; }
  striking(p: Resident): boolean { return this.awake && this.t.groups.some(g => g.ended === null && g.strike?.out.includes(p.id)); }
  money(): number { return this.t.groups.reduce((a, g) => a + g.till, 0); }
  raise(p: Resident): number { return this.raises.get(p.job) ?? 1; }
  private books(g: Group, p: Resident): string { const f = g.firm, m = this.members(g).length; return f ? `It sells ${f.sells} for ${crowns(f.price)}. Lately ${Math.round(avg(f.sales))} people bought something each day, and it made about ${avg(f.profit).toFixed(1)} coins a day after costs. ${f.staff.length ? `${f.staff.map(i => this.person(i).name).join(', ')} work there for ${crowns(f.wage)} a day.` : 'Nobody works there for you.'} It has ${crowns(Math.floor(g.till))}${f.loan ? ` and owes the bank ${crowns(Math.ceil(f.loan))}` : ''}.` : `It is a ${ORGS[g.kind]} with ${m} ${m === 1 ? 'member' : 'members'}${g.leader === p.id ? '' : `, led by ${this.person(g.leader).name}`}. It has ${crowns(Math.floor(g.till))}. ${g.dues ? `Each member owes ${crowns(g.dues)} a day.` : 'Members pay nothing.'}`; }

  /* ------------------------------------------------ how one begins */
  make(name: string, aim: string, founder: number): Group { const g: Group = { name, aim, founder, day: this.t.day, kind: kindOf(name + ' ' + aim), leader: founder, till: 0, dues: 0, behind: {}, trust: 50, assets: [], met: this.t.day, ended: null, why: '', firm: null, strike: null }; this.t.groups.push(g); return g; }
  /** Someone opens a business with their own money, and leaves their old job for it. */
  open(p: Resident, wish: string, amount: number, sells: string): void {
    const t = this.t, what = (sells || 'small useful things').replace(/^(a|an|the)\s+/i, '').replace(/\.$/, '').slice(0, 80); let name = text(wish, 50); if (!name || t.residents.some(q => q.name.toLowerCase() === name.toLowerCase())) name = `${p.name}’s shop`;
    const no = isChild(p) ? 'you are still a child' : p.jailed ? 'you are in jail' : this.leads(p) ? `you already own ${this.leads(p)!.name}` : t.groups.some(g => g.ended === null && g.name.toLowerCase() === name.toLowerCase()) ? `there already is a ${name}` : p.money < 20 ? `you need 20 coins and have ${Math.floor(p.money)}` : '', law = no ? undefined : t.barred(p, 'market');
    if (no || law) { t.tell(p, `You wanted to open ${name}, but ${no || `a rule (${law!.id}) doesn’t let you run a shop`}.`, 6); t.self.snag(p, `Could not open ${name}: ${no || 'a rule forbids it'}.`); return; }
    const n = Math.floor(Math.max(20, Math.min(amount > 0 ? amount : 40, p.money))), was = p.job, own = t.levy.shop(p.id), tools = 10; p.money -= n; t.works += tools; if (own) t.levy.shops = t.levy.shops.filter(s => s !== own);
    const g = this.make(name, what, p.id); g.kind = 'business'; g.till = n - tools; g.assets = ['tools and a stall']; g.firm = { sells: what, price: 3, wage: 7, staff: [], loan: own?.debt ?? 0, sales: [], profit: [], short: 0, hired: 0 }; p.groups.push(name);
    this.leaveFirm(p, g); p.job = 'market'; p.lost = null; p.day = { morning: 'market', afternoon: 'market', evening: 'home' }; const e = t.event('org', `${p.name} opened a business, ${name}, with ${crowns(n)}. It sells ${what}${was === 'none' || was === 'market' ? '' : `. They gave up their work as ${tradeOf(was)}`}`, p, { effect: 'gained' });
    t.memorise(p, `Opened my own business, ${name}`, 9); for (const q of t.residents) if (q !== p && q.age >= 6) t.tell(q, `${p.name} has opened ${name}. It sells ${what}.`, q.place === p.place ? 5 : 3, e.id); t.self.check(p);
  }
  private leaveFirm(p: Resident, but?: Group): void { for (const g of this.t.groups) if (g.firm && g !== but) g.firm.staff = g.firm.staff.filter(i => i !== p.id); }
  /** Someone starts to work in a business for a wage. */
  join(g: Group, p: Resident, wage: number): boolean {
    const f = g.firm; if (!f || g.ended !== null || f.staff.length >= 5 || this.leads(p) || this.t.barred(p, 'market')) return false; this.leaveFirm(p); f.staff.push(p.id); if (f.staff.length === 1 || wage > f.wage) f.wage = Math.round(Math.max(1, Math.min(25, wage)));
    p.job = 'market'; p.lost = null; p.day = { morning: 'market', afternoon: 'market', evening: 'home' }; if (!p.groups.includes(g.name)) p.groups.push(g.name); this.t.levy.shops = this.t.levy.shops.filter(s => s.owner !== p.id); return true;
  }
  /** Money someone puts into a group. */
  give(p: Resident, g: Group, amount: number, detail: string): void { const n = Math.floor(Math.max(0, Math.min(amount, p.money))); if (n < 1) return; p.money -= n; g.till += n; g.trust = Math.min(100, g.trust + 1); const e = this.t.event(g.firm ? 'org' : 'group', `${p.name} gave ${crowns(n)} to ${g.name}${detail ? `: ${detail}` : ''}`, p, { ...(g.leader === p.id ? {} : { to: g.leader }), effect: 'gained' }); if (g.leader !== p.id && this.there(g.leader)) this.t.tell(this.person(g.leader), `${e.text}.`, 6, e.id); }

  /* ------------------------------------------------ what it decides */
  /** What this group could do now. What makes no sense isn't offered. */
  private choices(g: Group): Choice[] {
    const all = this.members(g), lead = this.person(g.leader), out: Choice[] = ['nothing'], f = g.firm; if (g.strike) return ['nothing', 'strike_end', ...(g.till >= 5 ? ['help' as const] : []), 'petition'];
    if (f) { if (f.price < 9) out.push('price_up'); if (f.price > 1) out.push('price_down'); if (f.staff.length < 5 && this.candidate(g)) out.push('hire'); if (f.staff.length) out.push('fire', 'wage_up'); if (!f.loan && this.banker(lead)) out.push('borrow'); if (g.till > 25) out.push('draw'); out.push('end'); return out; }
    if (this.candidate(g)) out.push('recruit'); if (all.length > 1 && g.dues < 3) out.push('dues_up'); if (g.dues) out.push('dues_off'); if (g.till >= all.length * 2 && all.length > 1) out.push('share'); if (g.till >= 5 && all.some(p => p !== lead && p.money < 12)) out.push('help'); if (all.length > 1) out.push('petition'); if (g.till >= 5) out.push('tell');
    if (g.kind !== 'faith' && this.workers(g).length >= 2) out.push('strike'); if (g.kind === 'gang' && this.victim(g)) out.push('rob'); out.push('end'); return out;
  }
  private workers(g: Group): Resident[] { return this.members(g).filter(p => !isChild(p) && !p.jailed && TRADES[p.job].pay > 0 && p.job !== 'student' && this.leads(p) === undefined && !this.striking(p)); }
  /** Who might join: someone the members like. For a business, whoever has no work comes first. */
  private candidate(g: Group): Resident | undefined {
    const all = this.members(g), f = g.firm; return this.t.adults.filter(p => !p.jailed && !p.groups.includes(g.name) && p.job !== 'retired' && !this.asks.some(a => a.who === p.id) && (!f || (['none', 'cleaner', 'works', 'farmer', 'builder', 'driver', 'artist', 'student'].includes(p.job) && !this.firm(p) && !p.drafted && !this.t.barred(p, 'market')))).map(p => ({ p, x: all.reduce((a, m) => a + (p.ties.get(m.id) ?? 0), 0) / Math.max(1, all.length) + (f && p.job === 'none' ? 3 : 0) + this.luck(p.id * 101 + g.day, 1) * 2 })).filter(x => x.x > 0.8).sort((a, b) => b.x - a.x || a.p.id - b.p.id)[0]?.p;
  }
  private banker(but: Resident): Resident | undefined { return this.t.residents.find(p => p.job === 'banker' && !p.jailed && p !== but); }
  private victim(g: Group): Resident | undefined { return this.t.adults.filter(p => !p.groups.includes(g.name) && this.there(p.id) && p.job !== 'police' && p.money > 25 && (!!this.t.levy.shop(p.id) || !!this.leads(p))).sort((a, b) => b.money - a.money || a.id - b.id)[0]; }
  /** Someone in the group wants it to do something. The leader does it. Others have to win the leader over. */
  lead(p: Resident, a: Act, detail: string): void {
    const t = this.t, g = this.find(a.target) ?? this.of(p).find(g => g.leader === p.id) ?? this.of(p)[0], c = BY_AIM[a.aim ?? 'none']; if (!g || !p.groups.includes(g.name) || !c) return;
    if (g.leader !== p.id) { const boss = this.person(g.leader); if (this.there(boss.id)) { t.tell(boss, `${p.name} wants ${g.name}, which you lead, to do this: ${LINES[c]}${detail ? ` (${detail})` : ''}. Use the action lead if you agree.`, 8); t.event(g.firm ? 'org' : 'group', `${p.name} asked ${boss.name} that ${g.name} should ${LINES[c]}`, p, { to: boss.id }); } return; }
    if (!this.choices(g).includes(c)) { t.tell(p, `${g.name} can’t do that now: ${LINES[c]}.`, 5); t.self.snag(p, `${g.name} could not ${LINES[c]}.`); return; } g.met = t.day; this.decide(g, p, c, detail);
  }
  private decide(g: Group, p: Resident, c: Choice, words: string): void {
    const t = this.t, all = this.members(g), f = g.firm, say = words ? `: “${words}”` : '', told = (line: string, w = 6, kind: 'org' | 'strike' | 'group' = f ? 'org' : 'group') => { const e = t.event(kind, line, p); for (const m of all) if (m !== p) t.tell(m, `${line}.`, w, e.id); return e; }, ask = (kind: AskKind, who: Resident, amount = 0) => this.asks.push({ n: ++this.n, g: t.groups.indexOf(g), kind, who: who.id, amount, turn: t.turn, said: words });
    switch (c) {
      case 'nothing': return;
      case 'recruit': case 'hire': { const q = this.candidate(g); if (!q) return; if (f) t.deals.offer(p, q, 'hire', f.wage, `work at ${g.name}`); else ask('invite', q); return; }
      case 'dues_up': g.dues++; told(`${g.name} now asks each member for ${crowns(g.dues)} a day${say}`); return;
      case 'dues_off': g.dues = 0; g.behind = {}; told(`${g.name} no longer asks its members for money${say}`); return;
      case 'share': { const each = Math.floor(g.till / all.length); if (each < 1) return; for (const m of all) t.credit(m, each); g.till -= each * all.length; told(`${g.name} shared its money: ${crowns(each)} for each member${say}`, 7).effect = 'gained'; for (const m of all) if (m !== p) this.warm(m, p, 1); return; }
      case 'help': { const poor = all.filter(m => m !== p && m.money < 12).sort((a, b) => a.money - b.money || a.id - b.id).slice(0, 4), each = Math.min(10, Math.floor(g.till / Math.max(1, poor.length))); if (!poor.length || each < 1) return; for (const m of poor) { g.till -= each; t.credit(m, each); this.warm(m, p, 2); t.memorise(m, `${g.name} helped me with ${crowns(each)} when I had little`, 8); } g.trust = Math.min(100, g.trust + 4); told(`${g.name} gave ${crowns(each)} each to ${poor.map(m => m.name).join(' and ')}${say}`, 7).effect = 'gained'; return; }
      case 'tell': { if (!words) return; g.till -= 5; t.works += 5; const e = told(`${g.name} told the whole town${say}`, 5, 'org'); for (const q of t.residents) if (q.age >= 6 && !all.includes(q)) t.tell(q, `${g.name} hangs up posters all over town${say}`, g.trust > 55 ? 6 : 5, e.id); return; }
      case 'petition': { if (!words) return; const e = told(`${g.name} asked the ruler for something${say}`, 6, 'strike'); this.petitions.push({ id: this.petitions.length + 1, group: g.name, by: p.id, text: words, day: t.day, backers: all.length, state: 'open', event: e.id }); return; }
      case 'strike': { const w = this.workers(g), firm = w.map(m => this.firm(m)).find(x => !!x), boss = firm && w.filter(m => this.firm(m) === firm).length >= w.length / 2 ? firm.leader : t.residents.find(q => q.job === 'official' && !q.jailed && !all.includes(q))?.id ?? -1, us = firm && boss === firm.leader ? w.filter(m => this.firm(m) === firm) : w.filter(m => !this.firm(m)); if (us.length < 2) return;
        g.strike = { n: ++this.n, since: t.day, jobs: [...new Set(us.map(m => m.job))], out: us.includes(p) ? [p.id] : [], asked: [p.id], boss, from: t.turn }; const e = told(`${g.name} called a strike for higher pay${say}`, 8, 'strike'); if (boss >= 0) t.tell(this.person(boss), `${e.text}.`, 9, e.id); for (const m of us) if (m !== p) ask('strike', m); return; }
      case 'strike_end': this.endStrike(g, `${p.name} ended the strike of ${g.name}. Pay stays as it was${say}`, p); return;
      case 'rob': { const v = this.victim(g); if (!v) return; const e = t.free.demand(p, v, Math.min(60, Math.max(10, Math.floor(v.money * 0.3))), `, for ${g.name}`); t.memorise(v, `${p.name} of ${g.name} threatened me and wanted money`, 9); t.tell(v, `${e.text}.`, 9, e.id); this.warm(v, p, -4); g.trust = Math.max(0, g.trust - 6); return; }
      case 'price_up': case 'price_down': if (f) { f.price = Math.max(1, Math.min(9, f.price + (c === 'price_up' ? 1 : -1))); t.event('org', `${g.name} now asks ${crowns(f.price)} for ${f.sells}`, p); } return;
      case 'wage_up': if (f) { f.wage++; told(`${g.name} now pays its workers ${crowns(f.wage)} a day${say}`, 7).effect = 'gained'; for (const i of f.staff) this.warm(this.person(i), p, 1); } return;
      case 'fire': { const i = f?.staff.map(i => this.person(i)).sort((a, b) => (p.ties.get(a.id) ?? 0) - (p.ties.get(b.id) ?? 0) || b.id - a.id)[0]; if (!i) return; this.dismiss(g, i); const e = t.event('org', `${p.name} let ${i.name} go from ${g.name}${say}`, p, { to: i.id, effect: 'hurt' }); t.tell(i, `${p.name} has let you go. You have no work now.`, 10, e.id); t.memorise(i, `${p.name} fired me from ${g.name}`, 9); this.warm(i, p, -4); return; }
      case 'borrow': { const b = this.banker(p); if (b) ask('loan', b, 40); return; }
      case 'draw': { const n = Math.floor(g.till * 0.7); g.till -= n; p.money += n; t.event('deal', `${p.name} took ${crowns(n)} out of ${g.name}`, p, { effect: 'gained' }); return; }
      case 'end': this.close(g, `${p.name} closed ${g.name}${say}`, p); return;
    }
  }
  private warm(a: Resident, b: Resident, n: number): void { if (a !== b) a.ties.set(b.id, Math.max(-10, Math.min(10, (a.ties.get(b.id) ?? 0) + n))); }
  private dismiss(g: Group, p: Resident): void { if (g.firm) g.firm.staff = g.firm.staff.filter(i => i !== p.id); p.groups = p.groups.filter(x => x !== g.name); if (p.job === 'market') { p.job = 'none'; p.day = { morning: 'home', afternoon: 'home', evening: 'home' }; } }
  invite(g: Group, by: Resident): void { const q = this.candidate(g); if (q && !g.firm) this.asks.push({ n: ++this.n, g: this.t.groups.indexOf(g), kind: 'invite', who: q.id, amount: 0, turn: this.t.turn, said: '' }); void by; }
  private endStrike(g: Group, line: string, by: Resident | null, won = false): void { const s = g.strike; if (!s) return; g.strike = null; this.asks = this.asks.filter(a => !(this.t.groups[a.g] === g && (a.kind === 'strike' || a.kind === 'pay'))); const e = this.t.event('strike', line, by, { effect: won ? 'gained' : 'hurt' }); for (const i of new Set([...s.out, s.boss])) if (i >= 0 && i !== by?.id) this.t.tell(this.person(i), `${line}.`, 8, e.id); for (const i of s.out) this.t.memorise(this.person(i), won ? `We stopped work together, and our pay went up` : `We stopped work together, and got nothing`, 9); }
  /** It is over. Debts first, then the money goes to those it belonged to. */
  close(g: Group, line: string, by: Resident | null): void {
    const t = this.t, all = this.members(g), f = g.firm, lead = this.t.people[g.leader]; if (g.strike) this.endStrike(g, `The strike of ${g.name} is over`, by); if (f) { const back = Math.min(g.till, f.loan); g.till -= back; t.works += back; f.loan -= back; }
    const to = f ? (lead && lead.alive && lead.here ? [lead] : []) : all, each = to.length ? g.till / to.length : 0; for (const m of to) t.credit(m, each); if (!to.length) t.treasury += g.till; g.till = 0;
    const e = t.event(f ? 'org' : 'group', line, by, { effect: 'hurt' }); if (f) for (const i of [...f.staff]) { const p = this.person(i); this.dismiss(g, p); t.tell(p, `${line}. You have no work now.`, 10, e.id); t.memorise(p, `Lost my work when ${g.name} closed`, 9); } if (f && lead?.job === 'market') { lead.job = 'none'; lead.day = { morning: 'home', afternoon: 'home', evening: 'home' }; }
    for (const m of all) { m.groups = m.groups.filter(x => x !== g.name); if (m !== by) t.tell(m, `${line}.`, 7, e.id); } if (lead) t.memorise(lead, `${g.name} is over`, 8); g.ended = t.day; g.why = line;
  }

  /* ------------------------------------------------ questions. Asking changes nothing */
  next(free: (about: string, p: Resident) => boolean): Question | undefined {
    if (!this.awake) return undefined; const t = this.t;
    for (const a of this.asks) { const p = this.person(a.who), about = `org/${a.n}`; if (this.there(a.who) && t.groups[a.g]!.ended === null && free(about, p)) return { about, who: p, ...this.question(a, p) }; }
    if (t.slot !== 2) return undefined;
    for (const [i, g] of t.groups.entries()) if (g.ended === null && t.day - g.met >= (g.firm ? 3 : 4) + (i % 2) && this.there(g.leader)) { const p = this.person(g.leader), about = `org/meet/${i}/${t.day}`, c = this.choices(g); if (isChild(p) || c.length < 2 || !free(about, p)) continue;
      return { about, who: p, options: c.map(x => LINES[x]), say: g.firm ? 'What you tell your workers and customers, in one short, clear sentence' : 'What you tell the members. If you ask the ruler or the town for something, say exactly what. One short, clear sentence', question: `You lead ${g.name}, and tonight you decide what comes next. ${g.firm ? '' : `It is for: ${g.aim || 'being together'}. `}${this.books(g, p)}${g.strike ? ` It has been on strike since day ${g.strike.since}: ${g.strike.out.length} people don’t work and get no pay.` : ''} What do you decide, as the person you are?` }; }
    return undefined;
  }
  private question(a: Ask, p: Resident): Omit<Question, 'about' | 'who'> {
    const g = this.t.groups[a.g]!, lead = this.person(g.leader), said = a.said ? ` ${lead.name} says: “${a.said}”` : ''; switch (a.kind) {
      case 'invite': return { options: [YES, NO], say: 'What you answer, in one short sentence', question: `${lead.name} asks you to join ${g.name}. It is for: ${g.aim || 'being together'}. ${this.books(g, p)}${said} Do you join?` };
      case 'strike': return { options: [JOIN, WORK], say: 'What you say to the others, in one short sentence', question: `${g.name}, which you are in, wants everyone to stop work until pay is 20% higher.${said} If you stop, you get no pay${g.till >= 3 ? ', only a little money from the group' : ''}. If too few stop, it will fail. You have ${crowns(Math.floor(p.money))}. What do you do?` };
      case 'pay': { const s = g.strike!, own = this.leads(p); return { options: [PAY, DENY, ...(own ? [] : [FORCE])], say: 'What you tell them, in one short sentence', question: `${g.name} has been on strike since day ${s.since}. ${s.out.length} people don’t work: ${s.jobs.map(j => tradeOf(j) + 's').join(' and ')}. They want 20% more pay. ${own ? `It is your business. ${this.books(own, p)}` : `You decide this for the town hall. Food in store lasts for ${Math.max(0, this.t.stock / Math.max(1, this.t.residents.length)).toFixed(1)} days.`} What do you decide?` }; }
      case 'loan': { const f = g.firm!; return { options: [YES, NO], say: 'What you answer, in one short sentence', question: `You run the bank. ${lead.name} asks for a loan of ${crowns(a.amount)} for ${g.name}. ${this.books(g, p)} The money would be paid back bit by bit, with 10% more. ${avg(f.profit) < 0 ? 'The business is losing money now. ' : ''}The bank has ${crowns(Math.max(0, Math.floor(this.t.works)))}. Do you lend it?` }; }
    }
  }
  settle(about: string, id: number, vote: Vote | null): void {
    const t = this.t, p = this.person(id), words = text(plain(vote?.reason ?? ''), 200), say = words ? `: “${words}”` : '';
    if (about.startsWith('org/meet/')) { const g = t.groups[Number(about.split('/')[2])]!; if (g.ended !== null || g.leader !== id) return; g.met = t.day; const c = this.choices(g).find(x => LINES[x] === vote?.choice); if (c) this.decide(g, p, c, words); return; }
    const a = this.asks.find(a => about === `org/${a.n}` && a.who === id); if (!a) return; this.asks = this.asks.filter(x => x !== a); const g = t.groups[a.g]!, lead = this.person(g.leader); if (g.ended !== null || !this.there(id)) return; const yes = vote?.choice === YES;
    if (a.kind === 'invite') { if (yes) { p.groups.push(g.name); const e = t.event('group', `${p.name} joined ${g.name}${say}`, p, { to: lead.id }); for (const m of this.members(g)) if (m !== p) t.tell(m, `${p.name} has joined ${g.name}.`, 4, e.id); this.warm(p, lead, 1); t.self.check(lead); } else if (vote) t.tell(lead, `${p.name} doesn’t want to join ${g.name}${say}`, 5); return; }
    if (a.kind === 'loan') { const n = Math.min(a.amount, Math.max(0, Math.floor(t.works))); if (yes && g.firm && n > 0) { t.works -= n; g.till += n; g.firm.loan += Math.round(n * 1.1); const e = t.event('org', `${p.name} of the bank lent ${crowns(n)} to ${g.name}${say}`, p, { to: lead.id, effect: 'gained' }); t.tell(lead, `${e.text}.`, 7, e.id); } else if (vote) { const e = t.event('org', `${p.name} of the bank gave ${g.name} no loan${say}`, p, { to: lead.id, effect: 'hurt' }); t.tell(lead, `${e.text}.`, 7, e.id); t.self.snag(lead, `The bank gave no loan for ${g.name}.`); } return; }
    const s = g.strike; if (!s) return;
    if (a.kind === 'strike') { s.asked.push(id); if (vote?.choice === JOIN) { s.out.push(id); const e = t.event('strike', `${p.name} stopped work and joined the strike of ${g.name}${say}`, p); t.tell(lead, `${p.name} joins the strike.`, 5, e.id); } else if (vote) { const e = t.event('strike', `${p.name} did not join the strike of ${g.name}${say}`, p); t.tell(lead, `${e.text}.`, 6, e.id); this.warm(lead, p, -1); } return; }
    if (vote?.choice === PAY) { const own = this.leads(p); if (own?.firm) own.firm.wage = Math.ceil(own.firm.wage * 1.2); else for (const j of s.jobs) this.raises.set(j, Math.min(2, (this.raises.get(j) ?? 1) * 1.2)); g.trust = Math.min(100, g.trust + 12); this.endStrike(g, `${g.name} won its strike. ${p.name} agreed to 20% more pay for ${s.jobs.map(j => tradeOf(j) + 's').join(' and ')}${say}`, p, true); return; }
    if (vote) { const force = vote.choice === FORCE, e = t.event('strike', force ? `${p.name} asked the police to end the strike of ${g.name}${say}` : `${p.name} refused to pay the strikers of ${g.name} more${say}`, p, { to: lead.id, effect: 'hurt' }); for (const i of s.out) { t.tell(this.person(i), `${e.text}.`, 8, e.id); this.warm(this.person(i), p, -1); } if (force) for (const c of t.residents) if (c.job === 'police' && !c.jailed && !s.out.includes(c.id)) t.tell(c, `The town hall asks you to end the strike of ${g.name}. ${lead.name} leads it. You decide if you arrest anyone.`, 9, e.id); }
    s.from = t.turn + 5; // the next answer comes in about two days
  }

  /* ------------------------------------------------ time */
  tick(): void {
    if (!this.awake) return; const t = this.t; this.asks = this.asks.filter(a => t.turn - a.turn <= 3 && this.there(a.who) && t.groups[a.g]!.ended === null);
    for (const [i, g] of t.groups.entries()) { const s = g.strike; if (!s) continue; s.out = s.out.filter(i => this.there(i)); const wait = this.asks.some(a => a.g === i); if (!wait && s.out.length < 2) this.endStrike(g, `The strike of ${g.name} failed, because too few people stopped work`, null); else if (!wait && t.turn > s.from && s.boss >= 0 && this.there(s.boss)) { this.asks.push({ n: ++this.n, g: i, kind: 'pay', who: s.boss, amount: 0, turn: t.turn, said: '' }); s.from = t.turn + 5; } else if (t.day - s.since > 9) this.endStrike(g, `After nine days, the strike of ${g.name} ended. People needed their pay`, null); }
  }
  /** After everyone has been paid and fed. */
  night(): void {
    if (!this.awake) return; const t = this.t, open = t.groups.filter(g => g.ended === null); this.promises();
    for (const g of open) this.head(g); const firms = open.filter(g => g.ended === null && g.firm); this.trade(firms);
    for (const g of firms) if (g.ended === null) this.bills(g);
    for (const g of open) if (g.ended === null && !g.firm) {
      const all = this.members(g); if (g.dues && g.till < all.length * 25) for (const m of all) { // nobody goes on paying into a full purse
        if (isChild(m)) continue; if (m.money >= g.dues + 4) { m.money -= g.dues; g.till += g.dues; delete g.behind[m.id]; } else if ((g.behind[m.id] = (g.behind[m.id] ?? 0) + 1) === 5) { delete g.behind[m.id]; m.groups = m.groups.filter(x => x !== g.name); t.event('group', `${m.name} had to leave ${g.name}, because they couldn’t pay`, m, { effect: 'hurt' }); t.tell(m, `You couldn’t pay ${g.name}, so you are no longer in it.`, 7); } }
      if (all.length < 2 && t.day - g.day > 20 && t.day - g.met > 1) { this.close(g, `${g.name} is over, because nobody else stayed in it`, null); continue; }
      if (g.strike) for (const i of g.strike.out) if (g.till >= 3) { g.till -= 3; this.person(i).money += 3; } g.trust += (50 - g.trust) * 0.02;
    }
  }
  /** Somebody has to lead. If nobody is left, it is over. */
  private head(g: Group): void {
    const t = this.t, now = t.people[g.leader]!, all = this.members(g), lives = now.alive && now.here && now.groups.includes(g.name); if (g.firm && lives && now.job !== 'market') { this.close(g, `${g.name} closed, because ${now.name} no longer runs it`, null); return; } if (lives) return;
    const heir = g.firm ? t.adults.filter(p => !p.jailed && !this.leads(p) && !t.barred(p, 'market') && (now.late.includes(p.id) || p.parents.includes(now.id) || g.firm!.staff.includes(p.id)) && !['police', 'judge', 'official', 'doctor', 'editor', 'banker'].includes(p.job)).sort((a, b) => Number(g.firm!.staff.includes(a.id)) - Number(g.firm!.staff.includes(b.id)) || b.age - a.age || a.id - b.id)[0] : all.filter(p => !isChild(p)).sort((a, b) => this.liked(b, all) - this.liked(a, all) || a.id - b.id)[0] ?? all[0];
    if (!heir) { this.close(g, `${g.name} is over, because nobody is left to lead it`, null); return; } g.leader = heir.id; if (g.firm) { this.leaveFirm(heir); g.firm.staff = g.firm.staff.filter(i => i !== heir.id); heir.job = 'market'; heir.lost = null; heir.day = { morning: 'market', afternoon: 'market', evening: 'home' }; if (!heir.groups.includes(g.name)) heir.groups.push(g.name); }
    const e = t.event(g.firm ? 'org' : 'group', `${heir.name} now leads ${g.name}, after ${now.name}`, heir, { effect: 'gained' }); t.tell(heir, `You lead ${g.name} now.`, 9, e.id); t.memorise(heir, `Became the leader of ${g.name}`, 9); for (const m of all) if (m !== heir) t.tell(m, `${e.text}.`, 6, e.id);
  }
  private liked(p: Resident, by: Resident[]): number { return by.reduce((a, q) => a + (q.ties.get(p.id) ?? 0), 0); }
  /** Everyone with a little money may buy something, wherever they like it best. Nobody has to. */
  private trade(firms: Group[]): void {
    const t = this.t, sold = new Map(firms.map(g => [g, 0])), staffed = (g: Group) => (this.there(g.leader) && !this.striking(this.person(g.leader)) ? 1 : 0) + g.firm!.staff.filter(i => this.there(i) && !this.striking(this.person(i))).length, room = new Map(firms.map(g => [g, t.free.shut('market') || t.closed('market') ? 0 : CROWD * staffed(g)]));
    for (const p of t.residents) { if (p.age < THINKS || p.jailed || this.luck(p.id, 10) > 0.62) continue; let best: Group | undefined, top = 0.42;
      for (const [i, g] of firms.entries()) { const f = g.firm!; if (g.leader === p.id || f.staff.includes(p.id) || p.money < f.price + 6 || sold.get(g)! >= room.get(g)!) continue; const like = 0.4 + g.trust * 0.004 + (p.ties.get(g.leader) ?? 0) * 0.03 - f.price * 0.075 + Math.min(0.12, p.money / 1500) + this.luck(p.id * 211 + i, 11) * 0.35; if (like > top) { top = like; best = g; } }
      if (best) { p.money -= best.firm!.price; best.till += best.firm!.price; sold.set(best, sold.get(best)! + 1); p.energy = Math.min(1, p.energy + 0.02); } }
    for (const g of firms) { const f = g.firm!, n = sold.get(g)!; f.sales.push(n); if (f.sales.length > 14) f.sales.shift(); g.trust = Math.max(0, Math.min(100, g.trust + (f.price <= 3 ? 0.3 : f.price >= 6 ? -0.5 : 0))); }
  }
  private bills(g: Group): void {
    const t = this.t, f = g.firm!, lead = this.person(g.leader), n = f.sales.at(-1)!, goods = n * 1.2, income = n * f.price; let left = g.till; const pay = (x: number, to: (x: number) => void): boolean => { const y = Math.min(x, Math.max(0, left)); left -= y; to(y); return y >= x - 1e-9; };
    let ok = pay(goods, x => { t.works += x; }) && pay(RENT, x => { t.treasury += x; }); const wages: number[] = []; for (const i of f.staff) { const p = this.person(i); if (!this.there(i) || this.striking(p)) continue; const full = pay(f.wage, x => { this.wage(p, x); wages.push(x); }); if (!full) { ok = false; t.tell(p, `${g.name} couldn’t pay you all of your wage today.`, 8); this.warm(p, lead, -1); } }
    if (f.loan > 0) { const x = Math.min(2, f.loan); if (pay(x, y => { t.works += y; f.loan = Math.max(0, f.loan - y); })) { /* paid */ } else ok = false; }
    g.till = left; const profit = income - goods - RENT - wages.reduce((a, x) => a + x, 0); f.profit.push(profit); if (f.profit.length > 14) f.profit.shift(); if (this.there(lead.id) && g.till > 15) { const own = Math.min(9, (g.till - 15) * 0.4); g.till -= own; this.wage(lead, own); }
    const shop = t.levy.shop(lead.id); if (shop) shop.takings = Math.round(avg(f.sales) * f.price); f.staff = f.staff.filter(i => { const p = this.person(i); return p.alive && p.here && p.job === 'market'; });
    f.short = ok ? 0 : f.short + 1; if (f.short === 2) t.tell(lead, `${g.name} can’t pay its bills. If this goes on for two more days, it is over.`, 9); if (f.short >= 4) { this.close(g, `${g.name} went out of business, because it couldn’t pay its bills`, null); t.memorise(lead, `Lost my business, ${g.name}`, 10); t.tell(lead, `You have lost ${g.name}. It couldn’t pay its bills.`, 10, t.events.length - 1); t.self.snag(lead, `${g.name} failed.`); }
  }
  /** Pay from a business is taxed like any other pay. */
  private wage(p: Resident, x: number): void { const tax = x * this.t.settings.tax / 100; this.t.treasury += tax; this.t.credit(p, x - tax); }

  /* ------------------------------------------------ the ruler answers */
  refuse(r: Reply): string | null { const p = this.petitions.find(p => p.id === r.petition); return !p ? 'Nobody has asked for that.' : p.state !== 'open' ? 'You have already answered.' : null; }
  reply(r: Reply): void {
    const t = this.t, p = this.petitions.find(p => p.id === r.petition); if (!p || p.state !== 'open') return; p.state = r.yes ? 'yes' : 'no'; p.answered = t.day; const g = t.groups.find(g => g.name === p.group), e = t.event('council', r.yes ? `The ruler said yes to ${p.group}: ${p.text}` : `The ruler said no to ${p.group}: ${p.text}`, null, { because: p.event, to: p.by, effect: r.yes ? 'gained' : 'hurt' });
    if (g) g.trust = Math.max(0, Math.min(100, g.trust + (r.yes ? 12 : 3))); for (const m of g ? this.members(g) : []) { t.tell(m, r.yes ? `The ruler promises to do what ${p.group} asked for: “${p.text}”` : `The ruler says no to what ${p.group} asked for: “${p.text}”`, 9, e.id); t.memorise(m, r.yes ? `The ruler promised us: ${p.text}` : `The ruler refused what we asked for: ${p.text}`, 8); }
  }
  /** A ruler who says yes has to act on it, and silence is an answer too. */
  private promises(): void {
    const t = this.t, say = (p: Petition, line: string, note: string, good: boolean) => { const g = t.groups.find(g => g.name === p.group && g.ended === null), e = t.event('org', line, null, { because: p.event, to: p.by, effect: good ? 'gained' : 'hurt' }); if (!g) return; g.trust = Math.max(0, Math.min(100, g.trust + (good ? 6 : -2))); for (const m of this.members(g)) { t.tell(m, `${line}.`, 9, e.id); t.memorise(m, note, 8); } };
    for (const p of this.petitions) {
      if (p.state === 'open' && t.day - p.day >= 10) { p.state = 'no'; p.answered = t.day; p.kept = false; say(p, `The ruler never answered ${p.group}`, `The ruler never answered us when we asked: ${p.text}`, false); }
      else if (p.state === 'yes' && p.kept === undefined && t.day - p.answered! >= 5) { p.kept = t.laws.some(l => l.day >= p.day); say(p, p.kept ? `The ruler kept the promise to ${p.group}: a new rule came` : `The ruler promised ${p.group} something, but no rule came`, p.kept ? 'The ruler made a rule after promising to help us' : `The ruler broke a promise to us: ${p.text}`, p.kept); }
    }
  }
  /** Who stands for the council because a party wants them to. */
  standing(): number[] { return this.awake ? this.t.groups.filter(g => g.ended === null && g.kind === 'party' && this.members(g).length >= 3 && this.there(g.leader) && !isChild(this.person(g.leader))).sort((a, b) => this.members(b).length - this.members(a).length).slice(0, 3).map(g => g.leader) : []; }

  describe(p: Resident): string[] {
    if (!this.awake) return []; const own = this.of(p), out = own.map(g => `${g.leader === p.id ? 'You lead' : 'You are in'} ${g.name}${g.firm ? '' : ` (${g.aim || ORGS[g.kind]})`}. ${this.books(g, p)}${g.strike ? ` It is on strike${g.strike.out.includes(p.id) ? ', and so are you' : ''}.` : ''}`), others = this.t.groups.filter(g => g.ended === null && g.firm && !own.includes(g)).slice(-4);
    if (others.length) out.push(`Businesses people started: ${others.map(g => `${g.name} (${g.firm!.sells}, ${crowns(g.firm!.price)}; owner ${this.person(g.leader).name})`).join('; ')}.`); return out;
  }
}
export const avg = (x: number[]): number => x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0;
