/* Towns that began before 23 December 2026 used harder names and words. This rewrites such a town's journal, so the
   same people go on living, with the same past, under simple names. */
import { hash } from '@inthistown/engine';
import { createPeople } from './people.ts';
import type { Entry } from './world.ts';

const FIRST = 'Asha Bram Cleo Dov Esme Farid Greta Hugo Ines Jonas Kaya Lior Mira Nils Oona Pavel Quinn Rosa Silas Tara Umar Vera Wren Yusuf Zola Anya Bruno Dalia Emil Freya Goran Hana Ivo Juno Kiran Lena Marek Nadia Otis Priya Remy Sana Theo Uma Viktor Willa Yara Zane'.split(' ');
const LAST = 'Alder Birch Calder Dunmore Eastley Fenn Garrow Holt Ives Kestrel Lark Marsh Norcott Oakes Penhale Quill Rook Sedge Thorne Upwell Vale Wick Yarrow'.split(' ');
function oldNames(seed: number, size: number): string[] {
  const used = new Set<string>(); return Array.from({ length: size }, (_, id) => { const from = (o: string[], k: number) => o[Math.floor(hash(seed, id, 9001, k) * o.length)]!; let name = ''; for (let k = 0; !name || used.has(name); k++) name = from(FIRST, 100 + k * 2) + ' ' + from(LAST, 101 + k * 2); used.add(name); return name; });
}
const WORDS: [string, string][] = [['Haldren people', 'Valley people'], ['Ousemi people', 'Hill people'], ['Tavari people', 'Coast people'], ['Kell people', 'First people'], ['Haldren', 'Valley people'], ['Ousemi', 'Hill people'], ['Tavari', 'Coast people'], ['Kell', 'First people'], ['High House', 'Upper class'], ['Guildborn', 'Middle class'], ['Fieldborn', 'Working class'], ['Ashborn', 'Lowest class'],
  ['Lantern', 'Faith of Light'], ['River Way', 'Faith of the River'], ['Old Names', 'Faith of the Ancestors'], ['The Kettle', 'The Free Voice'], ['the Kettle', 'the Free Voice'], ['Kettle', 'Free Voice'], ['Bellmere Post', 'Town News'], ['the Works', 'the factory'], ['The Works', 'The factory'], ['crowns', 'coins'], ['Crowns', 'Coins'], ['crown', 'coin']];
/** The world only ever recognised whole names here. A first name alone stays unrecognised, or the past would change. */
const EXACT = new Set(['target', 'to', 'name']);

export const simplify = (entries: Entry[]): Entry[] => religions(names(entries));

function names(entries: Entry[]): Entry[] {
  const first = entries[0]; if (first?.type !== 'town' || first.config.plain) return entries;
  const { seed, size } = first.config, old = oldNames(seed, size), now = createPeople(seed, size, []).map(p => p.name), full = new Map(old.map((n, i) => [n.toLowerCase(), i])), words = new Map(WORDS), last = new Map<string, number>(); // whom a first or family name last meant
  old.forEach((n, i) => { for (const part of n.split(' ')) if (!last.has(part)) last.set(part, i); });
  const all = new RegExp(`\\b(?:${[...old, ...WORDS.map(w => w[0]), ...last.keys()].join('|')})\\b`, 'g');
  const prose = (s: string) => s.replace(all, m => { const i = full.get(m.toLowerCase()); if (i !== undefined) { for (const part of m.split(' ')) last.set(part, i); return now[i]!; } return words.get(m) ?? now[last.get(m)!]!; });
  const walk = (v: unknown, key = ''): unknown => typeof v === 'string' ? (EXACT.has(key) ? now[full.get(v.trim().toLowerCase()) ?? -1] ?? words.get(v.trim()) ?? v : prose(v)) : Array.isArray(v) ? v.map(x => walk(x, key)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v;
  return [{ ...first, config: { ...first.config, plain: true } }, ...entries.slice(1).map(e => walk(e) as Entry)];
}

/** The three invented religions become six real ones. The largest stays whole. Followers of the other two are shared out,
    so that whoever talked least about rivers and ancestors gets the religion in which these matter least. */
const REAL: Record<string, string[]> = { a: ['Christianity'], b: ['Hinduism', 'Islam'], c: ['Buddhism', 'Judaism', 'Sikhism'] }, KEY: Record<string, string> = { 'Faith of Light': 'a', 'Faith of the River': 'b', 'Faith of the Ancestors': 'c' };
function religions(entries: Entry[]): Entry[] {
  const first = entries[0]; if (first?.type !== 'town' || first.config.real) return entries;
  const { seed, size } = first.config, people = createPeople(seed, size, []), said = new Map<number, number>(), given = people.map(p => p.faith);
  for (const e of entries) if (e.type === 'mind') said.set(e.id, (said.get(e.id) ?? 0) + (JSON.stringify(e.decision).match(/river|spirit|ancestor|lamp/gi)?.length ?? 0));
  for (const [k, to] of Object.entries(REAL)) { const them = people.filter(p => p.faith === k).sort((a, b) => (said.get(b.id) ?? 0) - (said.get(a.id) ?? 0) || a.id - b.id); them.forEach((p, i) => { given[p.id] = to[Math.floor(i * to.length / them.length)]!; }); }
  const find = /\b(?:[Tt]he )?(Faith of Light|Faith of the River|Faith of the Ancestors)(?: faith)?\b/g;
  // Someone who names their own old religion means the one they have now.
  const walk = (v: unknown, who: number): unknown => typeof v === 'string' ? v.replace(find, (_, f: string) => { const to = REAL[KEY[f]!]!; return who >= 0 && to.includes(given[who]!) ? given[who]! : to[0]!; }) : Array.isArray(v) ? v.map(x => walk(x, who)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, who)])) : v;
  return [{ ...first, config: { ...first.config, real: true, faiths: given } }, ...entries.slice(1).map(e => walk(e, e.type === 'mind' || e.type === 'ballot' ? e.id : -1) as Entry)];
}
