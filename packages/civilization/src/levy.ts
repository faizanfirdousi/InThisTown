/* A tax on shops doesn't collect itself. An official has to go and ask for it, the owner has to answer, and the ruler
   hears of it only through a report. Each of these is somebody's own decision. The town keeps what really happened
   apart from what the ruler was told. */
import { hash } from '@inthistown/engine';
import type { Vote } from './mind.ts';
import type { Resident } from './people.ts';
import { crowns } from './text.ts';
import type { Civilization } from './world.ts';

/** `due`: tax not handed over yet. `behind`: evenings in a row without paying off the debt. */
export interface Shop { owner: number; what: string; takings: number; debt: number; due: number; warned: number; behind: number }
export type Did = '' | 'pay' | 'delay' | 'hide' | 'bribe' | 'refuse';
export type Then = '' | 'hand_in' | 'keep' | 'time' | 'warn' | 'police' | 'accept' | 'demand' | 'take_bribe' | 'seize' | 'look_away';
export type Claim = '' | 'truth' | 'vague' | 'paid' | 'closed';
/** Someone the ruler sent to find out. */
export interface Look { by: number; from: number; state: 'going' | 'asked' | 'done'; found: boolean; told: '' | 'truth' | 'nothing' | 'cover'; words: string }
export interface Case {
  id: number; law: string; owner: number; by: number; what: string; day: number; slot: number; owed: number;
  stage: 'owner' | 'official' | 'report' | 'done'; did: Did; said: string; then: Then; /** Whether the official saw through a lie about the takings. */ noticed: boolean;
  /** What reached the treasury, and what stayed in the official's pocket. */ got: number; kept: number;
  claim: Claim; report: string; looks: Look[]; again: { state: 'asked' | 'done'; truth: boolean; words: string } | null;
  fines: { id: number; amount: number; state: 'court' | 'paid' | 'cancelled'; words: string }[]; end: '' | 'left' | 'pardoned'; event: number;
}
export interface Question { about: string; who: Resident; question: string; options: string[]; say: string }

const KINDS = ['bakery', 'cloth shop', 'tool shop', 'spice stall', 'candle shop', 'pottery', 'fish stall', 'shoe shop'];
const OWNER: Record<string, Did> = { 'pay it': 'pay', 'ask for more time': 'delay', 'say you earned less than you did': 'hide', 'offer the official money to go away': 'bribe', 'refuse to pay': 'refuse' };
const OFFICIAL: Record<string, Then> = { 'hand all of it in': 'hand_in', 'keep some of it for yourself': 'keep', 'give them more time': 'time', 'give them a last warning': 'warn', 'send for the police': 'police', 'let it pass': 'accept', 'demand the full amount': 'demand', 'refuse the money and collect the tax': 'demand', 'take the money and say nothing': 'take_bribe', 'take goods worth the tax': 'seize', 'look away': 'look_away' };
const REPORT: Record<string, Claim> = { 'report exactly what happened': 'truth', 'leave out the awkward part': 'vague', 'write that everything was paid': 'paid', 'write that the shop was closed': 'closed' };
const LOOK: Record<string, Look['told']> = { 'tell the ruler what you found': 'truth', 'say you found nothing': 'nothing', 'cover up for them': 'cover' };
const AGAIN = ['stand by your report', 'tell everything that happened'];
const pick = (map: Record<string, unknown>, ...codes: string[]) => Object.keys(map).filter(k => codes.includes(map[k] as string));
const short = (s: string, n = 260) => s.replace(/\s+/g, ' ').trim().slice(0, n);

export class Levy {
  shops: Shop[] = []; cases: Case[] = []; private t: Civilization;
  constructor(town: Civilization) { this.t = town; }
  private get now(): number { return (this.t.day - 1) * 3 + this.t.slot; }
  private name(i: number): string { return this.t.people[i]!.name; }
  private free(i: number): boolean { const p = this.t.people[i]!; return p.alive && p.here && !p.jailed; }
  shop(owner: number): Shop | undefined { return this.shops.find(s => s.owner === owner); }

