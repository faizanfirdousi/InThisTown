/* Who someone becomes. Three layers. Their nature (free.ts) stays. What they believe can change, but only through something
   that really happened to them. What they work for changes most often. A goal has steps that the town checks by itself, so
   nobody reaches one by saying so. */
import { hash } from '@inthistown/engine';
import { THINKS, isChild } from './families.ts';
import type { Need, Reflection, ThinkRequest } from './mind.ts';
import type { Memory, Resident } from './people.ts';
import { TRADES } from './society.ts';
import type { Job } from './society.ts';
import { crowns, plain, text } from './text.ts';
import type { Outcome } from './deeds.ts';
import type { Civilization, TownEvent } from './world.ts';

export interface Step { text: string; needs: Need; amount: number; /** Where they stood when the plan was made. */ from: number; done: number | null }
/** `moved`: the last day something got better. `tried`: half days of work on the step they are at. `snags`: what went wrong lately. `plans`: how often they made a new plan. */
export interface Goal { text: string; day: number; why?: string; steps?: Step[]; moved?: number; tried?: number; snags?: string[]; plans?: number; over?: '' | 'reached' | 'dropped'; end?: number }
/** One change in what someone believes, and what it came from. */
export interface Change { day: number; from: string; to: string; why: string; /** What happened to them, in their own memory. */ cause: string; event: number }
type Weighed = Pick<Outcome, 'chance' | 'result' | 'factors'>;
const EVERY = 12, STUCK = 7, HARD = 16, PER_MOMENT = 2, NAME: Record<Need, string> = { coins: 'coins', friends: 'good friends', job: 'job', business: 'own business', group: 'group', members: 'members in a group they lead', group_money: 'coins in a group they lead', thing_made: 'thing made', partner: 'partner', child: 'child', council: 'seat on the council', learning: 'of 100 in learning', effort: 'half days of work on it' };

/** How a step sounds that can be checked this way. Anything else is checked by the time they put into it. */
const FITS: Partial<Record<Need, RegExp>> = { coins: /coin|sav|money|earn|pay|buy|cost|sell/i, friends: /friend|trust|know|meet|close/i, job: /job|work|become|hire/i, business: /shop|business|stall|open|start|sell|bakery|pub/i, group: /group|join|club|union|party|gang|team|circle|together|start/i, members: /member|join|invite|people|group|get /i, group_money: /money|coin|fund|save|collect/i, thing_made: /make|build|write|create|paint|sew|draw|craft|statue|song/i, partner: /partner|love|marry|live with|together/i, child: /child|baby|son|daughter|adopt/i, council: /council|elect|vote|office/i, learning: /learn|study|school|read|teach|train|practi|lesson|book/i };

export class Self {
  private done = 0; private t: Civilization;
  constructor(t: Civilization) { this.t = t; }

  /* ------------------------------------------------ what they believe */
  beliefs(p: Resident): string[] { const m = /What you believe: (.+?)\.(?: Also: (.+?)\.)?(?:\n|$)/.exec(p.persona); return m ? [m[1]!, ...(m[2] ? [m[2]] : [])] : []; }
  /** Put what they have come to believe and want back into who they are, for example after a birthday. */
  wear(p: Resident): void {
    if (p.beliefs) p.persona = p.persona.replace(/What you believe: .+/, `What you believe: ${p.beliefs[0]}.${p.beliefs[1] ? ` Also: ${p.beliefs[1]}.` : ''}`);
    if (p.goal?.steps && !p.goal.over) p.persona = p.persona.replace(/What you want: .+/, `What you want: ${p.goal.text}.`);
  }

