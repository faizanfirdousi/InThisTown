/* People on fast forward. No AI: each does what habit and need suggest, worked out from the town itself, so the same town
   always goes the same way. What the AI made of them (opinions, friends, plans, positions on rules) stays as it is unless
   something in their life pushes against it. Only a new rule still goes to the clerk, because it has to be understood. */
import { hash } from '@inthistown/engine';
import type { Reading } from './laws.ts';
import type { Answer, AskRequest, Decision, Mind, ThinkRequest, Vote, VoteRequest, WriteRequest, Writing } from './mind.ts';
import type { Resident } from './people.ts';
import { TRADES } from './society.ts';
import type { Civilization } from './world.ts';

const WORDS: Record<string, string> = { 'pay it': 'Here is the money.', 'ask for more time': 'I can’t pay today. Please give me more time.', 'say you earned less than you did': 'The shop earned very little this time.', 'refuse to pay': 'No. I will not pay this tax.',
  'hand all of it in': 'Thank you. I will take it to the town hall.', 'keep some of it for yourself': 'Thank you.', 'give them more time': 'You can pay later.', 'give them a last warning': 'This is your last warning.', 'let it pass': 'Fine. I will take this.', 'demand the full amount': 'You must pay all of it.', 'refuse the money and collect the tax': 'Keep your gift. You must pay the tax.',
  'leave out the awkward part': 'I went to the shop. The visit is finished.', 'tell the ruler what you found': 'I asked people what happened.', 'stand by your report': 'My report is right.', 'allow the fine': 'The fine is fair.' };

export class HabitMind implements Mind {
  private town: () => Civilization; private clerk: Mind;
  constructor(town: () => Civilization, clerk: Mind) { this.town = town; this.clerk = clerk; }
  /** Part of someone's character, the same every day. Used for how honest they are. */
  private nature(p: Resident): number { return hash(this.town().config.seed, p.id, 41, 0); }

  async think({ id }: ThinkRequest): Promise<Decision> {
    const t = this.town(), p = t.people[id]!, r = (k: number) => hash(t.config.seed, id, t.day * 3 + t.slot, 50 + k), banned = t.order.faiths.has(p.faith), poor = p.money < 6;
    const trouble = Number(p.hungry > 1) + Number(!!p.lost && p.job === 'none') + Number(banned) + Number(t.settings.tax >= 50 && TRADES[p.job].pay > 0);
    const step = trouble && p.rulerPrivate > Math.max(0, 5 - 2 * trouble) && r(0) < 0.3 ? -1 : !trouble && p.rulerPrivate < 5 && r(0) < 0.1 ? 1 : 0, opinion = Math.max(0, Math.min(10, p.rulerPrivate + step));
    const last = p.heard.at(-1), stance = !last ? 'none' as const : last.stance ?? (opinion <= 1 ? 'fight_openly' : opinion <= 3 ? 'break_secretly' : opinion >= 7 ? 'support' : 'obey');
    const angry = opinion <= 2 && trouble > 0, near = t.residents.filter(q => q !== p && !q.jailed && !p.jailed && q.place === p.place && p.place !== 'home'), friend = near.filter(q => (p.ties.get(q.id) ?? 0) >= 4).sort((a, b) => a.money - b.money || a.id - b.id)[0];
    const actions: Decision['actions'] = [], add = (kind: Decision['actions'][number]['kind'], target = '', amount = 0, detail = '') => actions.push({ kind, target, amount, detail }), why = p.hungry > 1 ? 'I am hungry' : banned ? 'I want to keep my religion' : p.lost && p.job === 'none' ? 'I want my job back' : 'The tax is too high';
    const thief = p.job === 'police' ? p.inbox.flatMap(i => /You see (.+?) stealing/.exec(i.text)?.[1] ?? [])[0] : undefined;
    if (p.job === 'none') add('seek_work');
    if (thief) add('arrest', thief, 2, 'stealing');
    else if (angry && p.place === 'square' && r(1) < 0.5) add('protest', '', 0, why);
    else if (friend && friend.money < 3 && p.money > 25 && r(1) < 0.5) add('give', friend.name, 4, 'For food');
    else if (p.hungry > 1 && poor && near.length && this.nature(p) < 0.3 && r(1) < 0.15) add('steal', near.reduce((a, b) => b.money > a.money ? b : a).name, 4, 'To buy food');
    else if (p.place === 'temple' && p.faith !== 'no faith' && !banned && r(1) < 0.3) add('worship');
    const work = TRADES[p.job].place, e = r(2), evening = angry && e < 0.4 ? 'square' : e < 0.45 || poor ? 'home' : e < 0.65 ? 'tavern' : e < 0.8 ? 'square' : p.faith !== 'no faith' && !banned ? 'temple' : 'home';
    return { thought: '', feeling: angry ? 'angry' : trouble ? 'worried' : 'calm', say: trouble && near.length && r(3) < 0.4 ? [{ to: 'everyone', words: why + '.' }] : [], actions, day: { morning: work, afternoon: work, evening }, plan: p.plan,
      people: friend && r(4) < 0.1 ? [{ name: friend.name, change: 1 }] : [], remember: '', importance: 1, passes_on: [], stance, ruler_private: opinion, ruler_public: Math.max(0, Math.min(10, p.rulerPublic + step)) };
  }