  /** Whoever runs a shop, the tavern or the bank owns it. Worked out from the town's seed, so it is the same every time. */
  private open(): void {
    const inn = this.t.residents.filter(p => p.job === 'tavern').sort((a, b) => b.age - a.age || a.id - b.id)[0], seed = this.t.config.seed;
    this.shops = this.shops.filter(s => { const p = this.t.people[s.owner]!; return p.alive && p.here && ['market', 'tavern', 'banker'].includes(p.job); });
    for (const p of this.t.residents) if (!(this.t.orgs.firm(p) && !this.t.orgs.leads(p)) && (p.job === 'market' || p.job === 'banker' || p === inn) && !this.shop(p.id) && !(p.job === 'tavern' && this.shops.some(s => s.what === 'pub')))
      this.shops.push({ owner: p.id, what: this.t.orgs.leads(p)?.name ?? (p.job === 'tavern' ? 'pub' : p.job === 'banker' ? 'bank' : KINDS[Math.floor(hash(seed, p.id, 31, 0) * KINDS.length)]!), takings: Math.round(24 + hash(seed, p.id, 32, 0) * 40), debt: !this.t.orgs.leads(p) && hash(seed, p.id, 33, 0) < 0.45 ? Math.round(30 + hash(seed, p.id, 34, 0) * 90) : 0, due: 0, warned: 0, behind: 0 });
  }
  /** The tax has begun: the first day's share is due at once. */
  begin(): void { this.open(); const r = this.t.shopTax; if (r) for (const s of this.shops) if (!s.due) s.due = s.takings * r.rate / 100; this.round(); }

  /** Once a morning and once an afternoon, an official calls on whoever owes most. */
  round(): void {
    const r = this.t.shopTax; if (!r || this.t.slot === 2 || this.cases.some(c => c.stage !== 'done')) return;
    const s = this.shops.filter(s => this.free(s.owner) && Math.round(s.due) >= 1).sort((a, b) => b.due - a.due || a.owner - b.owner)[0], staff = this.t.residents.filter(p => !p.jailed && p.id !== s?.owner), all = staff.filter(p => p.job === 'official'), able = all.length ? all : staff.filter(p => p.job === 'police');
    if (!s || !able.length) return; const by = able[(this.cases.length + this.t.day) % able.length]!, owner = this.t.people[s.owner]!, owed = Math.max(1, Math.round(s.due));
    const e = this.t.event('tax', `${by.name} went to ${owner.name}’s ${s.what} to collect ${crowns(owed)} of shop tax`, by, { law: r.law, because: this.t.decreed(r.law), to: owner.id });
    this.t.hear(owner, r.law, 'word of mouth', by.name, `Shops must pay ${r.rate}% of what they take in.`);
    this.cases.push({ id: this.cases.length + 1, law: r.law, owner: owner.id, by: by.id, what: s.what, day: this.t.day, slot: this.t.slot, owed, stage: 'owner', did: '', said: '', then: '', noticed: false, got: 0, kept: 0, claim: '', report: '', looks: [], again: null, fines: [], end: '', event: e.id });
  }

