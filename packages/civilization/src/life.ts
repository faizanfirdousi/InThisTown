/* How a town goes on for longer than one lifetime: couples, babies, adoption, grief, funerals and what the dead leave behind.
   Chance only decides when a question comes up. The people themselves give the answer, each with their own mind. */
import { hash } from '@inthistown/engine';
import { SCHOOL, THINKS, YEAR, isChild, related, relatives } from './families.ts';
import type { Vote } from './mind.ts';
import { couldLove, describeGrown, newcomer } from './people.ts';
import type { Resident } from './people.ts';
import { FAITHS, PEOPLES, RANKS, TRADES, tradeOf } from './society.ts';
import type { Job } from './society.ts';
import { crowns, plain, text } from './text.ts';
import type { Civilization } from './world.ts';

/** Days until a baby comes: nine months, in a town where ten days are a year. */
export const WAIT = 8;
/** What a family pays for having more children than a rule allows. */
export const TOO_MANY = 40;
export const YES = 'yes', NO = 'no';
type About = 'couple' | 'baby' | 'city' | 'own';
/** Something people have to agree on. They are asked one after the other. */
export interface Wish { n: number; about: About; who: number[]; /** What those who were asked said. All of them said yes. */ said: string[]; /** The child it is about, if they are here already. */ child: number }

export class Life {
  wish: Wish | null = null;
  /** Whose funeral is on which afternoon, and who goes. */
  funerals: { id: number; day: number; who: number[] }[] = [];
  private t: Civilization; private n = 0; private asked = new Map<string, number>();
  /** How often people were asked, and how often all of them said yes. If many say no, the question comes up more often. */
  private asks = { couple: { n: 1, yes: 0.5 }, baby: { n: 1, yes: 0.5 } };
  constructor(t: Civilization) { this.t = t; }

  private luck(k: number, of = 0): number { return hash(this.t.config.seed, this.t.day, 9100 + k, of); }
  private there(p: Resident | undefined): p is Resident { return !!p && p.alive && p.here && !p.jailed; }
  private kids(of: Resident[]): Resident[] { return this.t.residents.filter(c => isChild(c) && of.some(p => c.parents.includes(p.id))); }
  private lately(key: string, days: number): boolean { return this.t.day - (this.asked.get(key) ?? -999) < days; }

  /** People think again sooner when the town is getting empty. */
  private pause(days: number): number { return Math.max(4, days * Math.min(1, (this.t.residents.length / this.t.config.size) ** 3)); }

