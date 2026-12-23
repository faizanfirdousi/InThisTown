/* Turns the town's record into something to follow. Everything here is read from links written down when things
   happened. Nothing is guessed, and no AI is asked. */
import { formWords } from './government.ts';
import { inWords } from './laws.ts';
import type { Stance } from './mind.ts';
import type { Resident } from './people.ts';
import { tradeOf } from './society.ts';
import { known } from './known.ts';
import { inForce } from './world.ts';
import type { Civilization, Kind, TownEvent, Voice } from './world.ts';

export interface Moment { n: number; day: number; slot: number; who: number; words: string; to: string; thought: string; feeling: string; stance: Stance | ''; does: { id: number; text: string }[] }
export interface Story { id: number; title: string; /** The event to open when someone asks why. */ event: number; law: string; people: number[]; moments: Moment[]; earlier: number }

const DRAMA: Partial<Record<Kind, number>> = { crime: 10, police: 10, life: 9, protest: 8, faith: 8, group: 6, stance: 4, tie: 5, vote: 7, tax: 8, report: 6, deed: 2, say: 1, scene: 8, org: 6, strike: 9, deal: 4, goal: 3, belief: 7 };
/** News everyone gets. It starts stories, but joining on it would make the whole town one story. */
const PUBLIC = new Set<Kind>(['decree', 'speech', 'paper', 'change', 'fall', 'council']);
const drama = (e: TownEvent) => e.kind === 'stance' ? (/fight/.test(e.text) ? 6 : /secretly/.test(e.text) ? 5 : 2) : DRAMA[e.kind] ?? 0;
const MOST = 8, CAST = 4;

export function stories(t: Civilization, count = 12): Story[] {
  type Node = { n: number; day: number; slot: number; who: number; voice: Voice | null; events: TownEvent[]; from: number };
  const nodes: Node[] = t.voices.slice(-150).map(v => ({ n: v.n, day: v.day, slot: v.slot, who: v.id, voice: v, events: v.ids.map(i => t.events[i]!), from: v.because })), start = nodes[0]?.day ?? t.day - 2;
  for (const e of t.events.slice(-1500)) if (!e.voiced && e.who >= 0 && !PUBLIC.has(e.kind) && e.day >= start) nodes.push({ n: e.tick, day: e.day, slot: e.slot, who: e.who, voice: null, events: [e], from: e.because });
  nodes.sort((a, b) => a.n - b.n);
  const home = new Map<number, number>(), group = nodes.map((_, i) => [i]), at = nodes.map((_, i) => i), last = new Map<number, number>(); nodes.forEach((x, i) => { for (const e of x.events) home.set(e.id, i); });
  const join = (a: number, b: number) => {
    const x = at[a]!, y = at[b]!; if (x === y) return; const all = [...group[x]!, ...group[y]!]; if (all.length > MOST || new Set(all.map(i => nodes[i]!.who)).size > CAST) return;
    for (const i of group[y]!) at[i] = x; group[x] = all; group[y] = [];
  };
  nodes.forEach((x, i) => {
    for (const c of [x.from, ...x.events.map(e => e.because)]) { const e = t.events[c], j = home.get(c); if (e && j !== undefined && j !== i && !PUBLIC.has(e.kind)) join(j, i); }
    const before = last.get(x.who); if (before !== undefined && (x.day - nodes[before]!.day) * 3 + x.slot - nodes[before]!.slot <= 5) join(before, i); last.set(x.who, i);
  });
  const now = t.day * 3 + t.slot;
  return group.filter(g => g.length).map(g => {
    const own = g.map(i => nodes[i]!).sort((a, b) => a.n - b.n), events = own.flatMap(x => x.events), top = events.reduce<TownEvent | undefined>((a, e) => !a || drama(e) >= drama(a) ? e : a, undefined), end = own.at(-1)!, people = [...new Set(own.map(x => x.who))], name = (i: number) => t.people[i]!.name;
    const title = top && drama(top) > 2 ? top.text.split(': ')[0]! : people.length > 1 ? `${name(people[0]!)} and ${people.length > 2 ? `${people.length - 1} others` : name(people[1]!)} talk` : `${name(people[0]!)} ${end.voice?.words ? 'says what they think' : 'is thinking'}`;
    const score = (top ? drama(top) : 0) + Math.min(6, events.reduce((a, e) => a + drama(e), 0) * 0.15) - (now - end.day * 3 - end.slot) * 2;
    return { score, n: end.n, story: { id: own[0]!.n * 1000 + own[0]!.who, title, event: top?.id ?? -1, law: top && drama(top) > 2 ? top.law : '', people, earlier: Math.max(0, own.length - 4), moments: own.slice(-4).map(x => moment(t, x.voice, x.events, x)) } };
  }).sort((a, b) => b.score - a.score || b.n - a.n).slice(0, count).map(x => x.story);
}
function moment(t: Civilization, v: Voice | null, events: TownEvent[], x: { n: number; day: number; slot: number; who: number }): Moment {
  return { n: x.n, day: x.day, slot: x.slot, who: x.who, words: v?.words ?? '', to: v?.to ?? '', thought: v?.thought ?? '', feeling: v?.feeling ?? t.people[x.who]!.feeling, stance: v && v.stance !== 'none' ? v.stance : '', does: events.filter(e => e.kind !== 'say' && e.kind !== 'stance').map(e => ({ id: e.id, text: e.text })) };
}