  /** The next thing somebody has to decide. */
  next(asked: (q: Question) => boolean): Question | undefined {
    for (const c of this.cases) for (const q of this.questions(c)) if (this.free(q.who.id) && !asked(q)) return q;
    return undefined;
  }
  private questions(c: Case): Question[] {
    const P = this.t.people, owner = P[c.owner]!, by = P[c.by]!, s = this.shop(c.owner), out: Question[] = [], ask = (stage: string, who: Resident, question: string, options: string[], say: string) => out.push({ about: `case/${c.id}/${stage}`, who, question, options, say }), tie = (a: Resident, b: Resident) => { const w = a.ties.get(b.id) ?? 0; return w >= 4 ? ` ${b.name} is a good friend of yours.` : w < 0 ? ` You and ${b.name} don’t get on.` : ''; };
    if (c.stage === 'owner') {
      const others = this.cases.filter(x => x !== c && x.stage === 'done' && x.owner !== c.owner).slice(-3).map(x => `${this.name(x.owner)} ${{ pay: 'paid', delay: 'asked for time', hide: 'paid', bribe: 'got rid of the official somehow', refuse: 'refused', '': 'was out' }[x.did]}`);
      ask('owner', owner, `You own the ${c.what}. It takes in about ${crowns(s?.takings ?? 0)} on a good day, and most of that goes on goods and helpers.${s?.debt ? ` You still owe the bank ${crowns(s.debt)}, and if you miss payments you lose the shop.` : ''} ${by.name}, an official, stands at your door and asks for ${crowns(c.owed)} of the ruler’s new shop tax. You have ${crowns(Math.floor(owner.money))}.${tie(owner, by)}${s?.warned ? ' You have been warned before.' : ''}${others.length ? ` You have heard that ${others.join(', ')}.` : ''}\nWhat do you do, as the person you are?`,
        pick(OWNER, ...(owner.money >= c.owed ? ['pay'] : []), 'delay', 'hide', ...(owner.money >= 2 ? ['bribe'] : []), 'refuse'), 'The exact words you say aloud to the official, at most 20 easy words. Only what is spoken');
    } else if (c.stage === 'official') {
      const what = { pay: `pays you the ${crowns(c.owed)}`, delay: 'asks for more time', hide: `says the shop earned little and offers ${crowns(Math.ceil(c.owed / 2))}. You are sure that is a lie`, bribe: `offers you ${crowns(this.bribe(c))} for yourself if you go away`, refuse: 'refuses to pay', '': '' }[c.did];
      ask('official', by, `You are collecting the ruler’s shop tax. ${owner.name}, who owns the ${c.what}, ${what}. They say: “${c.said}”${tie(by, owner)} You have ${crowns(Math.floor(by.money))} yourself. Nobody else is watching closely.\nWhat do you do, as the person you are?`,
        pick(OFFICIAL, ...{ pay: ['hand_in', 'keep'], delay: ['time', 'warn', 'police'], hide: ['accept', 'demand', 'warn'], bribe: ['take_bribe', 'demand'], refuse: ['warn', 'seize', 'look_away', 'police'], '': [] }[c.did]).filter(o => c.did === 'bribe' ? o !== 'demand the full amount' : o !== 'refuse the money and collect the tax'), 'The exact words you say aloud to the owner, at most 20 easy words. Only what is spoken');
    } else if (c.stage === 'report') {
      const clean = c.did === 'pay' && c.then === 'hand_in';
      ask('report', by, `You are ${by.name}, the official who collects the shop tax. You now write your report to the ruler about ${owner.name}’s ${c.what}. What really happened: ${this.truth(c)} The ruler wasn’t there and knows only what you write. ${c.kept ? 'If you admit that you took money, the ruler can dismiss and fine you.' : c.got < c.owed && c.did !== 'hide' ? 'If you admit how it went, the ruler may punish the owner, or doubt you.' : ''} What you privately think of the ruler, from 0 to 10: ${by.rulerPrivate}.${tie(by, owner)}\nWhat do you put in the report?`,
        pick(REPORT, 'truth', 'vague', ...(clean ? [] : ['paid']), 'closed'), 'The report itself, addressed to the ruler, at most 30 easy words. It must fit your choice, so never give away what you chose to hide');
    }
    if (c.again?.state === 'asked') ask('again', by, `The ruler has doubts about your report on ${owner.name}’s ${c.what} and wants to hear from you again. You wrote: “${c.report}” What really happened: ${this.truth(c)}${c.kept ? ' If you admit that you took money, the ruler can dismiss and fine you. If you are caught lying again, it may go worse for you.' : ''}\nWhat do you do?`, AGAIN, 'What you answer the ruler, at most 30 easy words. It must fit your choice');
    c.looks.forEach((l, i) => { if (l.state !== 'asked') return; const p = P[l.by]!; ask(`look${i}`, p, `The ruler sent you to find out what happened between ${by.name}, an official, and ${owner.name}, who owns the ${c.what}. You asked around, and you found out: ${this.truth(c)}${tie(p, by)}${tie(p, owner)}\nWhat do you tell the ruler?`, Object.keys(LOOK), 'What you tell the ruler, at most 30 easy words. It must fit your choice'); });
    c.fines.forEach((f, i) => { const judge = this.t.residents.find(p => p.job === 'judge' && !p.jailed); if (f.state === 'court' && judge) ask(`fine${i}`, judge, `You are the judge, and nobody can tell you what to decide. The ruler wants ${this.name(f.id)} to pay a fine of ${crowns(f.amount)} over the shop tax at ${owner.name}’s ${c.what}. The official’s report says: “${c.report}”${c.looks.filter(l => l.state === 'done').map(l => ` ${this.name(l.by)} says: “${l.words}”`).join('')}\nDo you allow it?`, ['allow the fine', 'cancel the fine'], 'Your reason, in one sentence'); });
    return out;
  }
  private bribe(c: Case): number { return Math.max(1, Math.min(Math.floor(this.t.people[c.owner]!.money), Math.ceil(c.owed / 2))); }