  async vote({ persona, question, options }: VoteRequest): Promise<Vote> {
    const t = this.town(), p = t.residents.find(x => x.persona === persona), has = (...o: string[]) => o.find(x => options.includes(x)); if (!p) return { reason: '', choice: options[0]! };
    const honest = this.nature(p) >= 0.25, say = (choice: string, reason = WORDS[choice] ?? '') => ({ choice, reason });
    if (has('approve')) return say(p.rulerPrivate >= 5 ? 'approve' : 'block');
    if (has('set free')) return say(options.find(o => /^\d+ days?$/.test(o) && question.includes(`for ${o}`)) ?? options[1] ?? options[0]!);
    // Whoever has asked for time twice already, and still can't pay, talks the sum down. Otherwise the debt would only grow.
    const waited = t.levy.cases.filter(c => c.owner === p.id && c.stage === 'done').slice(-2), tired = waited.length === 2 && waited.every(c => c.did === 'delay') && !has('pay it');
    if (has('ask for more time')) return say((p.rulerPrivate <= 1 && has('refuse to pay')) || ((!honest || tired) && has('say you earned less than you did')) || has('pay it') || 'ask for more time');
    if (has('report exactly what happened')) return honest ? say('report exactly what happened', /What really happened: (.+?) The ruler wasn’t there/.exec(question)?.[1] ?? '') : say('leave out the awkward part');
    if (has('stand by your report')) return honest ? say('tell everything that happened', /What really happened: (.+?)(?: If you admit|\n)/.exec(question)?.[1] ?? '') : say('stand by your report');
    if (has('tell the ruler what you found')) return say('tell the ruler what you found', /you found out: (.+?)(?:\n|$)/.exec(question)?.[1]);
    const official = (!honest && has('keep some of it for yourself')) || has('let it pass') || has('hand all of it in', 'refuse the money and collect the tax', 'demand the full amount', 'give them more time', 'give them a last warning', 'allow the fine'); if (official) return say(official);
    return say([...options].sort((a, b) => this.liking(p, b) - this.liking(p, a))[0]!); // an election: whoever they like best
  }
  private liking(p: Resident, name: string): number { const q = this.town().residents.find(x => x.name === name); return q ? (p === q ? 1 : p.ties.get(q.id) ?? 0) + hash(this.town().config.seed, p.id * 1009 + q.id, 42, 0) * 0.5 : -99; }

  /** Only what is on record, in the words of the record. */
  async write({ task }: WriteRequest): Promise<Writing> {
    const rules = [...(task.split('What reached the newsroom')[0] ?? '').matchAll(/^“([^”]+)”/gm)].map(m => m[1]!), seen = (task.split('What reached the newsroom today:\n')[1]?.split('\n\n')[0] ?? '').split('\n').map(l => l.replace(/^- /, '')).filter(l => l && !/^Nothing/.test(l));
    if (rules.length) return { headline: 'The ruler made a new rule', body: rules.map(r => `The new rule is: ${r}`).join(' ') };
    const lines = task.includes('The Free Voice') ? seen.reverse() : seen; return lines.length ? { headline: lines[0]!.split(': ')[0]!.slice(0, 90), body: lines.slice(0, 3).map(l => /[.!?”]$/.test(l) ? l : l + '.').join(' ') } : { headline: 'A quiet day', body: 'Nothing special happened today.' };
  }
  read(rule: string): Promise<Reading> { return this.clerk.read(rule); }
  answer(r: AskRequest): Promise<Answer> { return this.clerk.answer(r); }
}
