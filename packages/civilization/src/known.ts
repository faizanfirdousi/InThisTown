/* What the ruler knows, which is less than what happened. Public things are known to all. The rest reaches the ruler
   only if an official or officer learned of it and was loyal enough to say so. */
import type { Case } from './levy.ts';
import { doubtful } from './levy.ts';
import type { Civilization, Kind, TownEvent } from './world.ts';

const PUBLIC = new Set<Kind>(['decree', 'speech', 'paper', 'change', 'fall', 'council', 'police', 'protest', 'life', 'vote', 'report', 'scene', 'org', 'strike']);
export const known = (e: TownEvent): boolean => PUBLIC.has(e.kind) || e.told >= 0;

export type Opens = { to: 'case'; id: number } | { to: 'event'; id: number } | { to: 'person'; id: number } | { to: 'decrees' } | { to: 'authority' } | { to: 'chronicle' };
/** One thing worth the ruler's attention. */
export interface Development { id: string; about: 'tax' | 'government' | 'crime' | 'people' | 'news' | 'protest'; title: string; text: string; faces: number[]; day: number; slot: number; opens: Opens; urgent: boolean }

export interface CaseView {
  id: number; law: string; owner: number; by: number; what: string; day: number; slot: number; owed: number; ready: boolean; claim: string; report: string; got: number; doubts: string[];
  looks: { by: number; done: boolean; words: string }[]; again: { done: boolean; words: string } | null; fines: { id: number; amount: number; state: string; words: string }[]; end: Case['end']; event: number; /** Only for a ruler who sees everything. */ truth: string;
}
export function caseView(t: Civilization, c: Case, all: boolean): CaseView {
  const L = t.levy, ready = c.stage === 'done';
  return { id: c.id, law: c.law, owner: c.owner, by: c.by, what: c.what, day: c.day, slot: c.slot, owed: c.owed, ready, claim: ready ? L.claim(c) : '', report: c.report, got: ready ? c.got : 0, doubts: L.doubts(c),
    looks: c.looks.map(l => ({ by: l.by, done: l.state === 'done', words: l.words })), again: c.again && { done: c.again.state === 'done', words: c.again.words }, fines: c.fines, end: c.end, event: c.event, truth: all ? L.truth(c) : '' };
}

const WEIGHT: Partial<Record<Kind, number>> = { fall: 12, crime: 7, police: 6, protest: 6, life: 5, faith: 4, group: 5, council: 5, tie: 2, stance: 0, deed: 1, scene: 6, org: 5, strike: 9, deal: 1, goal: 0, belief: 2 };
const ABOUT: Partial<Record<Kind, Development['about']>> = { crime: 'crime', police: 'crime', protest: 'protest', council: 'government', fall: 'government', tax: 'tax', strike: 'protest' };
/** The most pressing things first. Someone who sees everything also gets what nobody has told the ruler. */
export function developments(t: Civilization, all = false, count = 12): Development[] {
  const now = t.day * 3 + t.slot, name = (i: number) => t.people[i]!.name, out: (Development & { score: number })[] = [], add = (score: number, d: Omit<Development, 'urgent'>) => out.push({ ...d, urgent: score >= 9, score: score - (now - d.day * 3 - d.slot) * 0.7 });
  for (const l of t.laws.slice(-12)) {
    const at = { day: l.day, slot: 0 }, text = l.repeals ? t.laws.find(x => x.id === l.repeals)!.text : l.text;
    if (l.state === 'voting') add(12, { id: l.id, about: 'government', title: 'The council is voting on your rule', text: `“${text}”`, faces: t.seats.slice(0, 3), ...at, slot: t.slot, opens: { to: 'authority' } });
    else if (l.state === 'blocked' && t.day - l.day < 4) add(10, { id: l.id, about: 'government', title: 'The council said no to your rule', text: `“${text}”`, faces: l.votes.filter(v => !v.yes).map(v => v.id), ...at, slot: 2, opens: { to: 'authority' } });
  }
  const asked = new Set(t.orgs.petitions.map(p => p.event));
  for (const p of t.orgs.petitions.filter(p => p.state === 'open').slice(-2)) add(10.5 + (now - p.day * 3 - 2) * 0.7, { // it waits for the ruler, so it doesn’t get old like other news
    id: 'ask' + p.id, about: 'people', title: `${p.group} asks you for something`, text: `“${p.text}”`, faces: [p.by], day: p.day, slot: 2, opens: { to: 'event', id: p.event } });
  if (t.election) add(11, { id: 'election', about: 'government', title: 'The town is voting for its council', text: `${t.election.candidates.length} people want to be in it.`, faces: t.election.candidates.slice(0, 3), day: t.day, slot: t.slot, opens: { to: 'authority' } });
  for (const c of t.levy.cases.slice(-20)) if (c.stage === 'done' && !c.end) {
    const v = caseView(t, c, false), strange = v.doubts.length > 0, back = c.looks.some(l => l.state === 'done') || c.again?.state === 'done';
    add(strange ? 11 : back ? 10 : doubtful(c) ? 8 : 3, { id: 'case' + c.id, about: 'tax', title: strange ? `Something looks strange at ${name(c.owner)}’s ${c.what}` : `${name(c.by)} sent a report about ${name(c.owner)}’s ${c.what}`, text: strange ? v.doubts.at(-1)! : v.claim, faces: [c.owner, c.by], day: c.day, slot: c.slot, opens: { to: 'case', id: c.id } });
  }
  const starving = t.residents.filter(p => p.hungry > 1).sort((a, b) => b.hungry - a.hungry || a.id - b.id), worst = starving[0]; // the whole town can see it
  if (worst) add(starving.length > 2 ? 9 : 6, { id: 'hunger', about: 'people', title: starving.length > 2 ? `${worst.name} and ${starving.length - 1} others haven’t eaten for days` : `${starving.map(p => p.name).join(' and ')} ${starving.length > 1 ? 'haven’t' : 'hasn’t'} eaten for days`, text: t.stock < 1 ? 'There is no food left at the market.' : t.settings.freeFood ? 'Food should be free, but the town can’t pay for it.' : 'There is food at the market, but they can’t pay for it.', faces: starving.slice(0, 2).map(p => p.id), day: t.day, slot: t.slot, opens: { to: 'person', id: worst.id } });
  const covered = new Set<number>(); // one entry per person, so one busy life doesn't fill the list
  for (const e of t.events.slice(-900).reverse()) {
    if (asked.has(e.id) || now - e.day * 3 - e.slot > 7 || e.who < 0 && e.kind !== 'fall' || (!all && !known(e)) || (e.kind === 'council' && /^The (ruler asked|council said (yes|no) to|council said yes)/.test(e.text))) continue;
    const w = e.kind === 'stance' ? (/will fight/.test(e.text) ? 4 : 0) : (e.kind === 'faith' && /prayed/.test(e.text)) || (e.kind === 'deed' && /worked on their goal/.test(e.text)) ? 0 : WEIGHT[e.kind] ?? 0; if (w < 2 || covered.has(e.who)) continue;
    covered.add(e.who); const [title, ...rest] = e.text.split(': ');
    add(w + (e.effect === 'hurt' ? 1 : 0), { id: 'e' + e.id, about: ABOUT[e.kind] ?? 'people', title: title!, text: rest.join(': ') || (all && !known(e) ? 'Nobody has told you this.' : !PUBLIC.has(e.kind) && e.told >= 0 ? `${name(e.told)} told you.` : ''), faces: [e.who, e.to].filter(i => i >= 0 && i !== undefined).filter((x, i, a) => a.indexOf(x) === i), day: e.day, slot: e.slot, opens: { to: 'event', id: e.id } });
  }
  const paper = t.papers.at(-1); if (paper) add(3, { id: 'paper' + t.papers.length, about: 'news', title: paper.headline.replace(/^(The Free Voice|The Town News): /, ''), text: `In ${paper.paper === 'kettle' ? 'The Free Voice' : 'the Town News'}, by ${paper.editor}.`, faces: [], day: Math.min(paper.day, t.day), slot: 0, opens: { to: 'chronicle' } });
  const shops = new Set<number>(); // one entry per shop: whatever matters most about it
  return out.sort((a, b) => b.score - a.score).filter(d => d.opens.to !== 'case' || !(shops.has(d.faces[0]!) || !shops.add(d.faces[0]!))).slice(0, count).map(({ score: _, ...d }) => d);
}