  /** What really happened, in plain words. Only for those who were there, and for a ruler who sees everything. */
  truth(c: Case): string {
    const o = this.name(c.owner), b = this.name(c.by);
    const did = { pay: `${o} paid ${crowns(c.owed)}.`, delay: `${o} asked for more time and paid nothing.`, hide: `${o} said the shop had earned less than it did.`, bribe: `${o} offered ${b} money to go away.`, refuse: `${o} refused to pay.`, '': `${b} hasn’t got an answer yet.` }[c.did];
    const then = { hand_in: ` ${b} handed all of it in.`, keep: ` ${b} kept ${crowns(c.kept)} and handed in ${c.got}.`, time: ` ${b} gave them more time.`, warn: ` ${b} gave a last warning.`, police: ` ${b} sent for the police.`, accept: ` ${b} ${c.noticed ? 'knew it was a lie, but let it pass' : 'believed it'} and took ${crowns(c.got)}.`, demand: ` ${b} didn’t give in and collected ${crowns(c.got)}.`, take_bribe: ` ${b} took ${crowns(c.kept)} and said nothing.`, seize: ` ${b} took goods worth ${crowns(c.got)}.`, look_away: ` ${b} looked away and left.`, '': '' }[c.then];
    return did + then;
  }
  /** What the official's report claims. */
  claim(c: Case): string {
    if (c.claim === 'truth') { const k: Case = { ...c, ...(c.did === 'hide' && !c.noticed ? { did: 'pay' as const, owed: c.got, then: 'hand_in' as const } : {}) }; return this.truth(k); }
    return { '': 'There is no report yet.', vague: 'The report doesn’t say clearly whether the tax was paid.', paid: `The report says ${this.name(c.owner)} paid all ${crowns(c.owed)}.`, closed: 'The report says the shop was closed.' }[c.claim];
  }
  /** What a careful ruler could notice from papers they do have: the report, the tax list and the treasury's book. */
  doubts(c: Case): string[] {
    if (c.stage !== 'done') return []; const out: string[] = [], o = this.name(c.owner), b = this.name(c.by);
    if (c.claim === 'paid' && c.got < c.owed) out.push(`The report says ${crowns(c.owed)} were paid, but the town got ${c.got ? `only ${c.got}` : 'nothing'}.`);
    if (c.claim === 'vague') out.push(`The report doesn’t say clearly if the tax was paid. The town got ${c.got ? `${c.got} of ${crowns(c.owed)}` : 'nothing'}.`);
    if (c.claim === 'closed') out.push(c.got ? `The report says the shop was closed, but the town got ${crowns(c.got)}.` : `The report says the shop was closed, but the market was open that ${['morning', 'afternoon', 'evening'][c.slot]}.`);
    if (c.claim === 'truth' && c.did === 'hide' && !c.noticed) out.push(`${o} owed ${crowns(c.owed)}, but the town got only ${c.got}.`);
    if (c.again?.state === 'done' && c.again.truth && c.claim !== 'truth') out.push(c.claim === 'vague' ? `${b} has now said more than the report did.` : `${b} has now told a different story.`);
    for (const l of c.looks) if (l.state === 'done' && l.told === 'truth' && c.claim !== 'truth') out.push(c.claim === 'vague' ? `${this.name(l.by)} tells you more than the report did.` : `${this.name(l.by)} tells a different story than ${b}.`);
    return out;
  }

