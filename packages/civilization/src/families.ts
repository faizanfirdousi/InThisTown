/* Who belongs to whom. A town with families is built household by household, so parents, grandparents, brothers, sisters
   and children are real people. Everything about being a child is decided here too. */
import { hash } from '@inthistown/engine';
import type { Resident } from './people.ts';

/** Days in the town that make one year of someone's life. */
export const YEAR = 10;
/** From here on someone is an adult: they may live alone, love, vote, hold an office and go to jail. */
export const ADULT = 18;
/** Younger children follow fixed habits. From this age on people think for themselves. */
export const THINKS = 13;
export const SCHOOL = 6;
/** The youngest age for paid work, unless a rule says otherwise. */
export const WORK_AGE = 14;
export const isChild = (p: { age: number }): boolean => p.age < ADULT;

/** One person before they have a character: only who they are to others. Adults come first in the list. */
export interface Born { age: number; gender: string; loves: string; parents: number[]; partner: number; home: number; /** The family they were born into. Its members share a people, a class and mostly a religion. */ line: number }

/** About a quarter are children, and every child lives with at least one parent. */
export function families(seed: number, size: number): Born[] {
  let n = 0, lines = 0, homes = 0; const r = () => hash(seed, n++, 9020, 1), int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), clip = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
  const out: Born[] = [], wanted = Math.round(size * 0.25), grown = size - wanted; let adults = 0, kids = 0;
  const gender = () => { const g = r(); return g < 0.49 ? 'woman' : g < 0.98 ? 'man' : 'neither a woman nor a man'; }, plural = (g: string) => g === 'woman' ? 'women' : g === 'man' ? 'men' : 'whoever they fall for';
  const add = (age: number, o: Partial<Born> = {}): number => {
    const g = o.gender ?? gender(), same = r() < 0.08, loves = g === 'woman' ? (same ? 'women' : 'men') : g === 'man' ? (same ? 'men' : 'women') : 'whoever they fall for';
    out.push({ age, gender: g, loves, parents: [], partner: -1, home: -1, line: -1, ...o }); if (age >= ADULT) adults++; else kids++; return out.length - 1;
  };
  /** Someone to share life with, of a gender they love and who loves theirs. */
  const wed = (i: number, home: number): number => {
    const p = out[i]!, g = p.loves === 'women' ? 'woman' : p.loves === 'men' ? 'man' : r() < 0.5 ? 'woman' : 'man', j = add(clip(p.age + int(-5, 5), 20, 80), { gender: g, loves: p.gender.startsWith('neither') ? 'whoever they fall for' : plural(p.gender), home, line: lines++ });
    p.partner = j; out[j]!.partner = i; return j;
  };
  while (kids < wanted && adults < grown) {
    const line = lines++, home = homes++, a = add(int(26, 50), { line, home }), b = adults < grown && r() < 0.8 ? wed(a, home) : -1, parents = b < 0 ? [a] : [a, b];
    const oldest = Math.min(ADULT - 1, Math.min(...parents.map(i => out[i]!.age)) - 20), ages = new Set<number>(), many = Math.min(int(1, 3), wanted - kids, oldest + 1); while (ages.size < Math.max(1, many)) ages.add(int(0, Math.max(0, oldest)));
    for (const age of [...ages].sort((x, y) => y - x)) add(age, { parents, home, line });
    if (adults < grown && r() < 0.6) { // a grandparent, who may live with them, and perhaps a brother or sister of the parent
      const old = add(clip(out[a]!.age + int(21, 28), 47, 80), { line, home: r() < 0.4 ? home : homes++ }), up = [old]; if (adults < grown && r() < 0.4) up.push(wed(old, out[old]!.home)); out[a]!.parents = up;
      if (adults < grown && r() < 0.5) add(clip(out[a]!.age + (r() < 0.5 ? -1 : 1) * int(2, 7), 19, Math.max(19, Math.min(...up.map(i => out[i]!.age)) - 18)), { line, home: homes++, parents: up });
    }
  }
  while (adults < grown) {
    const home = homes++, x = r();
    if (x < 0.4 && grown - adults >= 3) { const a = add(int(46, 72), { line: lines++, home }), b = wed(a, home), age = Math.min(out[a]!.age, out[b]!.age) - int(21, 26); add(Math.max(19, age), { line: out[a]!.line, home: r() < 0.5 ? home : homes++, parents: [a, b] }); } // their child has grown up
    else { const a = add(int(19, 74), { line: lines++, home }); if (x < 0.7 && adults < grown) wed(a, home); }
  }
  while (out.length < size) { const like = out.findLast(p => p.age < ADULT)!; add(int(0, 12), { parents: like.parents, home: like.home, line: like.line }); }
  const order = [...out.keys()].sort((a, b) => Number(isChild(out[a]!)) - Number(isChild(out[b]!)) || a - b), at = new Map(order.map((old, i) => [old, i]));
  return order.map(i => { const p = out[i]!; return { ...p, parents: p.parents.map(x => at.get(x)!), partner: p.partner < 0 ? -1 : at.get(p.partner)! }; });
}