/** The few people whose lives are changing most, each with the reason. */
export function watch(t: Civilization, count = 5, all = true): { id: number; why: string[] }[] {
  return t.residents.map(p => {
    const h = all ? p.heard.at(-1) : undefined, law = t.laws.find(l => l.id === h?.law), past = p.track.at(-3) ?? p.track[0], fell = past ? past.priv - p.rulerPrivate : 0, why: [number, string][] = [];
    const due = t.levy.shop(p.id); if (all && due?.warned) why.push([6, `Got a warning about the shop tax`]);
    if (all && t.restless(p)) why.push([8, 'May leave Bellmere soon']);
    if (p.jailed) why.push([7, `In jail for ${p.jailed} more ${p.jailed === 1 ? 'day' : 'days'}`]);
    if (p.lost && p.job === 'none') why.push([7, `Lost their job as ${tradeOf(p.lost)}`]);
    if (p.hungry > 1) why.push([6, 'Hasn’t eaten for days']);
    if (p.protesting) why.push([6, 'Is protesting in the square']);
    if (h?.stance === 'fight_openly' && law?.ended === null) why.push([5, 'Wants to fight your newest rule']);
    if (h?.stance === 'break_secretly' && law?.ended === null) why.push([4, 'Secretly wants to break your rule']);
    if (all && p.hides) why.push([5, `Hides their religion (${p.faith})`]);
    if (all && p.rulerPublic - p.rulerPrivate >= 3) why.push([4, 'Hides that they don’t like you']);
    if (all && fell >= 2) why.push([3, 'Trusts you less than before']);
    why.sort((a, b) => b[0] - a[0]); return { id: p.id, score: why.reduce((a, w) => a + w[0], 0), why: why.slice(0, 2).map(w => w[1]) };
  }).filter(x => x.score >= 4).sort((a, b) => b.score - a.score || a.id - b.id).slice(0, count).map(({ id, why }) => ({ id, why }));
}

export interface Trace { event: TownEvent; thought: string; before: TownEvent[]; after: TownEvent[]; more: number; law: { id: string; text: string; ended: number | null } | null; carried: number[]; hurt: number[]; gained: number[]; favour: number[]; against: number[] }
/** Everything on record about one event: what led to it, who had a part in it, and what followed. */
/** With `all` false, only what the ruler knows of it. */
export function trace(t: Civilization, id: number, all = true): Trace | null {
  const event = t.events[id]; if (!event || (!all && !known(event))) return null; const x = traceAll(t, id, event); if (all) return x;
  const before = x.before.filter(known), after = x.after.filter(known);
  return { ...x, event: { ...event, why: '' }, thought: '', before, after, more: 0, favour: [], against: [] };
}
function traceAll(t: Civilization, id: number, event: TownEvent): Trace {
  const before: TownEvent[] = []; for (let e = t.events[event.because]; e && before.length < 6 && !before.includes(e); e = t.events[e.because]) before.unshift(e);
  const decree = event.kind === 'decree', code = event.law || before.findLast(e => e.law)?.law || '', law = t.laws.find(l => l.id === code) ?? null, chain = new Set([id]), after: TownEvent[] = [];
  for (const e of t.events.slice(id + 1)) if (chain.has(e.because) || (decree && e.law === event.law)) { chain.add(e.id); if (e.kind !== 'stance') after.push(e); }
  after.sort((a, b) => Number(a.kind === 'say') - Number(b.kind === 'say') || a.id - b.id);
  const ofLaw = new Set<number>(); if (decree) for (const e of [event, ...after].sort((a, b) => a.id - b.id)) if (e.law === event.law || (e.kind === 'police' && ofLaw.has(e.because))) ofLaw.add(e.id);
  // Only what is tied to the rule itself counts as its doing, not everything people did after hearing of it.
  const touched = [event, ...after].filter(e => e === event || (decree ? ofLaw.has(e.id) : e.because === id)), by = (f: 'hurt' | 'gained') => [...new Set(touched.filter(e => e.effect === f).map(e => e.to >= 0 ? e.to : e.who))], side = (...s: Stance[]) => decree ? t.residents.filter(p => p.heard.some(h => h.law === event.law && h.stance && s.includes(h.stance))).map(p => p.id) : [];
  return { event, thought: t.voices.find(v => v.ids.includes(id))?.thought ?? '', before, after: after.slice(0, 24).sort((a, b) => a.id - b.id), more: Math.max(0, after.length - 24), law: law && { id: law.id, text: law.text, ended: law.ended },
    carried: decree ? [...new Set(after.filter(e => e.kind === 'speech' || e.kind === 'paper' || e.kind === 'police').map(e => e.who))].filter(i => i >= 0) : event.kind === 'police' && event.who >= 0 && event.who !== event.to ? [event.who] : [], hurt: by('hurt'), gained: by('gained'), favour: side('support'), against: side('break_secretly', 'fight_openly') };
}