  /* ------------------------------------------------ looking back */
  /** Something heavy happened. A few of these, and someone stops to think about their life. */
  stir(p: Resident, weight: number): void { if (weight >= 8) p.stirred += weight; }
  /** Who looks back next. Nobody is asked more than once in a moment, and only a few people are. */
  next(busy: ReadonlySet<number>): Resident | undefined {
    if (this.done + busy.size >= Math.min(PER_MOMENT, Math.max(1, Math.ceil(this.t.focus / 6)))) return undefined; let best: Resident | undefined, top = 0;
    for (const p of this.t.residents) { if (p.age < THINKS || busy.has(p.id)) continue; const x = this.due(p); if (x > top) { top = x; best = p; } } return best;
  }
  private due(p: Resident): number {
    const since = this.t.day - p.looked, g = this.goal(p); if (since < 1) return 0; if (g && !g.steps) return 100 + since; if (since < 3) return 0;
    return p.stirred >= HARD ? 50 + p.stirred : g && this.stuck(p) && since >= STUCK ? 40 + since : since >= EVERY ? since : 0;
  }
  goal(p: Resident): Goal | undefined { return p.goal && !p.goal.over ? p.goal : undefined; }
  private stuck(p: Resident): boolean { const g = this.goal(p); return !!g?.steps && this.t.day - (g.moved ?? g.day) >= STUCK; }
  /** The things that weighed most on them since they last looked back. */
  lately(p: Resident): Memory[] { return p.memories.map((m, i) => ({ m, i })).filter(x => x.m.day >= p.looked && x.m.weight >= 4 && !x.m.text.startsWith('I used to believe')).sort((a, b) => b.m.weight - a.m.weight || b.i - a.i).slice(0, 6).sort((a, b) => a.i - b.i).map(x => x.m); }
  ask(p: Resident): { request: ThinkRequest; from: Memory[] } {
    const from = this.lately(p), g = this.goal(p), own = this.beliefs(p), plan = g?.steps?.map((s, i) => `${i + 1}. ${s.text} (${s.done !== null ? 'done' : this.standing(p, s)})`).join(' ');
    const now = `${this.t.describe(p)}\n\nTODAY YOU STOP AND LOOK BACK AT YOUR LIFE.\nWhat has happened to you lately:\n${from.map((m, i) => `${i + 1}. Day ${m.day}: ${m.text}`).join('\n') || 'Nothing special.'}\nWhat you believe now:\n${own.map((b, i) => `${i + 1}. ${b}`).join('\n')}\n${g ? `Your goal: ${g.text}.${g.why ? ` Why: ${g.why}.` : ''}\n${plan ? `Your plan: ${plan}\n${this.stuck(p) ? 'For many days you have not come closer to it. Another plan or another goal may be better.' : ''}${g.snags?.length ? ` What went wrong: ${g.snags.join(' ')}` : ''}` : 'You have no plan for it yet. Make one now, with two or three steps (goal_choice change_plan).'}` : 'You have no big goal. You may choose one, or none.'}\n\nThink as this person, not as a wise adviser. Most of the time nothing changes what someone believes. But if one of these things really hit you, it may have made you harder, softer, angrier, braver or more careful, for good or bad. Then decide what you work for. A step must be something the town can see: having coins (more than your ${Math.floor(p.money)} now), good friends, a job, your own business (costs at least 20 coins), a group, members, a thing you made, a partner, a child, a seat on the council, learning, or half days of effort.`;
    return { request: { id: p.id, name: p.name, persona: p.persona, now }, from };
  }
  /** What came of it. `cause` is the memory they pointed to. */
  settle(p: Resident, r: Reflection | null, cause: Memory | null): void {
    const t = this.t; this.done++; p.looked = t.day; p.stirred = 0; if (!r || !p.alive || !p.here) return;
    const own = this.beliefs(p), i = Math.round(r.replaces) - 1, to = text(plain(r.belief), 120).replace(/[.!]+$/, ''), was = own[i];
    if (cause && was && to.length > 5 && !own.some(b => b.toLowerCase() === to.toLowerCase())) {
      const e = t.event('belief', `${p.name} sees life differently now. Before: “${was}”. Now: “${to}”`, p, { because: cause.event ?? -1, why: cause.text });
      own[i] = to; p.beliefs = own; p.changes.push({ day: t.day, from: was, to, why: text(plain(r.looking_back), 200), cause: cause.text, event: e.id }); if (p.changes.length > 20) p.changes.shift(); p.memories.push({ day: t.day, text: `I used to believe “${was}”. Now I believe “${to}”`, weight: 8, event: e.id });
    }
    const g = this.goal(p), line = text(plain(r.goal), 140).replace(/[.!]+$/, ''), steps = this.plan(p, r); switch (r.goal_choice) {
      case 'give_up': if (g) this.drop(p, g); break;
      case 'new_goal': if (!line || (g && g.text.toLowerCase() === line.toLowerCase())) { if (g && steps.length) this.replan(g, steps, r); break; } if (g) this.drop(p, g); p.goal = { text: line, day: t.day, why: text(plain(r.why), 160), steps, moved: t.day, tried: 0, snags: [], plans: 1, over: '' }; t.event('goal', `${p.name} has a new goal: ${line}`, p, cause ? { because: cause.event ?? -1, why: cause.text } : {}); break;
      case 'keep': if (g && !g.steps) this.replan(g, steps, r); break;
      case 'change_plan': if (g) { const first = !g.steps; this.replan(g, steps, r); if (!first) t.event('goal', `${p.name} has a new plan for their goal: ${g.text}`, p); } break;
      case 'none': break;
    } this.wear(p); this.check(p);
  }
  private replan(g: Goal, steps: Step[], r: Reflection): void { const old = g.steps?.filter(s => s.done !== null) ?? []; g.steps = [...old, ...steps].slice(0, 5); g.moved = this.t.day; g.tried = 0; g.snags = []; g.plans = (g.plans ?? 0) + 1; g.over = ''; g.why ??= text(plain(r.why), 160); }
  private plan(p: Resident, r: Reflection): Step[] {
    const out: Step[] = []; for (const s of r.steps.slice(0, 3)) { const line = text(plain(s.step), 120).replace(/\.$/, ''), needs = FITS[s.needs]?.test(line) === false ? 'effort' : s.needs, step: Step = { text: line, needs, amount: this.enough(p, needs, s.amount), from: this.has(p, needs), done: null }; if (step.text && this.has(p, step.needs, step.text) < step.amount) out.push(step); }
    return out.length ? out : [{ text: 'work on it, bit by bit', needs: 'effort', amount: 5, from: 0, done: null }]; // nothing that could be checked, or all of it there already
  }
  /** A sensible number: more than they have now, and within reach. */
  private enough(p: Resident, n: Need, x: number): number { const v = Number.isFinite(x) ? Math.round(x) : 1, has = this.has(p, n); switch (n) { case 'coins': return Math.max(Math.floor(has) + 10, Math.min(500, v)); case 'group_money': return Math.max(Math.floor(has) + 5, Math.min(300, v)); case 'friends': return Math.max(has + 1, Math.min(12, v)); case 'members': return Math.max(has + 1, 2, Math.min(20, v)); case 'learning': return Math.min(100, Math.max(has + 3, Math.min(has + 15, v))); case 'effort': return Math.max(3, Math.min(8, v)); default: return 1; } }

