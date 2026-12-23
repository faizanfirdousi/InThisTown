import { hash } from '@inthistown/engine';
import type { Place, Stance } from './mind.ts';
import type { Change, Goal } from './self.ts';
import { FAITHS, PEOPLES, RANKS, TRADES } from './society.ts';
import type { Job, Folk } from './society.ts';
import { ADULT, SCHOOL, THINKS, YEAR, dealt, families, isChild, relatives } from './families.ts';

export interface Memory { day: number; text: string; weight: number; /** What happened, if it is on record. */ event?: number }
export interface Heard { law: string; how: 'briefing' | 'paper' | 'speech' | 'notice' | 'word of mouth'; from: string; words: string; day: number; /** What they have decided to do about it, once they have thought. */ stance?: Stance }
/** `n` counts up, so what arrives while someone is thinking isn't lost. */
export interface Perception { text: string; weight: number; n: number; /** The event it came from, if there was one. */ event?: number }
/** How someone stood at the end of a day. */
export interface Mark { day: number; money: number; health: number; priv: number; pub: number }

export interface Resident {
  readonly id: number; readonly name: string; /** Only changes in a town with families. */ age: number; persona: string; readsPaper: boolean;
  /** Born into, and never changing. */
  readonly gender: string; readonly people: string; readonly rank: string;
  /** Faith can change. `school` is 0 to 1: how much they have learned. `lost` is the job a rule took from them. */
  faith: string; /** Pretends not to have this faith. */ hides: boolean; school: number; lost: Job | null; /** Made to go to school by a rule. */ drafted?: boolean;
  job: Job; money: number; health: number; energy: number; hungry: number;
  place: Place; day: { morning: Exclude<Place, 'jail'>; afternoon: Exclude<Place, 'jail'>; evening: Exclude<Place, 'jail'> };
  /** Ids of their mother and father, if they live or lived here. `home` is the household, or -1 in a town without families. */ parents: number[]; home: number; /** The baby on the way: with whom, and the day it comes. */ expecting: { with: number; due: number } | null; /** Whose death they still mourn, and until which day. */ grief: { id: number; until: number } | null; /** Partners who have died. */ late: number[]; /** What they want to reach, chosen by themselves. */ goal: Goal | null; /** Goals that are over. */ past: Goal[]; /** What they believe, once life has changed it. */ beliefs: string[] | null; /** Each time it changed. */ changes: Change[]; /** The day they last looked back at their life, and how much has weighed on them since. */ looked: number; stirred: number; /** On which day of each year their birthday is. */ birthday: number; /** Taken in by someone, because no parent could look after them. */ fostered: boolean; /** Half days a small child was left alone today. */ alone: number;
  partner: number; ties: Map<number, number>; groups: string[];
  memories: Memory[]; heard: Heard[]; inbox: Perception[]; plan: string;
  feeling: string; thought: string; words: string; rulerPrivate: number; rulerPublic: number;
  /** Tax rate they last noticed in their own pay. */
  taxSeen: number;
  /** The turn in which they last stopped to think. */
  thoughtAt: number;
  /** The last 60 evenings. */
  track: Mark[];
  jailed: number; alive: boolean; here: boolean; protesting: boolean;
}