/** What happened to someone, newest first, whoever did it. */
export const lifeOf = (t: Civilization, id: number, count = 60): TownEvent[] => t.events.filter(e => e.kind !== 'say' && e.kind !== 'paper' && (e.who === id || e.to === id)).slice(-count).reverse();

/** What someone has wrong or doesn't know about the rules. */
export function mistaken(t: Civilization, p: Resident): string[] {
  const knows = new Set(p.heard.map(h => h.law)), out: string[] = [];
  for (const l of t.laws) {
    if (l.state !== 'force') continue;
    if (l.repeals) { if (knows.has(l.repeals) && !knows.has(l.id)) out.push(`Thinks this rule still counts: “${t.laws.find(x => x.id === l.repeals)!.text}”`); }
    else if (inForce(l) && !knows.has(l.id)) out.push(`Hasn’t heard of this rule: “${l.text}”`);
  }
  return out;
}

export const AUDIENCE = 'The ruler of Bellmere has asked you to come and is talking with you alone. You know who you are speaking to, and what they could do to you or for you. You may be open, careful, flattering, vague or lying, as this person would be. Speak only from what you know, have been told or remember: if you don’t know, say so. This conversation is not a new rule.';
export const VISITOR = 'Someone from outside Bellmere, who writes down people’s lives, is talking with you alone. They are not from the ruler. You may be open, careful, vague or lying, as this person would be. Speak only from what you know, have been told or remember: if you don’t know, say so. This conversation is not a new rule or an event.';
export const RECORDS = `For this one task you are not a resident but the keeper of Bellmere’s records. The ruler asks you something. Answer in at most 60 easy words and short sentences, using only the records below. If they don’t say, answer that the records don’t show it. What happened after a rule didn’t always happen because of it: be careful with claims about causes. Take no political side. Leave "unsaid" empty.`;
/** What the town's records say, for questions about the town as a whole. */
export function records(t: Civilization, all = true): string {
  const f = t.figures(t.day - 1), first = t.history[0]!, line = (x: typeof f) => `in work ${x.work.toFixed(0)}%, average savings ${x.wealth.toFixed(0)} coins, inequality ${x.gap.toFixed(0)} of 100, poverty ${x.poor.toFixed(0)}%, health ${x.health.toFixed(0)} of 100${all ? `, private opinion of the ruler ${x.priv.toFixed(1)} of 10` : ''}, public opinion ${x.pub.toFixed(1)} of 10, in jail ${x.jailed}`;
  const rules = t.laws.filter(l => !l.repeals && l.state === 'force').slice(-8).map(l => { const n = (s: Stance) => t.residents.filter(p => p.heard.some(h => h.law === l.id && h.stance === s)).length; return `- “${l.text}” (day ${l.day}${l.ended === null ? '' : `, removed on day ${l.ended}`}). ${l.measures?.length ? l.measures.map(m => inWords(m)).join('. ') + '. ' : ''}${all ? `For it ${n('support')}, going along ${n('obey')}, secretly breaking it ${n('break_secretly')}, fighting it ${n('fight_openly')}` : ''}`; });
  const groups = t.society().slice(0, 3).map(s => `${s.title}: ` + s.groups.map(g => `${g.name} ${g.people} people, ${g.work.toFixed(0)}% in work, ${g.wealth.toFixed(0)} coins${all ? `, opinion ${g.priv.toFixed(1)}` : ''}`).join('; '));
  const events = t.events.filter(e => !['say', 'decree', 'paper', 'speech', 'stance'].includes(e.kind) && (all || known(e))).slice(-25).map(e => `- Day ${e.day}: ${e.text}`);
  const council = t.seats.length ? ` On the council: ${t.seats.map(i => t.people[i]!.name).join(', ')}.` : '', blocked = t.laws.filter(l => l.state === 'blocked').slice(-3).map(l => `“${l.text}”`).join(', ');
  return `It is day ${t.day}. Government: ${formWords(t.form).join('. ')}.${council}${blocked ? ` Blocked by the council: ${blocked}.` : ''} ${f.people} people live here.\nNow: ${line(f)}.\nAt the start: ${line(first)}.\nThe ruler’s rules:\n${rules.join('\n') || '- None'}\nGroups:\n${groups.join('\n')}\nWhat happened lately:\n${events.join('\n') || '- Nothing special'}`;
}