  /* ------------------------------------------------ how far they have come. Only the town counts */
  has(p: Resident, n: Need, said = ''): number {
    const t = this.t, led = t.orgs.of(p).filter(g => g.leader === p.id); switch (n) {
      case 'coins': return Math.floor(p.money); case 'friends': return [...p.ties].filter(([i, w]) => w >= 4 && t.people[i]!.alive && t.people[i]!.here && !(p.home >= 0 && t.people[i]!.home === p.home)).length;
      case 'job': { const want = (Object.keys(TRADES) as Job[]).find(j => j !== 'none' && j !== 'retired' && said.toLowerCase().includes(TRADES[j].title)); return Number(want ? p.job === want : !['none', 'retired', 'student'].includes(p.job)); }
      case 'business': return Number(led.some(g => g.firm)); case 'group': return Number(t.orgs.of(p).some(g => !g.firm)); case 'members': return Math.max(0, ...led.map(g => t.orgs.members(g).length)); case 'group_money': return Math.floor(Math.max(0, ...led.map(g => g.till)));
      case 'thing_made': return Number(t.free.made.some(m => m.by === p.id && m.day >= (this.goal(p)?.day ?? t.day))); case 'partner': return Number(p.partner >= 0); case 'child': return Number(t.people.some(c => c.alive && c.parents.includes(p.id) && isChild(c)));
      case 'council': return Number(t.seats.includes(p.id) || p.job === 'official'); case 'learning': return Math.round(p.school * 100); case 'effort': return this.goal(p)?.tried ?? 0;
    }
  }
  private standing(p: Resident, s: Step): string { return `${Math.min(s.amount, this.has(p, s.needs, s.text))} of ${s.amount} ${NAME[s.needs]}`; }
  /** The goal as numbers, for whoever wants to look at it. */
  view(p: Resident): { text: string; day: number; why: string; plans: number; snags: string[]; steps: { text: string; now: number; amount: number; unit: string; done: number | null }[] } | null {
    const g = this.goal(p); return g ? { text: g.text, day: g.day, why: g.why ?? '', plans: g.plans ?? 0, snags: g.snags ?? [], steps: (g.steps ?? []).map(s => ({ text: s.text, now: s.done !== null ? s.amount : s === this.at(p) || s.needs !== 'effort' ? Math.max(0, Math.min(s.amount, this.has(p, s.needs, s.text))) : 0, amount: s.amount, unit: NAME[s.needs], done: s.done })) } : null;
  }
  at(p: Resident): Step | undefined { return this.goal(p)?.steps?.find(s => s.done === null); }
  /** Tick off what is really done. */
  check(p: Resident): void {
    const t = this.t, g = this.goal(p); if (!g?.steps) return;
    for (let s = this.at(p); s && this.has(p, s.needs, s.text) >= s.amount; s = this.at(p)) { s.done = t.day; g.moved = t.day; g.tried = 0; if (this.at(p)) { const e = t.event('goal', `${p.name} did one step for their goal (${g.text}): ${s.text}`, p, { effect: 'gained' }); t.tell(p, `You did it: ${s.text}. This brings you closer to your goal.`, 7, e.id); } }
    if (this.at(p)) return; g.over = 'reached'; g.end = t.day; const days = t.day - g.day, e = t.event('life', `${p.name} reached their goal${days ? ` after ${days} ${days === 1 ? 'day' : 'days'}` : ''}: ${g.text}`, p, { effect: 'gained' });
    p.feeling = 'proud'; p.past.push(g); if (p.past.length > 12) p.past.shift(); p.goal = null; t.tell(p, `You reached your big goal: ${g.text}!`, 9, e.id); t.memorise(p, `I reached my goal: ${g.text}`, 10); t.spread(p, `${e.text}.`, 5, e.id);
  }
  private drop(p: Resident, g: Goal): void { g.over = 'dropped'; g.end = this.t.day; p.past.push(g); if (p.past.length > 12) p.past.shift(); p.goal = null; this.t.event('goal', `${p.name} gave up a goal: ${g.text}`, p); }
  /** Something stood in the way. */
  snag(p: Resident, line: string): void { const g = this.goal(p); if (g?.steps) g.snags = [...(g.snags ?? []), line].slice(-3); }

