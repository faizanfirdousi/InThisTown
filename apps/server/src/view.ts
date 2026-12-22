import { inWords } from '@inthistown/civilization';
import { condition, tradeOf } from './words.ts';
import type { Civilization, Heard, Resident, Stance } from '@inthistown/civilization';
import type { Keeper } from './keeper.ts';

export interface PersonView { id: number; name: string; job: Resident['job']; trade: string; faith: string; hides: boolean; people: string; rank: string; where: Resident['place']; feeling: string; words: string; jailed: boolean; protesting: boolean; alive: boolean; here: boolean; priv: number; pub: number; knows: string[]; /** What they mean to do about the newest decree they know. */ stance: Stance | '' }
const heardBy = (t: Civilization, law: string) => t.residents.flatMap(p => p.heard.filter(h => h.law === law).map(h => ({ p, h })));

export function townView(k: Keeper, extra: { ai: string; budget: { used: number; limit: number } | null }) {
  const t = k.town, live = t.residents, mean = (f: (p: Resident) => number) => live.length ? live.reduce((a, p) => a + f(p), 0) / live.length : 0;
  return {
    version: k.version, status: k.status, message: k.message, running: k.running, thinking: [...t.thinking], thoughts: t.thoughts, focus: t.focus, ...extra,
    day: t.day, slot: t.slot, settings: t.settings, size: t.config.size,
    stats: { people: live.length, priv: mean(p => p.rulerPrivate), pub: mean(p => p.rulerPublic), hungry: live.filter(p => p.hungry > 0).length, jailed: live.filter(p => p.jailed).length, protesting: live.filter(p => p.protesting).length, treasury: t.treasury },
    people: t.people.map((p): PersonView => ({ id: p.id, name: p.name, job: p.job, trade: tradeOf(p.job), faith: p.faith, hides: p.hides, people: p.people, rank: p.rank, where: p.place, feeling: p.feeling, words: p.words, jailed: p.jailed > 0, protesting: p.protesting, alive: p.alive, here: p.here, priv: p.rulerPrivate, pub: p.rulerPublic, knows: p.heard.map(h => h.law), stance: p.heard.at(-1)?.stance ?? '' })),
    laws: t.laws.map(l => {
      const all = heardBy(t, l.id), by: Partial<Record<Heard['how'], number>> = {}; for (const { h } of all) by[h.how] = (by[h.how] ?? 0) + 1;
      const seen = new Set<string>(), versions = all.filter(({ h }) => h.how === 'word of mouth' && !seen.has(h.words) && seen.add(h.words)).slice(-12).map(({ p, h }) => ({ id: p.id, to: p.name, from: h.from, day: h.day, words: h.words }));
      const stances: Partial<Record<Stance, number>> = {}; for (const { h } of all) if (h.stance) stances[h.stance] = (stances[h.stance] ?? 0) + 1;
      return { ...l, does: l.measures?.map(m => inWords(m)!) ?? null, by, stances, knows: all.length, unaware: live.length - all.length, versions };
    }),
    now: t.figures(t.day - 1), history: t.history, society: t.society(),
    voices: t.voices.slice(-50).reverse(), events: t.events.filter(e => !e.voiced && e.kind !== 'say').slice(-40).reverse(), papers: t.papers.slice(-14).reverse(), groups: t.groups.map(g => ({ ...g, members: live.filter(p => p.groups.includes(g.name)).length })).filter(g => g.members),
  };
}
export type TownView = ReturnType<typeof townView>;

export function personView(t: Civilization, id: number) {
  const p = t.people[id]; if (!p) return null;
  return {
    id, name: p.name, age: p.age, trade: tradeOf(p.job), gender: p.gender, faith: p.faith, hides: p.hides, people: p.people, rank: p.rank, lost: p.lost && tradeOf(p.lost), school: Math.round(p.school * 100), character: p.persona.split('\n').slice(1), alive: p.alive, here: p.here, money: Math.floor(p.money), body: condition(p),
    feeling: p.feeling, thought: p.thought, words: p.words, plan: p.plan, priv: p.rulerPrivate, pub: p.rulerPublic, jailed: p.jailed, readsPaper: p.readsPaper,
    partner: p.partner >= 0 ? { id: p.partner, name: t.people[p.partner]!.name } : null, groups: p.groups, heard: [...p.heard].reverse().map(h => ({ ...h, over: t.laws.find(l => l.id === h.law)!.ended !== null })),
    memories: p.memories.slice(-25).reverse(), ties: [...p.ties].filter(([i]) => t.people[i]!.alive && t.people[i]!.here).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12).map(([i, w]) => ({ id: i, name: t.people[i]!.name, warmth: w })),
    events: t.events.filter(e => e.who === id).slice(-20).reverse(),
  };
}
export type PersonDetail = NonNullable<ReturnType<typeof personView>>;
