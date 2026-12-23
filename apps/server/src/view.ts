import { caseView, developments, formWords, inWords, known, lifeOf, mistaken, stories, trace, watch } from '@inthistown/civilization';
import { condition, tradeOf } from './words.ts';
import { ORGS, SCHOOL, THINKS, avg, relatives, rootOf, titleOf } from '@inthistown/civilization';
import type { Civilization, Figures, Group, Heard, Resident, Stance } from '@inthistown/civilization';
import type { Keeper } from './keeper.ts';

export interface PersonView { id: number; name: string; job: Resident['job']; trade: string; faith: string; hides: boolean; people: string; rank: string; /** Their household, or -1 in a town without families. */ home: number; /** Whom they take after. */ root: number; where: Resident['place']; feeling: string; words: string; jailed: boolean; protesting: boolean; age: number; gender: string; alive: boolean; here: boolean; /** What they really think, or null if the ruler can't know. */ priv: number | null; pub: number; knows: string[]; /** What they mean to do about the newest decree they know. */ stance: Stance | '' }
/** Said to everyone around, so it could be overheard. */
const ALOUD = /^(everyone|all|everybody)$/i;
const heardBy = (t: Civilization, law: string) => t.residents.flatMap(p => p.heard.filter(h => h.law === law).map(h => ({ p, h })));