  /** Half a day spent on the goal. What it brings depends on the step they are at. */
  work(p: Resident, detail: string, weigh: () => Weighed, done: (w: Weighed, line: string, effects: string[]) => TownEvent): boolean {
    const t = this.t, g = this.goal(p); if (!g) return false; const s = this.at(p), w = weigh(), ok = w.result === 'great' || w.result === 'works', fx: string[] = [], more = w.result === 'great' ? 2 : 1;
    if (ok) switch (s?.needs) {
      case 'coins': { const n = Math.min(3 * more, Math.max(0, Math.floor(t.works))); t.works -= n; p.money += n; fx.push(`${p.name} earned ${crowns(n)} with extra work`); break; }
      case 'learning': p.school = Math.min(1, p.school + 0.015 * more); fx.push(`${p.name} has learned something`); break;
      case 'friends': case 'partner': { const q = t.around(p).filter(q => isChild(q) === isChild(p) && !q.jailed).sort((a, b) => (p.ties.get(b.id) ?? 0) - (p.ties.get(a.id) ?? 0) || a.id - b.id).find(q => (p.ties.get(q.id) ?? 0) < 7); if (q) { for (const [a, b] of [[p, q], [q, p]] as const) a.ties.set(b.id, Math.min(10, (a.ties.get(b.id) ?? 0) + more)); fx.push(`${p.name} and ${q.name} know each other better`); } break; }
      case 'members': case 'group_money': { const own = t.orgs.of(p).find(o => o.leader === p.id); if (own) { own.trust = Math.min(100, own.trust + 2 * more); fx.push(`People trust ${own.name} more`); t.orgs.invite(own, p); } break; }
      default: fx.push('They came closer to their goal');
    }
    p.energy = Math.max(0, p.energy - 0.05); g.tried = (g.tried ?? 0) + (ok ? more : 0); if (ok && g.steps) g.moved = t.day; if (!ok) this.snag(p, `Day ${t.day}: ${detail || 'I tried'}, and it didn’t work.`);
    const e = done(w, ok ? `${p.name} worked on their goal (${g.text})${detail ? `: ${detail}` : ''}` : `${p.name} worked on their goal (${g.text}), but got nowhere`, fx); t.tell(p, ok ? 'You came a bit closer to your big goal.' : 'You worked on your big goal today, but it went badly.', 5, e.id); this.check(p); return true;
  }

  night(): void { for (const p of this.t.residents) if (p.goal?.steps) this.check(p); }
  tick(): void { this.done = 0; }
  describe(p: Resident): string[] {
    const g = this.goal(p), out: string[] = []; if (g?.steps) { const s = this.at(p); out.push(`Your big goal since day ${g.day}: ${g.text}.${s ? ` The step you are at: ${s.text} (${this.standing(p, s)}).` : ''}${g.snags?.length ? ` What went wrong last: ${g.snags.at(-1)}` : ''}`); }
    const c = p.changes.at(-1); if (c && this.t.day - c.day < 15) out.push(`Since day ${c.day} you see life differently, because of this: ${c.cause}.`); return out;
  }
  luck(p: Resident, k: number): number { return hash(this.t.config.seed, p.id, this.t.day, 9500 + k); }
}