/* Short, well-known names from many places. None is part of another or of a common word, so nobody is mistaken for someone else. */
const WOMEN = 'Anna Maria Sara Emma Lily Rosa Nina Julia Laura Lucy Linda Olivia Sofia Amina Fatima Leila Zara Maya Priya Anita Meena Kavita Lakshmi Yuki Akiko Ling Aisha Nadia Elena Irina Olga Vera Clara Alice Helen Karen Diana Monica Carmen Lucia Elisa Bianca Carla Paula Teresa Sandra Nora Molly Katie Jenny Betty Nancy Wendy Judy Tina Gina Rita Samira Yasmin Salma Zainab Abena Thandi Naomi Rachel Hannah Esther Tamara Marta Greta Ingrid Heidi Astrid'.split(' ');
const MEN = 'Adam David Peter James Kevin Brian Oscar Simon Martin Victor Daniel Robert Henry Edward George Harry Jacob Lucas Thomas Samuel Michael Marco Carlos Diego Pedro Pablo Jorge Bruno Hugo Omar Ahmed Hassan Khalid Yusuf Karim Tariq Bilal Imran Rahul Arjun Vijay Sanjay Anil Ravi Rohan Kenji Hiro Chen Kofi Kwame Jabari Sipho Ivan Boris Dmitri Andrei Stefan Lars Erik Jonas Felix Tommy Jimmy Bobby Danny Larry Walter Arthur Oliver Philip Gary'.split(' ');
const EITHER = 'Robin Alex Casey Jamie Charlie Taylor'.split(' '), FAMILY = 'Hill Wood Brown Green Stone King Baker Young'.split(' ');
const list = (s: string) => s.split('|');
const TEMPER = list('gets angry fast but forgives fast|quiet, and hard to read|warm, and wants to know everything about everyone|looks happy but worries inside|proud, and easily hurt|makes dry jokes about everything|gentle, and easy to push around|gets bored fast|very stubborn|careful, and always expects the worst|charming, but not always honest|says things too directly|a dreamer who forgets things|tidy, always on time, and annoyed by people who aren’t|jokes to hide feelings|does not trust new people');
const VALUES = list('Family comes before any law|Rules keep people safe, even bad rules|Nobody should tell an adult how to live|Everyone should have about the same|People should keep what they earn|A promise matters more than anything|We should respect old people and old ways|Most people only care about themselves|We should help the weak first|Hard work is what makes a person good|Peace and quiet matter more than being right|A strong ruler is better than endless arguing|People with power must be watched|Life is for music, beauty and good food|Help your friends and be careful with everyone else|Always tell the truth, whatever it costs');
const PAST = list('grew up poor and still hides coins at home|was once in jail for a month for something they say they didn’t do|cared for a sick parent for a long time|lost a business and blames an old friend|came to Bellmere five years ago to start again|has lived on the same street all their life|used to drink too much and stopped|won a town prize once and still talks about it|was in love with someone who left without a word|learned to read as an adult|was a soldier and doesn’t talk about it|raised younger brothers and sisters alone|was cheated by an official years ago|was helped by a stranger at the worst time of their life|has never travelled far from town|studied for years and never used it');
const WANT = list('to own a small shop one day|to be left alone|to be admired|to find someone to share life with|to pay off a debt nobody knows about|to make peace after an old fight|to have a say in how the town is run|to save enough money to stop worrying|to sing in front of people and be good at it|to get through the week|to find out who has been talking about them|to teach someone what they know|to leave Bellmere one day|to be promoted|to make the town fairer|to keep everything the same');
const FLAW = list('is jealous of people with an easy life|can’t keep a secret|avoids a fight until it is too late|spends money at once|stays angry for years|believes gossip too easily|makes stories bigger than they are|never admits a mistake|takes small things that nobody will miss|judges people by their job|says yes and then doesn’t come|is lazy when nobody is looking|always has to be right|is afraid of the police|looks down on people who can’t read well|trusts nobody in government');
const LIFE = list('has two children|has one child|has four children|has no children|has no children and wanted them|has grown children who rarely visit|has a baby at home');
const BODY = list('is blind|is deaf and reads lips|uses a wheelchair|walks with a stick|has a weak heart');
const YOUNG_TEMPER = list('funny and loud|shy with people they don’t know|always asking why|kind to small children and animals|gets angry fast and says sorry later|likes to be alone and read|brave, and does not think first|worries a lot|wants to win every game|never sits still'), YOUNG_WANT = list('to be treated like a grown-up|to have more friends|to do well at school|to earn their own money|to leave school soon|to learn a trade|to play music|to make their family proud|to see the world outside Bellmere|to help their family');
const YOUNG_FLAW = list('forgets what they promised|lies to stay out of trouble|gives up too fast|does what their friends do|is jealous of brothers, sisters or friends|argues about everything|can’t keep a secret|leaves the work to others'), VOICE = list('in very short sentences|a lot, with many small details|calmly and kindly|mostly by asking questions|politely|with a lot of complaining|quietly and to the point|loudly and with big claims');
/** Who a child is, in a few lines. The same traits follow them when they grow up. */
export function describeChild(seed: number, p: Pick<Resident, 'id' | 'name' | 'age' | 'gender' | 'people' | 'rank'>): string {
  const from = (options: string[], k: number) => options[Math.floor(hash(seed, p.id, 9001, k) * options.length)]!, what = p.gender === 'woman' ? 'a girl' : p.gender === 'man' ? 'a boy' : 'neither a girl nor a boy';
  return `YOU ARE ${p.name}, aged ${p.age}, ${what}. You are a child.\nYour people: ${p.people}.\nThe class you were born into: ${p.rank}.\nWhat you are like: ${from(YOUNG_TEMPER, 3)}.\nWhat you believe: ${from(VALUES, 4)}.\nWhat you want: ${from(YOUNG_WANT, 7)}.\nYour weakness: ${from(YOUNG_FLAW, 8)}.\nHow you speak: ${from(VOICE, 9)}, like someone of your age.`;
}
/** Who someone has become on their eighteenth birthday. */
export function describeGrown(seed: number, p: Pick<Resident, 'id' | 'name' | 'age' | 'gender' | 'people' | 'rank' | 'school'>, loves: string): string {
  const from = (options: string[], k: number) => options[Math.floor(hash(seed, p.id, 9001, k) * options.length)]!, learned = p.school > 0.75 ? 'did very well at school' : p.school > 0.45 ? 'finished school' : 'learned little at school';
  return `YOU ARE ${p.name}, aged ${p.age}, ${p.gender.startsWith('neither') ? p.gender : 'a ' + p.gender}.\nYour people: ${p.people}.\nThe class you were born into: ${p.rank}.\nYour life: ${learned}. Falls in love with ${loves}.\nWhat you are like: ${from(TEMPER, 3)}.\nWhat you believe: ${from(VALUES, 4)}. Also: ${from(VALUES, 5)}.\nYour past: grew up in Bellmere.\nWhat you want: ${from(WANT, 7)}.\nYour weakness: ${from(FLAW, 8)}.\nHow you speak: ${from(VOICE, 9)}.`;
}
const pick = (kinds: Folk[], x: number): string => { for (const k of kinds) { if (x < k.share) return k.name; x -= k.share; } return kinds.at(-1)!.name; };