/** Who has to carry out a decree and who can stop it, worked out from how the town is governed. */
export function outlook(t: Civilization, kinds: string[]): { who: string[]; approve: string; unsure: string[] } {
  const names = (f: (p: Civilization['residents'][number]) => boolean) => t.residents.filter(f).map(p => p.name).slice(0, 4).join(', '), officials = names(p => p.job === 'official' && !p.jailed), police = names(p => p.job === 'police' && !p.jailed), who: string[] = [], unsure: string[] = [], has = (...k: string[]) => kinds.some(x => k.includes(x));
  if (has('shop_tax')) { who.push(officials ? `Officials go from shop to shop and collect it: ${officials}.` : police ? `There are no officials, so the police must collect it: ${police}.` : 'There is nobody to collect it.'); unsure.push('Owners may pay, ask for time, lie or refuse.', 'Officials may be strict, kind or not honest. You only hear what they tell you.'); }
  if (has('tax', 'daily_money', 'support_without_work', 'wage', 'free_food')) who.push('The town hall changes pay and payments itself.');
  if (has('close_place', 'bar_from_place')) who.push('The doors are closed, with a sign on them.');
  if (has('only_faith', 'forbid_faith')) unsure.push('People may give up their faith, hide it, or keep it and not hide.');
  if (has('bar_from_work', 'forbid_job')) { who.push('Those people lose their jobs.'); }
  if (has('child_work')) who.push('Whoever gives work to children has to follow it.'); if (has('school_for_children')) { who.push(`Teachers: ${names(p => p.job === 'teacher' && !p.jailed) || 'there are none now'}.`); unsure.push('Families who need the money may be angry.'); }
  if (has('child_limit', 'baby_money')) who.push('Couples decide for themselves. The town hall pays or collects the money.'); if (has('inheritance_tax')) who.push('The town hall takes the money when someone dies.');
  if (has('child_limit', 'baby_money', 'inheritance_tax') && !t.config.births) unsure.push('In this town no babies are born and money goes to the partner. A new town has this: press Reset.');
  if (has('child_work', 'school_for_children') && !t.residents.some(p => p.age < 18)) unsure.push('No children live in this town. A new town has families: press Reset.');
  if (!kinds.length) { who.push(police ? `Nothing changes by itself. It is up to people, and to the police: ${police}.` : 'Nothing changes by itself. It is up to people.'); unsure.push('People may follow it, ignore it or pretend.'); }
  return { who, approve: t.form.rule !== 'ruler' && t.seats.length ? `The council must say yes first: ${t.seats.map(i => t.people[i]!.name).join(', ')}.` : 'Nobody. It counts as soon as you tell the town.', unsure };
}