  /* ------------------------------------------------ questions */
  private stands(w: Wish): boolean { return [...w.who, ...(w.child >= 0 ? [w.child] : [])].every(i => this.there(this.t.people[i])); }
  /** Asking changes nothing, because only answers are written down. */
  next(): { about: string; who: Resident; question: string; options: string[] } | undefined {
    const w = this.wish; if (!w) return undefined; const who = w.who.map(i => this.t.people[i]!);
    if (!this.stands(w)) return undefined;
    const p = who[w.said.length]!; return { about: `wish/${w.n}`, who: p, options: [YES, NO], question: this.question(w, p, who.find(q => q !== p)) };
  }
  private question(w: Wish, p: Resident, q: Resident | undefined): string {
    const t = this.t, child = t.people[w.child], first = w.said.length ? ` ${q!.name} has already said yes${w.said[0] ? `: “${w.said[0]}”` : '.'}` : '', end = '\nThink of the years ahead, not of today’s work. What do you say, as the person you are? Some people say yes and some say no. Give your reason in one short, easy sentence.';
    if (w.about === 'couple') return `You and ${q!.name} (${q!.age}, ${tradeOf(q!.job)}) have grown close. You could live together as a couple and share a home and your money.${first}\nDo you want to live with ${q!.name}?${end}`;
    if (w.about === 'own') return `${child!.name}, who is ${child!.age}, lost their parents and lives with you${q ? ` and ${q.name}` : ''} now. You could adopt ${child!.name}. Then ${child!.name} is your own child for good.${first}\nDo you want to adopt ${child!.name}?${end}`;
    const many = this.kids([p, ...(q ? [q] : [])]).length, limit = t.order.limit, gift = t.order.gift, knows = (law: string) => p.heard.some(h => h.law === law), rules = [
      ...(limit && knows(limit.law.id) && many >= limit.amount ? [`By a rule of the ruler, a family may have ${limit.amount} ${limit.amount === 1 ? 'child' : 'children'} at most. With one more, you would have to pay ${crowns(TOO_MANY)}.`] : []), ...(gift && knows(gift.law.id) ? [`By a rule of the ruler, a family gets ${crowns(gift.amount)} for each new baby.`] : [])];
const what = w.about === 'baby' ? `${many ? 'another' : 'a'} baby` : `${many ? 'another child, a small one' : 'a small child'} from the city who has no parents`, verb = w.about === 'baby' ? 'have' : 'adopt', together = Math.floor(p.money + q!.money), wishes = !w.said.length; // it comes up because one of the two wishes for it
    return `${wishes ? `For some time now, you have wished to ${verb} ${what} with ${q!.name}, your partner.` : `${q!.name}, your partner, wishes to ${verb} ${what} with you, and asks you tonight${w.said[0] ? `: “${w.said[0]}”` : '.'}`} You have ${many ? `${many} ${many === 1 ? 'child' : 'children'}` : 'no children'} now. ${together >= 40 ? `You two have ${crowns(together)} and work, so there is enough food for one more` : `You two have only ${crowns(together)}, so it would not be easy`}. You two have talked about it often, and now it is time to decide. A small child is a lot of joy and a lot of work.${rules.length ? ' ' + rules.join(' ') : ''}\nDo you want to ${verb} ${w.about === 'baby' ? what : 'a child'}?${end}`;
  }
  settle(about: string, id: number, vote: Vote | null): void {
    const w = this.wish, t = this.t; if (!w || about !== `wish/${w.n}` || w.who[w.said.length] !== id || !this.stands(w)) return; const p = t.people[id]!, others = w.who.filter(i => i !== id).map(i => t.people[i]!), said = text(plain(vote?.reason ?? ''), 160);
    if (vote?.choice !== YES) { // a no is between them. Whoever couldn't answer hasn't said yes
      this.wish = null; if (vote && w.said.length) for (const q of others) { t.tell(q, `${p.name} doesn’t want ${w.about === 'couple' ? 'to live with you' : w.about === 'baby' ? 'a baby' : 'to adopt a child'} now${said ? `: “${said}”` : '.'}`, 7); } return;
    }
    w.said.push(said); if (w.said.length < w.who.length) return; this.wish = null; if (w.about !== 'own') this.asks[w.about === 'couple' ? 'couple' : 'baby'].yes++; const all = w.who.map(i => t.people[i]!), [a, b] = all as [Resident, Resident | undefined];
    if (w.about === 'couple') { if (b && a.partner < 0 && b.partner < 0) t.join(a, b); return; }
    if (w.about === 'own') { const c = t.people[w.child]!; c.parents = [...c.parents, ...w.who]; c.fostered = false; t.event('life', `${this.names(all)} adopted ${c.name}, who is ${c.age}`, a, { to: c.id, effect: 'gained' }); this.welcome(c, `Adopted ${c.name}`); if (c.age >= 6) { t.tell(c, `${this.names(all)} adopted you. You are their child now.`, 10, t.events.length - 1); t.memorise(c, `Was adopted by ${this.names(all)}`, 10); } return; }
    if (w.about === 'city') { this.arrive(a, b!, 1 + Math.floor(this.luck(9, a.id) * 5)); return; }
    const mother = a.gender === 'woman' ? a : b!, other = mother === a ? b! : a; mother.expecting = { with: other.id, due: t.day + WAIT };
    t.event('life', `${mother.name} and ${other.name} are expecting a baby`, mother, { to: other.id, effect: 'gained' }); const e = t.events.length - 1; for (const x of all) { t.tell(x, `You and ${x === a ? b!.name : a.name} are going to have a baby, in about ${WAIT} days.`, 8, e); t.memorise(x, 'We are going to have a baby', 8); } t.spread(mother, `${mother.name} and ${other.name} are expecting a baby.`, 5, e);
  }
  private names(of: (Resident | undefined)[]): string { return of.filter(p => !!p).map(p => p.name).join(' and '); }