export function townView(k: Keeper, extra: { ai: string; budget: { used: number; limit: number } | null }, all = true) {
  const hide = (f: Figures): Known => all ? f : { ...f, priv: null }, t = k.town, live = t.residents;
  const aloud = new Map(all ? [] : t.voices.filter(v => ALOUD.test(v.to)).map(v => [v.id, v.words]));
  return {
    all, developments: developments(t, all), cases: t.levy.cases.slice(-40).map(c => caseView(t, c, all)), shops: t.levy.shops.map(s => ({ owner: s.owner, what: s.what })),
    version: k.version, status: k.status, message: k.message, running: k.running, fast: k.fastTo, thinking: [...t.thinking], thoughts: t.thoughts, focus: t.focus, ...extra,
    day: t.day, slot: t.slot, settings: t.settings, size: t.config.size,
    stats: { people: live.length, born: t.config.births ? { babies: t.events.filter(e => e.kind === 'life' && / had a baby /.test(e.text)).length, died: t.people.filter(p => !p.alive).length } : null, children: live.filter(p => p.age < 18).length, families: !!t.config.families, priv: all ? t.figures().priv : null, pub: t.figures().pub, hungry: live.filter(p => p.hungry > 0).length, jailed: live.filter(p => p.jailed).length, protesting: live.filter(p => p.protesting).length, treasury: t.treasury },
    people: t.people.map((p): PersonView => ({ id: p.id, name: p.name, job: p.job, trade: titleOf(p), home: p.home, root: rootOf(t.people, p), age: p.age, gender: p.gender, faith: p.hides && !all ? 'no known faith' : p.faith, hides: all && p.hides, people: p.people, rank: p.rank, where: p.place, feeling: all ? p.feeling : '', words: all ? p.words : aloud.get(p.id) ?? '', jailed: p.jailed > 0, protesting: p.protesting, alive: p.alive, here: p.here, priv: all ? p.rulerPrivate : null, pub: p.rulerPublic, knows: p.heard.map(h => h.law), stance: all ? p.heard.at(-1)?.stance ?? '' : '' })),
    made: t.free.made.slice(-20).reverse(), towns: k.store.towns, open_town: k.store.active.id,
    government: { form: t.form, seats: t.seats, next: t.form.rule === 'elected' ? t.nextElection : null, election: t.election && { candidates: t.election.candidates, voted: t.election.votes.size }, kettle: t.form.press === 'free' ? t.kettle : -1, jailed: live.filter(p => p.jailed).map(p => ({ id: p.id, days: p.jailed })) },
    laws: t.laws.map(l => {
      const heard = heardBy(t, l.id), by: Partial<Record<Heard['how'], number>> = {}; for (const { h } of heard) by[h.how] = (by[h.how] ?? 0) + 1;
      const seen = new Set<string>(), versions = heard.filter(({ h }) => h.how === 'word of mouth' && !seen.has(h.words) && seen.add(h.words)).slice(-12).map(({ p, h }) => ({ id: p.id, to: p.name, from: h.from, day: h.day, words: h.words }));
      const stances: Partial<Record<Stance, number>> = {}; for (const { h } of heard) if (h.stance) stances[h.stance] = (stances[h.stance] ?? 0) + 1;
      return { ...l, stances: all ? stances : {}, does: Object.keys(l.form).length ? formWords(l.form) : l.measures?.map(m => inWords(m)!) ?? null, by, knows: heard.length, unaware: live.filter(p => p.age >= SCHOOL).length - heard.length, versions };
    }),
    now: hide(t.figures(t.day - 1)), history: t.history.map(hide), society: t.society().map(s => ({ ...s, groups: s.groups.map(g => all ? g : { ...g, hidden: 0, priv: null }) })),
    stories: all ? stories(t) : [], watch: watch(t, 5, all),
    voices: t.voices.slice(-(all ? 50 : 120)).reverse().flatMap(v => all ? [v] : ALOUD.test(v.to) ? [{ ...v, thought: '', feeling: '', stance: 'none' as const, does: [], ids: [], why: '' }] : []).slice(0, 50), events: t.events.filter(e => (all ? !e.voiced : known(e)) && !['say', 'stance', 'tie'].includes(e.kind)).slice(-40).reverse(), papers: t.papers.slice(-14).reverse(), groups: t.groups.filter(g => all || heardOf(t, g.name)).map(g => groupView(t, g, all)).filter(g => g.members || g.ended !== null).slice(-60),
    petitions: t.orgs.petitions.slice(-12).reverse(), freedom: t.agency.report(), aware: t.orgs.awake,
  };
}
/** A business stands on the street. Any other group is known once word of it has got around. */
const heardOf = (t: Civilization, name: string): boolean => t.events.some(e => known(e) && e.text.includes(name));
/** One group. Its money and what its members owe are its own business, unless the ruler sees everything. */
function groupView(t: Civilization, g: Group, all: boolean) {
  const f = g.firm, s = g.strike;
  return { name: g.name, aim: g.aim, kind: g.kind, title: ORGS[g.kind], founder: g.founder, leader: g.leader, day: g.day, ended: g.ended, why: g.why, trust: Math.round(g.trust), members: t.orgs.members(g).length, till: all ? Math.floor(g.till) : null, dues: all ? g.dues : null,
    strike: s && { since: s.since, out: s.out.length, jobs: s.jobs.map(j => tradeOf(j) + 's'), boss: s.boss }, firm: f && { sells: f.sells, price: f.price, staff: f.staff, wage: f.wage, sales: Math.round(avg(f.sales)), profit: all ? Math.round(avg(f.profit) * 10) / 10 : null, loan: all ? Math.ceil(f.loan) : null, short: f.short } };
}
export type GroupView = ReturnType<typeof groupView>;
type Known = Omit<Figures, 'priv'> & { priv: number | null };
export type TownView = ReturnType<typeof townView>;