/** Hand out the work. Old habits show: high birth ranks get the better jobs more often, but never always. */
function jobsFor(seed: number, size: number, ranks: string[], ages: number[]): Job[] {
  const jobs: Job[] = ages.map(a => a > 66 ? 'retired' : 'none'), free = new Set(jobs.flatMap((j, i) => j === 'retired' ? [] : [i])), order = Object.keys(TRADES).filter(j => j !== 'retired') as Job[];
  const count = new Map<Job, number>(order.map(j => [j, 0])), least = (j: Job) => size < 45 ? 1 : TRADES[j].min;
  while (free.size) { // everything a town needs first, then whatever is furthest below its share
    const j = order.find(j => count.get(j)! < least(j)) ?? order.reduce((a, b) => TRADES[b].share * size - count.get(b)! > TRADES[a].share * size - count.get(a)! ? b : a), k = count.get(j)!;
    let best = -1, top = -Infinity; for (const i of free) {
      const height = 1.5 - RANKS.findIndex(r => r.name === ranks[i]), young = j === 'student' ? -Math.abs(ages[i]! - 20) / 3 : 0, score = TRADES[j].rank * height * 0.3 + young + hash(seed, i, 9007, k * 40 + order.indexOf(j)) * 3; if (score > top) { top = score; best = i; }
    }
    jobs[best] = j; free.delete(best); count.set(j, k + 1);
  }
  return jobs;
}

/** Read from the persona, so there is one truth about a person. */
export function couldLove(p: Resident, q: Resident): boolean { const m = /Falls in love with (\w+)/.exec(p.persona)![1]; return m === 'whoever' || (m === 'women' ? q.gender === 'woman' : q.gender === 'man'); }

const shuffled = (list: string[], seed: number, k: number) => list.map((name, i) => ({ name, x: hash(seed, i, 9010, k) })).sort((a, b) => a.x - b.x).map(n => n.name), NAMES = (seed: number) => ({ woman: shuffled(WOMEN, seed, 1), man: shuffled(MEN, seed, 2), neither: shuffled(EITHER, seed, 3) });