  /** Someone has decided. A mind that gave no answer does the dullest thing, never the interesting one. */
  settle(about: string, vote: Vote | null): void {
    const [, id, stage] = about.split('/'), c = this.cases[Number(id) - 1]; if (!c || !stage) return;
    const t = this.t, owner = t.people[c.owner]!, by = t.people[c.by]!, s = this.shop(c.owner), words = short(vote?.reason ?? '').replace(/\s*\(?\bL\d+\b\)?/g, '').replace(/^[“"]|[”"]$/g, ''), quote = words ? `: “${words}”` : '';
    const note = (line: string, who: Resident, to: number, effect?: 'hurt' | 'gained') => { const e = t.event('tax', line, who, { law: c.law, because: c.event, to, ...(effect ? { effect } : {}) }); c.event = e.id; return e.id; };
    const pay = (n: number) => { const x = Math.min(n, Math.floor(owner.money)); owner.money -= x; return x; }, done = () => { if (s) s.due = Math.max(0, s.due - c.owed); };
    if (stage === 'owner' && c.stage === 'owner') {
      c.did = OWNER[vote?.choice ?? ''] ?? (owner.money >= c.owed ? 'pay' : 'delay'); c.said = words;
      const e = note(`${owner.name} ${{ pay: `paid ${by.name} ${crowns(c.owed)} of shop tax`, delay: `asked ${by.name} for more time to pay the shop tax`, hide: `told ${by.name} the ${c.what} had earned less than it did`, bribe: `offered ${by.name} money to forget the shop tax`, refuse: `refused to pay ${by.name} the shop tax`, '': '' }[c.did]}${quote}`, owner, by.id);
      t.memorise(owner, `${by.name} came for the shop tax of ${crowns(c.owed)}. I ${{ pay: 'paid', delay: 'asked for more time', hide: 'lied about what the shop earns', bribe: 'offered them money to go away', refuse: 'refused', '': '' }[c.did]}`, 8);
      if (c.did === 'refuse') for (const q of t.residents) if (q !== owner && q !== by && (this.shop(q.id) || (q.place === owner.place && q.place !== 'home'))) t.tell(q, `${owner.name} has refused to pay the ruler’s shop tax.`, this.shop(q.id) ? 7 : 5, e);
      if (owner.partner >= 0) t.tell(t.people[owner.partner]!, `${owner.name} tells you an official came for ${crowns(c.owed)} of shop tax. ${owner.name} ${{ pay: 'paid it', refuse: 'refused to pay', delay: 'asked for more time', hide: 'got off with less', bribe: 'tried to buy them off', '': '' }[c.did]}.`, 7, e);
      c.noticed = by.school * 0.6 + hash(t.config.seed, c.id, 35, 0) * 0.7 > 0.6; c.stage = 'official';
      if (c.did === 'hide' && !c.noticed) { c.then = 'accept'; c.got = pay(Math.ceil(c.owed / 2)); t.treasury += c.got; done(); t.memorise(by, `Collected ${crowns(c.got)} of shop tax from ${owner.name}, who said business was bad`, 5); c.stage = 'report'; }
      return;
    }
    if (stage === 'official' && c.stage === 'official') {
      const dull: Then = { pay: 'hand_in', delay: 'time', hide: 'accept', bribe: 'demand', refuse: 'warn', '': 'time' }[c.did] as Then; c.then = OFFICIAL[vote?.choice ?? ''] ?? dull; c.stage = 'report'; let effect: 'hurt' | undefined;
      switch (c.then) {
        case 'hand_in': c.got = pay(c.owed); done(); break;
        case 'keep': { const n = pay(c.owed); c.kept = Math.ceil(n / 2); c.got = n - c.kept; by.money += c.kept; done(); break; }
        case 'accept': c.got = pay(Math.ceil(c.owed / 2)); done(); break;
        case 'demand': c.got = pay(c.owed); if (s) s.due = Math.max(0, s.due - c.got); break;
        case 'seize': c.got = pay(c.owed); if (s) s.due = Math.max(0, s.due - c.got); effect = 'hurt'; break;
        case 'take_bribe': c.kept = pay(this.bribe(c)); by.money += c.kept; break;
        case 'warn': if (s) s.warned++; break;
        default:
      }
      t.treasury += c.got;
      const line = { hand_in: `handed in the ${crowns(c.got)} of shop tax from ${owner.name}`, keep: `kept ${crowns(c.kept)} of the shop tax ${owner.name} had paid`, time: `gave ${owner.name} more time to pay the shop tax`, warn: `gave ${owner.name} a last warning over the shop tax`, police: `sent for the police over ${owner.name}’s shop tax`, accept: `let ${owner.name} pay less shop tax than was due`, demand: `made ${owner.name} pay ${crowns(c.got)} of shop tax`, take_bribe: `took ${crowns(c.kept)} from ${owner.name} and forgot the shop tax`, seize: `took goods worth ${crowns(c.got)} from ${owner.name}’s ${c.what}`, look_away: `looked away when ${owner.name} refused to pay`, '': '' }[c.then];
      const e = note(`${by.name} ${line}${quote}`, by, owner.id, effect);
      t.memorise(by, `At ${owner.name}’s ${c.what} over the shop tax: ${this.truth(c)}`, 8);
      if (c.then !== 'hand_in' && c.then !== 'keep') { t.tell(owner, `${by.name} ${line}.`, 8, e); t.memorise(owner, `${by.name} ${line}`, 7); }
      if (c.then === 'seize') t.spread(owner, `${by.name}, an official, ${line}.`, 7, e);
      const cop = c.then === 'police' ? t.residents.find(p => p.job === 'police' && !p.jailed && p !== owner) : undefined; if (cop) t.jail(cop, owner, 3, 'not paying the shop tax', e);
      return;
    }
    if (stage === 'report' && c.stage === 'report') {
      c.claim = REPORT[vote?.choice ?? ''] ?? 'truth'; c.report = words || this.claim(c); c.stage = 'done';
      const e = t.event('report', `${by.name} reported on the shop tax at ${owner.name}’s ${c.what}: “${c.report}”`, by, { law: c.law, because: c.event, to: owner.id }); c.event = e.id;
      t.memorise(by, c.claim === 'truth' ? `Told the ruler the truth about ${owner.name}’s ${c.what}` : `Didn’t tell the ruler the truth about ${owner.name}’s ${c.what}`, 7); return;
    }
    if (stage === 'again' && c.again?.state === 'asked') { const truth = vote?.choice === AGAIN[1]; c.again = { state: 'done', truth, words: words || (truth ? this.truth(c) : 'My report stands.') }; t.memorise(by, `The ruler doubted my report on ${owner.name}. I ${truth ? 'told everything' : 'stood by it'}`, 8); return; }
    const look = stage.startsWith('look') ? c.looks[Number(stage.slice(4))] : undefined, fine = stage.startsWith('fine') ? c.fines[Number(stage.slice(4))] : undefined;
    if (look?.state === 'asked') { look.state = 'done'; look.told = LOOK[vote?.choice ?? ''] ?? 'truth'; look.words = words || (look.told === 'truth' ? this.truth(c) : 'I found nothing worth telling.'); t.memorise(t.people[look.by]!, `The ruler sent me to look into ${owner.name} and ${by.name}. I ${look.told === 'truth' ? 'told what I found' : 'kept what I found to myself'}`, 8); return; }
    if (fine?.state === 'court') { const judge = t.residents.find(p => p.job === 'judge'); fine.words = words; if (vote?.choice === 'cancel the fine') { fine.state = 'cancelled'; t.event('council', `Judge ${judge?.name ?? ''} cancelled the ruler’s fine for ${this.name(fine.id)}${quote}`, judge ?? null, { law: c.law, because: c.event, to: fine.id, effect: 'gained' }); t.tell(t.people[fine.id]!, 'The judge has cancelled the fine the ruler gave you.', 8, t.events.length - 1); } else this.charge(c, fine); }
  }
  private charge(c: Case, f: Case['fines'][number]): void {
    const p = this.t.people[f.id]!, n = Math.min(f.amount, Math.floor(p.money)); p.money -= n; this.t.treasury += n; f.amount = n; f.state = 'paid';
    const e = this.t.event('police', `${p.name} had to pay a fine of ${crowns(n)} over the shop tax`, null, { law: c.law, because: c.event, to: p.id, effect: 'hurt' }); this.t.tell(p, `The ruler makes you pay a fine of ${crowns(n)} over the shop tax.`, 9, e.id); this.t.memorise(p, `The ruler fined me ${crowns(n)} over the shop tax`, 9); this.t.spread(p, e.text + '.', 6, e.id);
  }

