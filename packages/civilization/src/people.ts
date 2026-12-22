import { hash } from '@inthistown/engine';
import type { Place, Stance } from './mind.ts';
import { FAITHS, PEOPLES, RANKS, TRADES } from './society.ts';
import type { Job, Folk } from './society.ts';

export interface Memory { day: number; text: string; weight: number }
export interface Heard { law: string; how: 'briefing' | 'paper' | 'speech' | 'notice' | 'word of mouth'; from: string; words: string; day: number; /** What they have decided to do about it, once they have thought. */ stance?: Stance }
/** `n` counts up, so what arrives while someone is thinking isn't lost. */
export interface Perception { text: string; weight: number; n: number; /** The event it came from, if there was one. */ event?: number }
/** How someone stood at the end of a day. */
export interface Mark { day: number; money: number; health: number; priv: number; pub: number }

export interface Resident {
  readonly id: number; readonly name: string; readonly age: number; readonly persona: string; readonly readsPaper: boolean;
  /** Born into, and never changing. */
  readonly gender: string; readonly people: string; readonly rank: string;
  /** Faith can change. `school` is 0 to 1: how much they have learned. `lost` is the job a rule took from them. */
  faith: string; /** Pretends not to have this faith. */ hides: boolean; school: number; lost: Job | null; /** Made to go to school by a rule. */ drafted?: boolean;
  job: Job; money: number; health: number; energy: number; hungry: number;
  place: Place; day: { morning: Exclude<Place, 'jail'>; afternoon: Exclude<Place, 'jail'>; evening: Exclude<Place, 'jail'> };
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
function couldLove(p: Resident, q: Resident): boolean { const m = /Falls in love with (\w+)/.exec(p.persona)![1]; return m === 'whoever' || (m === 'women' ? q.gender === 'woman' : q.gender === 'man'); }

const shuffled = (list: string[], seed: number, k: number) => list.map((name, i) => ({ name, x: hash(seed, i, 9010, k) })).sort((a, b) => a.x - b.x).map(n => n.name), NAMES = (seed: number) => ({ woman: shuffled(WOMEN, seed, 1), man: shuffled(MEN, seed, 2), neither: shuffled(EITHER, seed, 3) });

/** Towns that began with three invented religions. Who knows whom was worked out from these, so they are still dealt first. */
const THREE: Folk[] = [['a', 0.42], ['b', 0.24], ['c', 0.16], ['no faith', 0.18]].map(([name, share]) => ({ name: name as string, share: share as number, about: '' }));
/** `given`: everyone's religion, for a town that began before there were real ones. */
export function createPeople(seed: number, size: number, given?: string[]): Resident[] {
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
      place: 'home', day: { morning: 'home', afternoon: 'home', evening: 'home' }, partner: -1, ties: new Map(), groups: [], memories: [], heard: [], inbox: [], plan: '',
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