const ALONE = { home: -1, birthday: -1, fostered: false, alone: 0, expecting: null, grief: null, late: [], goal: null, past: [], beliefs: null, changes: [], looked: 0, stirred: 0 };
/** Towns that began with three invented religions. Who knows whom was worked out from these, so they are still dealt first. */
const THREE: Folk[] = [['a', 0.42], ['b', 0.24], ['c', 0.16], ['no faith', 0.18]].map(([name, share]) => ({ name: name as string, share: share as number, about: '' }));
/** `given`: everyone's religion, for a town that began before there were real ones. */
export function createPeople(seed: number, size: number, given?: string[], kin = false): Resident[] {
  if (kin) return createFamilies(seed, size);
  const people: Resident[] = [], taken = { woman: 0, man: 0, neither: 0 }, all = Array.from({ length: size }, (_, i) => i);
  // Dealt out like cards, so even a small town has everyone in it.
  const deal = (kinds: Folk[], k: number) => { const by = [...all].sort((a, b) => hash(seed, a, 9009, k) - hash(seed, b, 9009, k)), out: string[] = []; by.forEach((id, i) => { out[id] = pick(kinds, (i + 0.5) / size); }); return out; };
  const faiths = deal(given ? THREE : FAITHS, 1), peoples = deal(PEOPLES, 2), ranks = deal(RANKS, 3), ages = all.map(id => 19 + Math.floor(hash(seed, id, 9001, 1) ** 1.25 * 58)), jobs = jobsFor(seed, size, ranks, ages);
  const clerics = all.filter(i => jobs[i] === 'cleric'); clerics.forEach((id, i) => { faiths[id] = given ? THREE[i % 3]!.name : FAITHS[(i + seed) % 6]!.name; }); // each leads another religion
  for (let id = 0; id < size; id++) {
    const r = (k: number) => hash(seed, id, 9001, k), from = (options: string[], k: number) => options[Math.floor(r(k) * options.length)]!;
    const age = ages[id]!, job = jobs[id]!, rank = ranks[id]!, folk = peoples[id]!, trade = TRADES[job], height = 3 - RANKS.findIndex(x => x.name === rank);
    const g = r(20), gender = g < 0.49 ? 'woman' : g < 0.98 ? 'man' : 'neither a woman nor a man', same = r(21) < 0.08, loves = gender === 'woman' ? (same ? 'women' : 'men') : gender === 'man' ? (same ? 'men' : 'women') : 'whoever they fall for';
    // Everyone's name is their own, because people address each other by it. A family name is only added when the list runs out.
    const kind = gender === 'woman' || gender === 'man' ? gender : 'neither', names = NAMES(seed)[kind], n = taken[kind]++, name = names[n % names.length]! + (n < names.length ? '' : ' ' + FAMILY[Math.floor(n / names.length) - 1]!);
    const school = trade.learned ? 0.75 + r(22) * 0.25 : job === 'student' ? 0.55 : Math.min(1, 0.12 + height * 0.14 + r(22) * 0.4), body = r(23) < 0.1 ? ` ${from(BODY, 24)}.` : '';
    const learned = school > 0.75 ? 'studied for years' : school > 0.45 ? 'finished school' : school > 0.25 ? 'left school early and reads slowly' : 'can hardly read';
    const persona = `YOU ARE ${name}, aged ${age}, ${gender.startsWith('neither') ? gender : 'a ' + gender}.\nYour people: ${folk}.\nThe class you were born into: ${rank}.\nYour life: ${learned}, ${from(LIFE, 25)}. Falls in love with ${loves}.${body && ` You: ${body.trim()}`}\nWhat you are like: ${from(TEMPER, 3)}.\nWhat you believe: ${from(VALUES, 4)}. Also: ${from(VALUES, 5)}.\nYour past: ${from(PAST, 6)}.\nWhat you want: ${from(WANT, 7)}.\nYour weakness: ${from(FLAW, 8)}.\nHow you speak: ${from(list('in very short sentences|a lot, with many small details|calmly and kindly|mostly by asking questions|politely|with a lot of complaining|quietly and to the point|loudly and with big claims'), 9)}.`;
    people.push({
      id, name, age, persona, readsPaper: job === 'editor' || job === 'official' || r(10) < school * 0.75, gender, people: folk, rank, faith: faiths[id]!, hides: false, school, lost: null, job, money: Math.round(14 + r(11) * 26 + height * height * 9 * r(26) + trade.pay * 14 * r(27)), health: 0.8 + r(12) * 0.2, energy: 0.9, hungry: 0,
      ...ALONE, late: [], past: [], changes: [], looked: -(id % 12), parents: [], place: 'home', day: { morning: 'home', afternoon: 'home', evening: 'home' }, partner: -1, ties: new Map(), groups: [], memories: [], heard: [], inbox: [], plan: '',
      feeling: 'calm', thought: '', words: '', rulerPrivate: 5, rulerPublic: 5, taxSeen: -1, thoughtAt: -9, track: [], jailed: 0, alive: true, here: true, protesting: false,
    });
  }
  for (const p of people) {
    const work = TRADES[p.job].place; p.day = { morning: work, afternoon: work, evening: 'home' };
    for (let k = 0; k < 4; k++) {
      const h = hash(seed, p.id, 9002, k), kin = people.filter(q => q !== p && (k < 2 ? q.people === p.people : k === 2 ? q.faith === p.faith : true)), q = kin[Math.floor(h * kin.length)] ?? p; // people mostly know their own kind, but not only
      if (q === p) continue;
      const warmth = hash(seed, p.id, 9004, k) < 0.15 ? -3 : 2 + Math.floor(hash(seed, p.id, 9005, k) * 4);
      if (!p.ties.has(q.id)) p.ties.set(q.id, warmth);
      if (!q.ties.has(p.id)) q.ties.set(p.id, warmth);
    }
    if (p.partner < 0 && hash(seed, p.id, 9006, 0) < 0.45) {
      const q = [...p.ties.keys()].map(i => people[i]!).find(q => q.partner < 0 && couldLove(p, q) && couldLove(q, p) && Math.abs(q.age - p.age) < 14 && p.ties.get(q.id)! > 0);
      if (q) { p.partner = q.id; q.partner = p.id; p.ties.set(q.id, 7); q.ties.set(p.id, 7); }
    }
  }
  if (given) for (const p of people) p.faith = given[p.id] ?? p.faith;
  return people;
}