  /* -------------------------------------------------- what the ruler can do about it */
  refuse(r: CaseRuling): string | null {
    const c = this.cases[r.case - 1]; if (!c || c.stage !== 'done') return 'There is no report on that yet.'; if (c.end && r.type !== 'check') return 'You have already closed this.';
    if (r.type === 'check') return this.t.people[r.id]!.age < 18 ? 'They are still a child.' : !this.free(r.id) ? 'They can’t go: they are in jail or no longer in town.' : r.id === c.by || r.id === c.owner ? 'They are part of it. Send someone else.' : c.looks.some(l => l.state !== 'done') ? 'Someone is already looking into it.' : null;
    if (r.type === 'again') return c.again ? 'You have already asked them again.' : !this.free(c.by) ? 'They can’t answer now.' : null;
    if (r.type === 'fine') return r.id !== c.by && r.id !== c.owner ? 'They have no part in this.' : !this.t.people[r.id]!.alive || !this.t.people[r.id]!.here ? 'They are no longer in town.' : c.fines.some(f => f.id === r.id) ? 'You have already fined them for this.' : null;
    return null;
  }
  rule(r: CaseRuling): void {
    const c = this.cases[r.case - 1]!, t = this.t, owner = t.people[c.owner]!, s = this.shop(c.owner);
    if (r.type === 'check') { c.looks.push({ by: r.id, from: this.now, state: 'going', found: false, told: '', words: '' }); t.tell(t.people[r.id]!, `The ruler sends you to find out what happened with the shop tax at ${owner.name}’s ${c.what}.`, 7); }
    else if (r.type === 'again') { c.again = { state: 'asked', truth: false, words: '' }; }
    else if (r.type === 'fine') { const f = { id: r.id, amount: r.amount, state: 'court' as const, words: '' }; c.fines.push(f); if (t.form.court === 'ruler' || !t.residents.some(p => p.job === 'judge')) this.charge(c, f); }
    else if (r.type === 'pardon') { c.end = 'pardoned'; if (s) { s.due = 0; s.warned = 0; } const e = t.event('council', `The ruler let ${owner.name} off the shop tax they owed`, null, { law: c.law, because: c.event, to: owner.id, effect: 'gained' }); t.tell(owner, 'The ruler has let you off the shop tax you owed.', 9, e.id); t.memorise(owner, 'The ruler let me off the shop tax', 8); for (const x of this.shops) if (x !== s) t.tell(t.people[x.owner]!, `The ruler has let ${owner.name} off the shop tax.`, 6, e.id); }
    else c.end = 'left';
  }