export function personView(t: Civilization, id: number, all = true): PersonFull | null { const v = personAll(t, id); return !v || all ? v : discreet(t, v); }
/** What the ruler could know: what is public, what officials passed on, and what people say. */
function discreet(t: Civilization, v: PersonFull): PersonFull {
  const life = v.inner['Your life']?.replace(/ ?Falls in love with [^.]*\.?/, ''); // nobody has told the ruler that
  return { ...v, all: false, faith: v.hides ? 'no known faith' : v.faith, hides: false, inner: life ? { 'Your life': life } : {}, track: [], mistaken: [], goal: null, past: [], changes: [], deals: [], broken: 0, nature: '', restless: false, feeling: '', thought: '', plan: '', words: t.voices.findLast(x => x.id === v.id && ALOUD.test(x.to))?.words ?? '', priv: null, memories: [], life: lifeOf(t, v.id, 200).filter(known),
    groups: v.groups.filter(g => heardOf(t, g)), heard: v.heard.map(({ stance: _, ...h }) => h), ties: v.ties.filter(x => x.warmth >= 4) };
}
type PersonFull = Omit<NonNullable<ReturnType<typeof personAll>>, 'priv'> & { priv: number | null };
function personAll(t: Civilization, id: number) {
  const p = t.people[id]; if (!p) return null;
  return {
    all: true, job: p.job, shop: t.levy.shop(id)?.what ?? '', cases: t.levy.cases.filter(c => c.stage === 'done' && (c.owner === id || c.by === id)).slice(-6).reverse().map(c => c.id),
    id, name: p.name, age: p.age, trade: titleOf(p), root: rootOf(t.people, p), gender: p.gender, thinks: p.age >= THINKS, talks: p.age >= SCHOOL, goal: t.self.view(p), past: p.past.slice(-6).reverse().map(g => ({ text: g.text, day: g.day, end: g.end ?? g.day, reached: g.over === 'reached' })), changes: [...p.changes].reverse(), broken: t.deals.broken(p), deals: t.deals.open(p).slice(-6).map(d => { const mine = d.a === p.id, q = t.people[mine ? d.b : d.a]!; return { id: q.id, name: q.name, kind: d.kind, gives: mine, amount: d.amount, owed: d.owed, text: d.text, due: d.due }; }), nature: t.free.nature(p), fostered: p.fostered, expecting: p.expecting && { name: t.people[p.expecting.with]!.name, due: p.expecting.due }, grief: p.grief && p.alive && p.here ? { id: p.grief.id, name: t.people[p.grief.id]!.name } : null,
    family: p.home < 0 ? null : relatives(t.people, p).map(r => { const q = t.people[r.id]!; return { id: q.id, name: q.name, age: q.age, gender: q.gender, root: rootOf(t.people, q), word: r.word, up: r.up, there: q.alive && q.here && q.home === p.home, state: !q.alive ? 'has died' : !q.here ? 'has left town' : q.jailed ? 'in jail' : '' }; }),
    others: t.household(p).filter(q => !relatives(t.people, p).some(r => r.id === q.id)).map(q => ({ id: q.id, name: q.name })), faith: p.faith, hides: p.hides, people: p.people, rank: p.rank, lost: p.lost && tradeOf(p.lost), school: Math.round(p.school * 100), inner: Object.fromEntries(p.persona.split('\n').flatMap(l => { const m = /^(Your life|What you are like|What you believe|Your past|What you want|Your weakness|How you speak): (.+?)\.?$/.exec(l); return m ? [[m[1]!, m[2]!]] : []; })) as Record<string, string>,
    day: p.day, where: p.place, track: p.track, life: lifeOf(t, id), mistaken: mistaken(t, p), restless: t.restless(p), alive: p.alive, here: p.here, money: Math.floor(p.money), body: condition(p),
    feeling: p.feeling, thought: p.thought, words: p.words, plan: p.plan, priv: p.rulerPrivate, pub: p.rulerPublic, jailed: p.jailed, readsPaper: p.readsPaper,
    partner: p.partner >= 0 ? { id: p.partner, name: t.people[p.partner]!.name } : null, groups: p.groups, heard: [...p.heard].reverse().map(h => ({ ...h, over: t.laws.find(l => l.id === h.law)!.ended !== null })),
    memories: p.memories.slice(-25).reverse(), ties: [...p.ties].filter(([i]) => t.people[i]!.alive && t.people[i]!.here).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 12).map(([i, w]) => ({ id: i, name: t.people[i]!.name, warmth: w })),
  };
}
export type PersonDetail = NonNullable<ReturnType<typeof personView>>;

/** One event, and for whoever sees everything, why it went the way it did. */
export function eventView(t: Civilization, id: number, all = true) {
  const x = trace(t, id, all); if (!x) return null; const o = all ? t.deeds.outcomes.find(o => o.event === id) : undefined, c = all && x.event.kind === 'belief' ? t.people[x.event.who]?.changes.find(c => c.event === id) : undefined;
  return { ...x, how: o ? { chance: Math.round(o.chance * 100), result: o.result, factors: [...o.factors].sort((a, b) => Math.abs(b.by) - Math.abs(a.by)).map(f => ({ what: f.what, helped: f.by > 0 })), effects: [...new Set(o.effects)] } : null, belief: c ?? null, petition: t.orgs.petitions.find(p => p.event === id) ?? null };
}
export type Compared = NonNullable<ReturnType<Keeper['compare']>>;
export type EventDetail = NonNullable<ReturnType<typeof eventView>>;
