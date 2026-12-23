/* Deals between two people. One offers, the other accepts, refuses or asks for more. Then each has to keep their side, and
   may choose not to. Whoever was let down can forget it or go to the judge. */
import { isChild } from './families.ts';
import type { Act, Vote } from './mind.ts';
import type { Resident } from './people.ts';
import { crowns, plain, text } from './text.ts';
import type { Civilization } from './world.ts';

export type DealKind = 'hire' | 'buy' | 'lend' | 'peace';
/** `a` pays or lends, `b` works or borrows. `by` offered it. */
export interface Deal { n: number; kind: DealKind; a: number; b: number; by: number; amount: number; owed: number; text: string; day: number; due: number; turn: number; state: 'asked' | 'more' | 'on' | 'due' | 'late' | 'court' | 'kept' | 'broken' | 'refused'; delayed: boolean; event: number }
interface Question { about: string; who: Resident; question: string; options: string[]; say: string }
const YES = 'accept', NO = 'refuse', MORE = 'ask for more', KEEP = 'do what I promised', CHEAT = 'keep the money and do nothing', BACK = 'pay it back', LATER = 'ask for more time', NEVER = 'don’t pay it back', FORGET = 'let it go', COURT = 'go to the judge', MUST = 'they must pay', NEED = 'they don’t have to pay';
const OVER = new Set<Deal['state']>(['kept', 'broken', 'refused']);

export class Deals {
  all: Deal[] = []; private n = 0; private t: Civilization;
  constructor(t: Civilization) { this.t = t; }
  private person(i: number): Resident { return this.t.people[i]!; }
  private there(i: number): boolean { const p = this.person(i); return p.alive && p.here && !p.jailed; }
  /** How often someone has broken a deal. Word gets around. */
  broken(p: Resident): number { return this.all.filter(d => d.state === 'broken' && d.kind !== 'peace' && d.b === p.id).length; }
  open(p: Resident): Deal[] { return this.all.filter(d => (d.a === p.id || d.b === p.id) && !OVER.has(d.state) && d.state !== 'asked' && d.state !== 'more'); }

  act(p: Resident, a: Act, q: Resident | undefined, detail: string): void {
    const kind = a.aim, t = this.t; if (!q || q === p || isChild(p) || isChild(q) || p.jailed || q.jailed) return; const n = Math.round(Math.max(0, Math.min(300, a.amount)));
    if (kind === 'hire') { const g = t.orgs.leads(p); if (g) this.offer(p, q, 'hire', n || g.firm!.wage, `work at ${g.name}`); else this.offer(p, q, 'buy', n || 5, detail || 'help for a day'); }
    else if (kind === 'buy') { if (detail) this.offer(p, q, 'buy', n || 5, detail); } else if (kind === 'lend' || kind === 'borrow') this.offer(p, q, 'lend', n || 10, detail, kind === 'borrow'); else if (kind === 'peace') this.offer(p, q, 'peace', 0, detail);
  }
  /** `asks`: the one who offers is the one who wants to borrow. */
  offer(p: Resident, q: Resident, kind: DealKind, amount: number, what: string, asks = false): void {
    const t = this.t; if (this.all.some(d => (d.state === 'asked' || d.state === 'more') && ((d.a === p.id && d.b === q.id) || (d.a === q.id && d.b === p.id)))) return; const [a, b] = asks ? [q, p] : [p, q];
    if (kind !== 'peace' && kind !== 'hire' && !asks && p.money < amount) { t.tell(p, `You wanted to make a deal with ${q.name}, but you don’t have ${crowns(amount)}.`, 5); return; }
    const line = kind === 'hire' ? `${p.name} offered ${q.name} a job: ${what}, for ${crowns(amount)} a day` : kind === 'buy' ? `${p.name} offered ${q.name} ${crowns(amount)} for this: ${what}` : kind === 'peace' ? `${p.name} offered ${q.name} peace${what ? `: ${what}` : ''}` : asks ? `${p.name} asked ${q.name} to lend them ${crowns(amount)}${what ? `: ${what}` : ''}` : `${p.name} offered to lend ${q.name} ${crowns(amount)}`;
    const e = t.event('deal', line, p, { to: q.id }); this.all.push({ n: ++this.n, kind, a: a.id, b: b.id, by: p.id, amount, owed: 0, text: what, day: t.day, due: 0, turn: t.turn, state: 'asked', delayed: false, event: e.id });
  }