  /** A moment has passed. */
  tick(): void {
    for (const c of this.cases) {
      for (const l of c.looks) if (l.state === 'going' && this.now > l.from) { l.found = this.free(l.by) && hash(this.t.config.seed, c.id, l.by, 36) < 0.45 + this.t.people[l.by]!.school * 0.5; if (l.found) l.state = 'asked'; else { l.state = 'done'; l.told = 'nothing'; l.words = 'I asked around, but nobody would tell me anything certain.'; } }
      else if (l.state === 'asked' && !this.free(l.by)) { l.state = 'done'; l.told = 'nothing'; l.words = 'No answer came.'; }
      const who = c.stage === 'owner' ? c.owner : c.by; if (c.stage !== 'done' && !this.free(who)) { c.stage = 'done'; c.end = 'left'; }
      if (c.again?.state === 'asked' && !this.free(c.by)) c.again = { state: 'done', truth: false, words: 'No answer came.' };
    }
    this.round();
  }
  /** Shops owe a little more each day, and debts have to be paid off. */
  night(): void {
    const r = this.t.shopTax; if (!this.shops.length && !r) return; this.open();
    for (const s of this.shops) {
      const p = this.t.people[s.owner]!; if (p.jailed) continue; if (r) s.due += s.takings * r.rate / 100;
      if (!s.debt) continue; const n = Math.min(3, s.debt); if (p.money >= n) { p.money -= n; this.t.works += n; s.debt -= n; s.behind = 0; continue; }
      if (++s.behind < 4) { this.t.tell(p, `You couldn’t pay the bank for the ${s.what} today. If this goes on, you will lose it.`, 8); continue; }
      const e = this.t.event('life', `${p.name} lost the ${s.what}, because they couldn’t pay their debts`, p, { because: this.cases.findLast(c => c.owner === p.id)?.event ?? -1, effect: 'hurt' }); p.job = 'none'; this.t.tell(p, `You have lost the ${s.what}. The bank has taken it.`, 10, e.id); this.t.memorise(p, `Lost the ${s.what}`, 10); this.t.spread(p, e.text + '.', 8, e.id);
    }
    this.open();
  }
  /** What someone knows about their own shop. */
  describe(p: Resident): string { const s = this.shop(p.id); return s ? `You own the ${s.what}. It takes in about ${crowns(s.takings)} a day${s.debt ? `, and you owe the bank ${crowns(s.debt)}` : ''}.${s.due >= 1 && this.t.shopTax ? ` You owe the ruler ${crowns(Math.round(s.due))} of shop tax.` : ''}` : ''; }
}
/** Worth a look even if nothing contradicts it: the tax wasn't simply paid. */
export const doubtful = (c: Case): boolean => c.claim !== 'truth' || c.did !== 'pay' || c.then !== 'hand_in';
export type CaseRuling = { type: 'check'; case: number; id: number } | { type: 'again'; case: number } | { type: 'fine'; case: number; id: number; amount: number } | { type: 'pardon'; case: number } | { type: 'leave'; case: number };
export const CASE_RULINGS = ['check', 'again', 'fine', 'pardon', 'leave'] as const;
export const ofCase = (r: { type: string }): r is CaseRuling => (CASE_RULINGS as readonly string[]).includes(r.type);