/** Deal a group to whole families, so that every group is there and most couples share one. */
export function dealt(seed: number, born: Born[], kinds: { name: string; share: number }[], k: number): string[] {
  const size = new Map<number, number>(); for (const p of born) size.set(p.line, (size.get(p.line) ?? 0) + 1);
  const lines = [...size.keys()].sort((a, b) => hash(seed, a, 9021, k) - hash(seed, b, 9021, k)), of = new Map<number, string>(); let sum = 0;
  for (const l of lines) { let x = (sum + size.get(l)! / 2) / born.length; sum += size.get(l)!; of.set(l, (kinds.find(g => { if (x < g.share) return true; x -= g.share; return false; }) ?? kinds.at(-1)!).name); }
  for (const p of born) if (p.partner >= 0 && size.get(p.line) === 1 && hash(seed, p.line, 9022, k) < 0.75) of.set(p.line, of.get(born[p.partner]!.line)!);
  const count = (name: string) => born.reduce((a, p) => a + Number(of.get(p.line) === name), 0);
  for (const g of kinds) if (!count(g.name)) { // nobody left out: the smallest family of the largest group changes
    const most = [...kinds].sort((a, b) => count(b.name) - count(a.name))[0]!, l = lines.filter(l => of.get(l) === most.name).sort((a, b) => size.get(a)! - size.get(b)! || a - b)[0]; if (l !== undefined) of.set(l, g.name);
  }
  return born.map(p => of.get(p.line)!);
}

export interface Relative { id: number; word: string; /** 2 is grandparents, 0 people of the same generation, -2 grandchildren. */ up: number }
const say = (p: Resident, w: string, m: string, n: string) => p.gender === 'woman' ? w : p.gender === 'man' ? m : n;
/** Everyone related to this person, nearest first, whether or not they are still alive. */
export function relatives(people: readonly Resident[], p: Resident): Relative[] {
  const out: Relative[] = [], seen = new Set([p.id]), add = (id: number, up: number, w: string, m: string, n: string) => { if (id >= 0 && !seen.has(id)) { seen.add(id); out.push({ id, up, word: say(people[id]!, w, m, n) }); } };
  const children = (of: number) => people.filter(q => q.parents.includes(of)), up = p.parents, siblings = up.flatMap(children).filter(q => q !== p), kids = children(p.id), old = up.flatMap(i => people[i]!.parents);
  if (p.partner >= 0) add(p.partner, 0, 'partner', 'partner', 'partner'); for (const i of p.late) add(i, 0, 'partner', 'partner', 'partner');
  for (const i of up) add(i, 1, 'mother', 'father', 'parent'); for (const q of kids) add(q.id, -1, 'daughter', 'son', 'child');
  for (const q of siblings) add(q.id, 0, 'sister', 'brother', 'sibling'); for (const i of old) add(i, 2, 'grandmother', 'grandfather', 'grandparent');
  for (const k of kids) for (const q of children(k.id)) add(q.id, -2, 'granddaughter', 'grandson', 'grandchild');
  for (const i of old) for (const q of children(i)) add(q.id, 1, 'aunt', 'uncle', 'parent’s sibling');
  for (const s of siblings) for (const q of children(s.id)) add(q.id, -1, 'niece', 'nephew', 'sibling’s child');
  return out;
}
/** The oldest known ancestor on one side. People with the same one look alike. */
export function rootOf(people: readonly Resident[], p: Resident): number { let q = p; while (q.parents.length) q = people[q.parents[0]!]!; return q.id; }
export const related = (people: readonly Resident[], p: Resident, q: Resident): boolean => relatives(people, p).some(r => r.id === q.id && r.word !== 'partner');