  next(free: (about: string, p: Resident) => boolean): Question | undefined {
    for (const d of this.all) { if (OVER.has(d.state)) continue; const q = this.question(d); if (q && this.there(q.who.id) && free(q.about, q.who)) return q; } return undefined;
  }
  private question(d: Deal): Question | undefined {
    const t = this.t, a = this.person(d.a), b = this.person(d.b), by = this.person(d.by), to = by === a ? b : a, about = `deal/${d.n}/${d.state}`, word = (p: Resident) => { const n = this.broken(p); return n ? ` People say that ${p.name} has broken ${n === 1 ? 'a deal' : `${n} deals`} before.` : ''; }, tie = (p: Resident, q: Resident) => { const w = p.ties.get(q.id) ?? 0; return w >= 4 ? ` ${q.name} is a good friend.` : w <= -3 ? ` You don’t like ${q.name}.` : ''; }, say = 'What you answer, in one short sentence';
    switch (d.state) {
      case 'asked': case 'more': { const who = d.state === 'asked' ? to : by, other = who === by ? to : by, offer = d.kind === 'hire' ? `a job: ${d.text}, for ${crowns(d.amount)} a day.${who === b ? ` ${b.job === 'none' ? 'You have no work now' : 'You would leave the work you have now'}.` : ''}` : d.kind === 'buy' ? `${crowns(d.amount)} for this: ${d.text}.` : d.kind === 'peace' ? `to stop fighting, for good${d.text ? `: ${d.text}` : ''}.` : `a loan of ${crowns(d.amount)}${d.text ? ` (${d.text})` : ''}. ${b.name} would pay back ${crowns(Math.round(d.amount * 1.1))} in ten days.`;
        const q = d.state === 'more' ? `You offered ${other.name} a deal, but ${other.name} wants more. Now it is ${offer}` : d.kind === 'lend' && by === b ? `${by.name} asks you for ${offer} You have ${crowns(Math.floor(who.money))}.` : `${by.name} offers you ${offer}`; return { about, who, options: d.state === 'asked' && d.kind !== 'peace' && !(d.kind === 'lend') ? [YES, NO, MORE] : [YES, NO], say, question: `${q}${tie(who, other)}${word(other)} What do you say?` }; }
      case 'due': return d.kind === 'lend' ? { about, who: b, options: [...(b.money >= d.owed ? [BACK] : []), ...(d.delayed ? [] : [LATER]), NEVER], say, question: `You borrowed ${crowns(d.amount)} from ${a.name} and promised to pay back ${crowns(d.owed)} today. You have ${crowns(Math.floor(b.money))}.${tie(b, a)} If you don’t pay, ${a.name} can go to the judge. What do you do?` } : { about, who: b, options: [KEEP, CHEAT], say, question: `${a.name} paid you ${crowns(d.amount)} for this: ${d.text}. Now it is time to do it.${tie(b, a)} What do you do, as the person you are?` };
      case 'late': return { about, who: a, options: [FORGET, COURT], say, question: `${b.name} broke a deal with you. ${this.what(d)}${tie(a, b)} You can let it go, or ask the judge to make them pay ${crowns(d.owed)}. What do you do?` };
      case 'court': { const j = t.residents.find(p => p.job === 'judge' && !p.jailed && p !== a && p !== b); return j && { about, who: j, options: [MUST, NEED], say: 'Why you decide this, in one short sentence', question: `You are the judge. ${a.name} says that ${b.name} broke a deal. ${this.what(d)} ${b.name} has ${crowns(Math.floor(b.money))}. What do you decide?` }; }
      default: return undefined;
    }
  }
  private what(d: Deal): string { const a = this.person(d.a), b = this.person(d.b); return d.kind === 'lend' ? `${b.name} borrowed ${crowns(d.amount)} from ${a.name} and did not pay it back.` : `${a.name} paid ${b.name} ${crowns(d.amount)} for this: ${d.text}. ${b.name} did not do it.`; }