  /* ------------------------------------------------ every night, once the new day has begun */
  night(): void {
    const t = this.t; this.funerals = this.funerals.filter(f => f.day >= t.day);
    for (const p of t.residents) { if (p.grief && p.grief.until < t.day) p.grief = null; if (p.expecting && p.expecting.due <= t.day) { const other = t.people[p.expecting.with]!; p.expecting = null; this.arrive(p, other, 0); } }
    for (const p of t.residents) if ((t.day - 1) % YEAR === p.birthday) this.befriend(p);
    this.successor(); if (t.residents.length < t.config.size * 0.9 && this.luck(10) < 0.12) this.moveIn();
    if (this.wish && !this.stands(this.wish)) this.wish = null; // someone is gone or in jail
    if (this.wish) return; const live = t.residents.length, size = t.config.size, ask = (about: About, who: Resident[], child = -1) => { if (about !== 'own') this.asks[about === 'couple' ? 'couple' : 'baby'].n++; this.wish = { n: ++this.n, about, who: who.map(p => p.id), said: [], child }; };
    const often = (k: 'couple' | 'baby') => (this.asks[k].n + 2) / (this.asks[k].yes + 1);
    for (const c of t.residents) if (c.fostered && isChild(c) && !c.parents.some(i => t.people[i]!.alive && t.people[i]!.here) && !this.lately(`own/${c.id}`, YEAR * 2)) {
      const by = t.household(c).filter(q => !isChild(q) && this.there(q)).sort((a, b) => (c.ties.get(b.id) ?? 0) - (c.ties.get(a.id) ?? 0) || a.id - b.id)[0], also = by && by.partner >= 0 ? t.people[by.partner] : undefined;
      if (by) { this.asked.set(`own/${c.id}`, t.day); ask('own', also && this.there(also) && also.home === by.home ? [by, also] : [by], c.id); return; }
    }
    if (this.luck(1) < Math.min(0.6, 0.0025 * size * often('couple'))) { const pair = this.match(); if (pair) { this.asked.set(`couple/${pair[0].id}/${pair[1].id}`, t.day); ask('couple', pair); return; } }
    // The fewer people are left, the more often it comes up, so a town neither empties nor overflows.
    if (live < size * 1.4 && this.luck(2) < Math.min(0.8, 0.0022 * size * (size / live) ** 3 * often('baby'))) { const pair = this.hopeful(); if (pair) { this.asked.set(`baby/${pair.a.id}`, t.day); this.asked.set(`baby/${pair.b.id}`, t.day); ask(pair.about, [pair.a, pair.b]); } }
  }
  /** Once a year someone gets to know one more person of about their age: at school, at work or in the street. */
  private befriend(p: Resident, more = 0): void {
    const t = this.t; if (p.age < SCHOOL || p.jailed) return; const near = t.residents.filter(q => q !== p && !q.jailed && !p.ties.has(q.id) && isChild(q) === isChild(p) && (q.age < THINKS) === (p.age < THINKS) && q.age >= SCHOOL && Math.abs(q.age - p.age) <= (isChild(p) ? 4 : 9)); if (!near.length) return;
    const like = (q: Resident) => this.luck(5, p.id * 1009 + q.id + more * 1e6) + (q.job === p.job ? 0.3 : 0) + (q.people === p.people ? 0.15 : 0) + (q.faith === p.faith ? 0.15 : 0), q = near.map(q => ({ q, x: like(q) })).sort((a, b) => b.x - a.x)[0]!.q, warmth = this.luck(6, p.id) < 0.12 ? -2 : 2 + Math.floor(this.luck(7, p.id) * 4); p.ties.set(q.id, warmth); if (!q.ties.has(p.id)) q.ties.set(p.id, warmth);
  }
  /** The town can't do without some jobs. If nobody is left to do one, whoever learned most takes it on. The ruler may choose someone else. */
  private successor(): void {
    const t = this.t, count = (j: Job) => t.residents.filter(p => p.job === j).length, spare = (p: Resident) => p.job === 'none' || !TRADES[p.job].min || count(p.job) > TRADES[p.job].min;
    for (const j of Object.keys(TRADES) as Job[]) { const trade = TRADES[j]; if (!trade.pay || count(j) >= (trade.learned ? Math.min(1, trade.min) : trade.min)) continue;
      const p = t.adults.filter(p => !p.jailed && p.age < 67 && p.job !== 'student' && spare(p) && !t.levy.shop(p.id) && !t.orgs.leads(p) && !t.carer(p) && !t.barred(p, j)).map(p => ({ p, x: (trade.learned ? p.school * 3 : 0) + (p.job === 'none' ? 0.5 : 0) - (TRADES[p.job].learned ? 0.6 : 0) + this.luck(8, p.id) * 0.2 })).sort((a, b) => b.x - a.x)[0]?.p; if (!p) continue;
      p.job = j; p.lost = null; if (trade.learned) p.school = Math.max(p.school, 0.6); p.day = { morning: trade.place, afternoon: trade.place, evening: 'home' }; t.event('life', `${p.name} is the new ${trade.title}, because the town had too few`, p, { effect: 'gained' }); t.tell(p, `The town had too few people for this work, so you took it on: you ${trade.does}.`, 8, t.events.length - 1); t.memorise(p, `Became ${tradeOf(j)}`, 8); return; }
  }
  /** Two people who like each other and have nobody. */
  private match(): [Resident, Resident] | undefined {
    const t = this.t, free = t.adults.filter(p => p.partner < 0 && !p.jailed && !p.grief); let best: [Resident, Resident] | undefined, top = 0;
    for (const a of free) for (const b of free) if (a.id < b.id && a.home !== b.home && Math.min(a.age, b.age) >= Math.max(a.age, b.age) / 2 + 7 && Math.abs(a.age - b.age) < 14) {
      const warmth = Math.min(a.ties.get(b.id) ?? 0, b.ties.get(a.id) ?? 0); if (warmth < 3 || !couldLove(a, b) || !couldLove(b, a) || this.lately(`couple/${a.id}/${b.id}`, this.pause(YEAR * 2)) || related(t.people, a, b)) continue;
      const score = warmth + this.luck(3, a.id * 1009 + b.id) * 4; if (score > top) { top = score; best = [a, b]; }
    }
    return best;
  }
  /** Someone brings it up themselves, without waiting for the question to come. */
  propose(p: Resident, words: string): void {
    const t = this.t, mate = t.people[p.partner]; if (!t.config.births || !mate || this.wish) return; const pair = t.residents.length < t.config.size * 1.4 ? this.hopeful(p) : undefined;
    if (!pair) { t.tell(p, 'You thought about having a child, but it can’t happen right now.', 4); return; }
    this.asked.set(`baby/${p.id}`, t.day); this.asked.set(`baby/${mate.id}`, t.day); this.wish = { n: ++this.n, about: pair.about, who: [p.id, mate.id], said: [text(plain(words), 160)], child: -1 }; this.asks.baby.n++;
  }
  private hopeful(only?: Resident): { a: Resident; b: Resident; about: 'baby' | 'city' } | undefined {
    const t = this.t, out: { a: Resident; b: Resident; about: 'baby' | 'city'; x: number }[] = [];
    for (const a of t.adults) { const b = t.people[a.partner]; if (only && a !== only && b !== only) continue; if (!b || a.id > b.id || !this.there(a) || !this.there(b) || a.home !== b.home || a.grief || b.grief || a.expecting || b.expecting || this.lately(`baby/${a.id}`, only ? 3 : this.pause(12)) || this.lately(`baby/${b.id}`, only ? 3 : this.pause(12))) continue;
      const kids = this.kids([a, b]), woman = a.gender === 'woman' ? a : b, man = woman === a ? b : a; if (kids.length > 3 || kids.some(c => c.age < 1)) continue;
      const own = woman.gender === 'woman' && man.gender === 'man'; if (own ? woman.age <= 44 : Math.max(a.age, b.age) <= 50 && Math.min(a.age, b.age) >= 23 && !(t.order.limit && kids.length >= t.order.limit.amount)) out.push({ a, b, about: own ? 'baby' : 'city', x: this.luck(4, a.id) + kids.length * 0.4 }); }
    return out.sort((x, y) => x.x - y.x)[0];
  }