/** A town of households. Adults are made the same way as above, except that family decides their people, class, religion and partner. */
function createFamilies(seed: number, size: number): Resident[] {
  const born = families(seed, size), adults = born.filter(p => !isChild(p)).length, taken = { woman: 0, man: 0, neither: 0 }, names = NAMES(seed);
  const faiths = dealt(seed, born, FAITHS, 1), peoples = dealt(seed, born, PEOPLES, 2), ranks = dealt(seed, born, RANKS, 3), jobs = jobsFor(seed, adults, ranks.slice(0, adults), born.slice(0, adults).map(p => p.age));
  jobs.map((j, i) => j === 'cleric' ? i : -1).filter(i => i >= 0).forEach((was, i) => { // each leads another religion, so whoever follows it does the work
    const faith = FAITHS[(i + seed) % 6]!.name, now = faiths[was] === faith ? was : jobs.findIndex((j, x) => faiths[x] === faith && j !== 'cleric' && j !== 'retired'); if (now >= 0 && now !== was) { jobs[was] = jobs[now]!; jobs[now] = 'cleric'; } });
  const people = born.map((b, id): Resident => {
    const r = (k: number) => hash(seed, id, 9001, k), from = (options: string[], k: number) => options[Math.floor(r(k) * options.length)]!, child = isChild(b), job: Job = child ? (b.age >= SCHOOL ? 'student' : 'none') : jobs[id]!, trade = TRADES[job], rank = ranks[id]!, height = 3 - RANKS.findIndex(x => x.name === rank);
    const kind = b.gender === 'woman' || b.gender === 'man' ? b.gender : 'neither', n = taken[kind]++, set = names[kind], name = set[n % set.length]! + (n < set.length ? '' : ' ' + FAMILY[Math.floor(n / set.length) - 1]!);
    const school = child ? Math.max(0.02, (b.age - 5) * 0.06) : trade.learned ? 0.75 + r(22) * 0.25 : job === 'student' ? 0.55 : Math.min(1, 0.12 + height * 0.14 + r(22) * 0.4), learned = school > 0.75 ? 'studied for years' : school > 0.45 ? 'finished school' : school > 0.25 ? 'left school early and reads slowly' : 'can hardly read', body = r(23) < 0.1 ? ` You: ${from(BODY, 24)}.` : '';
    const base = { id, name, age: b.age, gender: b.gender, people: peoples[id]!, rank }, persona = child ? describeChild(seed, base) : `YOU ARE ${name}, aged ${b.age}, ${b.gender.startsWith('neither') ? b.gender : 'a ' + b.gender}.\nYour people: ${base.people}.\nThe class you were born into: ${rank}.\nYour life: ${learned}. Falls in love with ${b.loves}.${body}\nWhat you are like: ${from(TEMPER, 3)}.\nWhat you believe: ${from(VALUES, 4)}. Also: ${from(VALUES, 5)}.\nYour past: ${from(PAST, 6)}.\nWhat you want: ${from(WANT, 7)}.\nYour weakness: ${from(FLAW, 8)}.\nHow you speak: ${from(VOICE, 9)}.`;
    const work = job === 'none' || job === 'retired' ? 'home' as const : trade.place;
    return { ...base, persona, readsPaper: !child && (job === 'editor' || job === 'official' || r(10) < school * 0.75), faith: faiths[id]!, hides: false, school, lost: null, job, money: child ? 0 : Math.round(14 + r(11) * 26 + height * height * 9 * r(26) + trade.pay * 14 * r(27)), health: 0.8 + r(12) * 0.2, energy: 0.9, hungry: 0,
      home: b.home, birthday: Math.floor(r(28) * YEAR), fostered: false, alone: 0, expecting: null, grief: null, late: [], goal: null, past: [], beliefs: null, changes: [], looked: -(id % 12), stirred: 0, parents: b.parents, place: 'home', day: { morning: work, afternoon: work, evening: 'home' }, partner: b.partner, ties: new Map(), groups: [], memories: [], heard: [], inbox: [], plan: '',
      feeling: 'calm', thought: '', words: '', rulerPrivate: 5, rulerPublic: 5, taxSeen: -1, thoughtAt: -9, track: [], jailed: 0, alive: true, here: true, protesting: false };
  });
  for (const p of people) {
    for (const k of relatives(people, p)) if (!p.ties.has(k.id)) { const q = people[k.id]!, old = p.age >= ADULT && q.age >= ADULT && k.word !== 'partner' && hash(seed, Math.min(p.id, q.id) * 1009 + Math.max(p.id, q.id), 9004, 9) < 0.12, warmth = old ? -3 : p.home === q.home ? 8 : 5; p.ties.set(q.id, warmth); q.ties.set(p.id, warmth); }
    const peers = people.filter(q => q !== p && (p.age < THINKS ? q.age < THINKS : isChild(p) ? isChild(q) && q.age >= THINKS - 2 : q.age >= ADULT));
    for (let k = 0; k < 4; k++) { // friends of about the same age, mostly of their own kind, but not only
      const near = peers.filter(q => k < 2 ? q.people === p.people : k === 2 ? q.faith === p.faith : true), q = near[Math.floor(hash(seed, p.id, 9002, k) * near.length)]; if (!q || p.ties.has(q.id)) continue;
      const warmth = hash(seed, p.id, 9004, k) < 0.15 ? -3 : 2 + Math.floor(hash(seed, p.id, 9005, k) * 4); p.ties.set(q.id, warmth); if (!q.ties.has(p.id)) q.ties.set(p.id, warmth);
    }
  }
  return people;
}