  settle(about: string, id: number, vote: Vote | null): void {
    const t = this.t, d = this.all.find(d => about === `deal/${d.n}/${d.state}`); if (!d || !this.there(d.a) && !this.there(d.b)) return; const a = this.person(d.a), b = this.person(d.b), by = this.person(d.by), p = this.person(id), other = p === a ? b : a, words = text(plain(vote?.reason ?? ''), 200), say = words ? `: “${words}”` : '', like = (x: Resident, y: Resident, n: number) => x.ties.set(y.id, Math.max(-10, Math.min(10, (x.ties.get(y.id) ?? 0) + n)));
    const note = (line: string, to: Resident, effect: 'hurt' | 'gained' | '' = '', w = 7) => { const e = t.event('deal', line, p, { to: to.id, because: d.event, why: ' ', ...(effect ? { effect } : {}) }); t.tell(to, `${line}.`, w, e.id); d.event = e.id; return e; };
    switch (d.state) {
      case 'asked': case 'more': {
        if (!vote || vote.choice === NO) { d.state = 'refused'; if (vote) { note(`${p.name} said no to the deal with ${other.name}${say}`, other); t.self.snag(by, `${other.name} said no to a deal.`); } return; }
        if (vote.choice === MORE) { d.amount = Math.max(d.amount + 1, Math.round(d.amount * 1.3)); d.state = 'more'; d.turn = t.turn; note(`${p.name} wants more: ${crowns(d.amount)}${say}`, other); return; }
        this.begin(d, a, b, p, other, say, note); return;
      }
      case 'due':
        if (!vote || (vote.choice === BACK && b.money < d.owed)) { d.state = 'on'; d.due = t.day + 1; return; } // no answer, or the money went elsewhere in the meantime: tomorrow is another day
        if (vote.choice === BACK) { b.money -= d.owed; a.money += d.owed; d.state = 'kept'; note(`${b.name} paid back ${crowns(d.owed)} to ${a.name}, as promised${say}`, a, 'gained'); t.memorise(a, `${b.name} paid me back, as promised`, 6); like(a, b, 2); return; }
        if (vote.choice === LATER) { d.delayed = true; d.due = t.day + 5; d.state = 'on'; note(`${b.name} asked ${a.name} for five more days to pay back ${crowns(d.owed)}${say}`, a); return; }
        if (vote.choice === KEEP) { d.state = 'kept'; b.energy = Math.max(0, b.energy - 0.08); note(`${b.name} did what ${a.name} had paid for: ${d.text}${say}`, a, 'gained'); t.memorise(a, `${b.name} kept their word: ${d.text}`, 6); like(a, b, 2); a.energy = Math.min(1, a.energy + 0.08); return; }
        d.state = 'late'; note(d.kind === 'lend' ? `${b.name} did not pay ${a.name} back${say}` : `${b.name} took the money of ${a.name} and did nothing for it${say}`, a, 'hurt', 9); t.memorise(a, `${b.name} broke a deal with me`, 9); like(a, b, -5); return;
      case 'late': if (vote?.choice === COURT && t.residents.some(x => x.job === 'judge' && x !== a && x !== b)) { d.state = 'court'; note(`${a.name} went to the judge because of ${b.name}${say}`, b, 'hurt', 9); } else { d.state = 'broken'; if (vote) t.spread(b, `${b.name} broke a deal with ${a.name}.`, 5, d.event); } return;
      case 'court': { d.state = 'broken'; if (!vote) return; const pays = vote.choice === MUST, n = pays ? Math.min(d.owed, Math.floor(b.money)) : 0; b.money -= n; a.money += n; const e = t.event('police', pays ? `Judge ${p.name} decided that ${b.name} must pay ${a.name}${n < d.owed ? `, but they only had ${crowns(n)}` : ` ${crowns(n)}`}${say}` : `Judge ${p.name} decided that ${b.name} doesn’t have to pay ${a.name}${say}`, p, { to: b.id, because: d.event, effect: pays ? 'hurt' : 'gained' }); for (const x of [a, b]) { t.tell(x, `${e.text}.`, 9, e.id); t.memorise(x, `${e.text}`, 8); } return; }
    }
  }
  private begin(d: Deal, a: Resident, b: Resident, p: Resident, other: Resident, say: string, note: (line: string, to: Resident, effect?: 'hurt' | 'gained' | '', w?: number) => unknown): void {
    const t = this.t, fail = (why: string) => { d.state = 'refused'; t.tell(p, `The deal didn’t happen: ${why}.`, 6); t.tell(other, `The deal didn’t happen: ${why}.`, 6); };
    if (d.kind === 'hire') { const g = t.orgs.leads(a); if (!g || !t.orgs.join(g, b, d.amount)) { fail('there is no place'); return; } d.state = 'kept'; note(`${b.name} now works at ${g.name} for ${crowns(g.firm!.wage)} a day${say}`, other, 'gained'); t.memorise(b, `Started to work at ${g.name}`, 7); return; }
    if (d.kind === 'peace') { d.state = 'on'; d.due = t.day + 20; for (const [x, y] of [[a, b], [b, a]] as const) x.ties.set(y.id, Math.max(0, (x.ties.get(y.id) ?? 0) + 2)); note(`${a.name} and ${b.name} made peace${say}`, other, 'gained'); for (const x of [a, b]) t.memorise(x, `Made peace with ${x === a ? b.name : a.name}`, 8); return; }
    if (a.money < d.amount) { fail(`${a.name} doesn’t have ${crowns(d.amount)}`); return; } a.money -= d.amount; b.money += d.amount; d.owed = d.kind === 'lend' ? Math.round(d.amount * 1.1) : d.amount; d.state = 'on'; d.due = t.day + (d.kind === 'lend' ? 10 : 1);
    note(d.kind === 'lend' ? `${a.name} lent ${b.name} ${crowns(d.amount)}. ${b.name} must pay back ${crowns(d.owed)} by day ${d.due}${say}` : `${a.name} and ${b.name} made a deal: ${crowns(d.amount)} for this: ${d.text}${say}`, other, 'gained'); for (const x of [a, b]) t.memorise(x, d.kind === 'lend' ? (x === a ? `Lent ${b.name} ${crowns(d.amount)}, to be paid back by day ${d.due}` : `Borrowed ${crowns(d.amount)} from ${a.name}, to pay back by day ${d.due}`) : (x === a ? `Paid ${b.name} ${crowns(d.amount)} for this: ${d.text}` : `Promised ${a.name} this, for ${crowns(d.amount)}: ${d.text}`), 7);
  }
  /** Someone hurts a person they had made peace with. */
  hit(p: Resident, q: Resident): void { const d = this.all.find(d => d.kind === 'peace' && d.state === 'on' && [d.a, d.b].includes(p.id) && [d.a, d.b].includes(q.id)); if (!d) return; d.state = 'broken'; const e = this.t.event('deal', `${p.name} broke the peace with ${q.name}`, p, { to: q.id, effect: 'hurt' }); this.t.spread(q, `${e.text}.`, 6, e.id); this.t.memorise(q, `${p.name} broke our peace`, 9); }
  tick(): void { for (const d of this.all) if ((d.state === 'asked' || d.state === 'more') && this.t.turn - d.turn > 3) d.state = 'refused'; }
  night(): void {
    for (const d of this.all) { if (OVER.has(d.state) || d.state === 'asked' || d.state === 'more') continue; const lives = (i: number) => this.person(i).alive && this.person(i).here; if (!lives(d.a) || !lives(d.b)) { d.state = 'kept'; continue; }
      if (d.state === 'on' && this.t.day >= d.due) d.state = d.kind === 'peace' ? 'kept' : 'due'; if (d.state === 'court' && !this.t.residents.some(p => p.job === 'judge' && !p.jailed)) d.state = 'broken'; }
    if (this.all.length > 400) this.all = this.all.filter(d => !OVER.has(d.state)).concat(this.all.filter(d => OVER.has(d.state)).slice(-200)).sort((a, b) => a.n - b.n);
  }
  describe(p: Resident): string[] {
    const mine = this.open(p).slice(-4).map(d => { const o = this.person(d.a === p.id ? d.b : d.a); return d.kind === 'peace' ? `You made peace with ${o.name}.` : d.kind === 'lend' ? (d.a === p.id ? `${o.name} owes you ${crowns(d.owed)}, due on day ${d.due}.` : `You owe ${o.name} ${crowns(d.owed)}, due on day ${d.due}.`) : d.a === p.id ? `You paid ${o.name} for this: ${d.text}.` : `${o.name} paid you to do this: ${d.text}.`; }); return mine.length ? [`Your deals: ${mine.join(' ')}`] : [];
  }
}