  /* ------------------------------------------------ someone new */
  private arrive(a: Resident, b: Resident, age: number): Resident {
    const t = this.t, seed = t.config.seed, id = t.people.length, like = hash(seed, id, 9110, 1) < 0.5 && b.alive ? b : a, more = this.kids([a, b]).length, g = hash(seed, id, 9110, 2), faith = hash(seed, id, 9110, 3) < 0.5 && b.alive ? b : a;
    const c = newcomer(seed, id, new Set(t.people.map(p => p.name)), { age, gender: g < 0.49 ? 'woman' : g < 0.98 ? 'man' : 'neither a woman nor a man', people: like.people, rank: a.rank, faith: faith.faith, hides: faith.hides, home: a.home, parents: [a.id, b.id], birthday: (t.day - 1) % YEAR });
    t.admit(c); const word = c.gender === 'woman' ? 'girl' : c.gender === 'man' ? 'boy' : 'child', e = t.event('life', age ? `${a.name} and ${b.name} adopted ${c.name}, a ${word} of ${age} from the city` : `${a.name} and ${b.name} had a baby ${word}, ${c.name}`, a, { to: c.id, effect: 'gained' }).id;
    this.welcome(c, age ? `Adopted ${c.name} from the city` : `${c.name} was born, my own child`); for (const p of [a, b]) if (p.alive && p.here) t.spread(p, `${a.name} and ${b.name} have a new child, ${c.name}.`, 6, e);
    const gift = t.order.gift, limit = t.order.limit, by = this.there(a) ? a : b;
    if (gift && !age) { const n = Math.min(gift.amount, Math.max(0, t.treasury)); if (n >= 1 && by.alive && by.here) { t.treasury -= n; by.money += n; t.hear(by, gift.law.id, 'notice', 'the town hall', gift.law.text); t.tell(by, `By the ruler’s rule (${gift.law.id}) the town gives you ${crowns(Math.floor(n))} for your new baby.`, 7, e); } }
    if (limit && !age && more >= limit.amount && by.alive && by.here) { const n = Math.min(TOO_MANY, Math.floor(by.money)); by.money -= n; t.treasury += n; t.hear(by, limit.law.id, 'notice', 'the town hall', limit.law.text);
      t.event('police', `${by.name} had to pay ${crowns(n)}, because the family has more children than the rule allows`, null, { to: by.id, law: limit.law.id, because: t.decreed(limit.law.id), effect: 'hurt' }); t.tell(by, `By the ruler’s rule (${limit.law.id}) you must pay ${crowns(n)}, because you have one child too many.`, 9, t.events.length - 1); t.memorise(by, `Had to pay ${crowns(n)} for having ${c.name}`, 9); }
    return c;
  }
  /** When homes stand empty, a young couple comes from outside, sometimes with a small child. They bring a little money. */
  private moveIn(): void {
    const t = this.t, seed = t.config.seed, r = (k: number) => this.luck(20 + k), home = t.newHome(), pick = (of: { name: string; share: number }[], k: number) => { let x = r(k); return (of.find(g => (x -= g.share) < 0) ?? of.at(-1)!).name; }, people = pick(PEOPLES, 1), rank = pick(RANKS, 2), faith = pick(FAITHS.filter(f => !t.order.faiths.has(f.name)), 3), age = 22 + Math.floor(r(4) * 12);
    const two = ['woman', 'man'].map((gender, i) => { const id = t.people.length, c = newcomer(seed, id, new Set(t.people.map(p => p.name)), { age: age + Math.floor(r(5 + i) * 5), gender, people, rank, faith, hides: false, home, parents: [], birthday: Math.floor(r(7 + i) * YEAR) });
      c.school = 0.3 + r(9 + i) * 0.6; c.persona = describeGrown(seed, c, i ? 'women' : 'men').replace('grew up in Bellmere', `grew up in another town and came to Bellmere on day ${t.day}`); c.readsPaper = r(11 + i) < c.school * 0.75; c.money = 30; t.leftWith -= 30; t.admit(c); return c; }) as [Resident, Resident], [a, b] = two;
    a.partner = b.id; b.partner = a.id; a.ties.set(b.id, 8); b.ties.set(a.id, 8); const e = t.event('life', `${a.name} and ${b.name} moved to Bellmere from another town`, a, { to: b.id, effect: 'gained' }).id;
    for (const p of two) { t.memorise(p, 'Moved to Bellmere, to start a new life here', 9); t.tell(p, 'You have just moved to Bellmere. You know nobody here yet.', 8, e); t.hire(p, ''); for (let i = 0; i < 3; i++) this.befriend(p, i); }
    if (r(13) < 0.5) { const id = t.people.length, c = newcomer(seed, id, new Set(t.people.map(p => p.name)), { age: 1 + Math.floor(r(14) * 4), gender: r(15) < 0.5 ? 'woman' : 'man', people, rank, faith, hides: false, home, parents: [a.id, b.id], birthday: Math.floor(r(16) * YEAR) }); t.admit(c); for (const p of two) { c.ties.set(p.id, 8); p.ties.set(c.id, 8); } }
  }
  /** Everyone in the family now knows this child, and the parents won't forget the day. */
  private welcome(c: Resident, memory: string): void {
    const t = this.t; for (const r of relatives(t.people, c)) { const q = t.people[r.id]!; if (!q.alive || !q.here) continue; const w = q.home === c.home ? 8 : 5; c.ties.set(q.id, Math.max(w, c.ties.get(q.id) ?? 0)); q.ties.set(c.id, Math.max(w, q.ties.get(c.id) ?? 0)); if (c.parents.includes(q.id)) { t.memorise(q, memory, 10); t.tell(q, `${c.name} is your child now.`, 9, t.events.length - 1); } }
  }