/** A child who is new in town: just born, or adopted from the city. Everyone's name is their own, also the names of the dead. */
export function newcomer(seed: number, id: number, taken: Set<string>, o: Pick<Resident, 'age' | 'gender' | 'people' | 'rank' | 'faith' | 'hides' | 'home' | 'parents' | 'birthday'>): Resident {
  const names = NAMES(seed)[o.gender === 'woman' || o.gender === 'man' ? o.gender : 'neither'], from = Math.floor(hash(seed, id, 9111, 1) * names.length), row = names.map((_, i) => names[(from + i) % names.length]!);
  let name = row.find(n => !taken.has(n)); for (const f of FAMILY) name ??= row.map(n => `${n} ${f}`).find(n => !taken.has(n)); name ??= `${row[0]} ${id}`;
  return { ...ALONE, late: [], past: [], changes: [], ...o, id, name, persona: describeChild(seed, { id, name, age: o.age, gender: o.gender, people: o.people, rank: o.rank }), readsPaper: false, school: 0.02, lost: null, job: 'none', money: 0, health: 0.9, energy: 0.9, hungry: 0, place: 'home', day: { morning: 'home', afternoon: 'home', evening: 'home' },
    partner: -1, ties: new Map(), groups: [], memories: [], heard: [], inbox: [], plan: '', feeling: 'calm', thought: '', words: '', rulerPrivate: 5, rulerPublic: 5, taxSeen: -1, thoughtAt: -9, track: [], jailed: 0, alive: true, here: true, protesting: false };
}