  /* ------------------------------------------------ someone is gone */
  /** Real life gets short after seventy: about 1 in 100 die each year at 60, 1 in 15 at 80 and 1 in 6 at 90. */
  oldAge(p: Resident): number { return p.age < 60 ? 0 : 0.01 * Math.exp((p.age - 60) * 0.095) / YEAR; }
  /** Called while they still have their partner and their money. */
  died(p: Resident): void {
    const t = this.t, near = new Map<number, number>(); for (const r of relatives(t.people, p)) near.set(r.id, r.word === 'partner' || Math.abs(r.up) === 1 && (p.parents.includes(r.id) || t.people[r.id]!.parents.includes(p.id)) ? 10 : /aunt|uncle|niece|nephew|sibling’s/.test(r.word) ? 2 : 5);
    for (const q of t.residents) if (!near.has(q.id) && (q.ties.get(p.id) ?? 0) >= 7) near.set(q.id, 3);
    const who: number[] = []; for (const [i, days] of near) { const q = t.people[i]!; if (q === p || !q.alive || !q.here) continue; who.push(i); if (!q.grief || q.grief.until < t.day + days) q.grief = { id: p.id, until: t.day + days }; if (q.age >= 6) { q.feeling = 'sad'; if (days >= 5) t.memorise(q, `${p.name} died${relatives(t.people, q).find(r => r.id === p.id) ? `, my ${relatives(t.people, q).find(r => r.id === p.id)!.word}` : ''}`, 10); } }
    for (const q of t.residents) if (q !== p && !who.includes(q.id) && (q.ties.get(p.id) ?? 0) >= 4) who.push(q.id); if (who.length) this.funerals.push({ id: p.id, day: t.day + 1, who });
    this.shop(p); this.estate(p); const mate = t.people[p.partner]; if (mate) { mate.late.push(p.id); p.late.push(mate.id); }
  }
  private estate(p: Resident): void {
    const t = this.t, had = p.money, of = (ids: number[]) => ids.map(i => t.people[i]!).filter(q => q.alive && q.here), kin = relatives(t.people, p), partner = of(p.partner >= 0 ? [p.partner] : []), children = of(kin.filter(r => t.people[r.id]!.parents.includes(p.id)).map(r => r.id)), rest = of(kin.filter(r => r.up <= 0 || p.parents.includes(r.id)).map(r => r.id));
    const rate = t.order.estate, take = rate ? had * rate.amount / 100 : 0, left = had - take, half = partner.length && children.length ? 0.5 : 1; p.money = 0; t.treasury += take; if (take >= 1 && rate) t.event('tax', `The town took ${crowns(Math.floor(take))} of what ${p.name} left behind`, null, { to: p.id, law: rate.law.id, because: t.decreed(rate.law.id) });
    const shares = [...partner.map(q => ({ q, n: left * half })), ...children.map(q => ({ q, n: left * (partner.length ? 0.5 : 1) / children.length }))], heirs = shares.length ? shares : rest.map(q => ({ q, n: left / rest.length })); if (!heirs.length) { t.treasury += left; return; }
    for (const { q, n } of heirs) { t.credit(q, n); if (n >= 1 && q.age >= 6) t.tell(q, `${p.name} has left you ${crowns(Math.floor(n))}.${take >= 1 ? ` The town took ${crowns(Math.floor(take))} of the money first.` : ''}`, 7); }
    if (left >= 1) t.event('life', `${p.name} left ${crowns(Math.floor(left))} to ${this.names(heirs.slice(0, 3).map(h => h.q))}${heirs.length > 3 ? ` and ${heirs.length - 3} more` : ''}`, p, { to: heirs[0]!.q.id });
  }
  /** A shop stays in the family, if a grown child has no work the town depends on. */
  shop(p: Resident): void {
    const t = this.t, own = t.levy.shop(p.id), what = own?.what ?? (p.job === 'tavern' ? 'pub' : p.job === 'banker' ? 'bank' : 'shop'); if (!['market', 'tavern', 'banker'].includes(p.job)) return;
    const heir = t.adults.filter(q => q.parents.includes(p.id) && !q.jailed && ['none', 'cleaner', 'works', 'farmer', 'builder', 'driver', 'artist', 'tavern', 'student'].includes(q.job) && !t.levy.shop(q.id) && !t.barred(q, p.job)).sort((a, b) => b.age - a.age || a.id - b.id)[0]; if (!heir) return;
    if (own) own.owner = heir.id; heir.job = p.job; heir.lost = null; const place = TRADES[p.job].place; heir.day = { morning: place, afternoon: place, evening: 'home' };
    t.event('life', `${heir.name} took over the ${what} from ${p.name}`, heir, { to: p.id, effect: 'gained' }); t.tell(heir, `The ${what} of ${p.name} is yours now${own?.debt ? `, and so is the debt of ${crowns(own.debt)}` : ''}.`, 9, t.events.length - 1); t.memorise(heir, `Took over the ${what} from ${p.name}`, 9);
  }
  mourns(p: Resident): boolean { return this.t.slot === 1 && this.funerals.some(f => f.day === this.t.day && f.who.includes(p.id)); }
  /** Called when the afternoon begins and everyone has come. */
  funeral(): void {
    const t = this.t; if (t.slot !== 1) return;
    for (const f of this.funerals) if (f.day === t.day) { const p = t.people[f.id]!, came = f.who.map(i => t.people[i]!).filter(q => this.there(q) && q.place !== 'home'); if (!came.length) continue;
      const e = t.event('life', `${came.length === 1 ? `${came[0]!.name} was alone at` : `${came.length} people came to`} the funeral of ${p.name}`, p); for (const q of came) if (q.age >= 6) t.tell(q, `You are at the funeral of ${p.name}. ${came.length > 1 ? `${came.length} people have come.` : 'Nobody else has come.'}`, 6, e.id); }
  }
  /** What someone's family life adds to what is on their mind. */
  describe(p: Resident): string[] {
    const t = this.t, out: string[] = []; if (p.expecting) out.push(`You are expecting a baby with ${t.people[p.expecting.with]!.name}. It will come around day ${p.expecting.due}.`); const mother = t.people[p.partner]; if (mother?.expecting?.with === p.id) out.push(`${mother.name}, your partner, is expecting your baby. It will come around day ${mother.expecting.due}.`);
    if (p.grief) { const q = t.people[p.grief.id]!, r = relatives(t.people, p).find(x => x.id === q.id); out.push(`You are grieving. ${q.name}, ${r ? `your ${r.word}` : 'who was close to you'}, has died.`); } return out;
  }
}
