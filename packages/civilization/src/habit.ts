/* People on fast forward. No AI: each does what habit and need suggest, worked out from the town itself, so the same town
   always goes the same way. What the AI made of them (opinions, friends, plans, positions on rules) stays as it is unless
   something in their life pushes against it. Only a new rule still goes to the clerk, because it has to be understood. */
import { hash } from '@inthistown/engine';
import type { Reading } from './laws.ts';
import type { Act, Answer, AskRequest, Decision, Mind, Reflection, ThinkRequest, Vote, VoteRequest, WriteRequest, Writing } from './mind.ts';
import type { Resident } from './people.ts';
import { TRADES } from './society.ts';
import { isChild } from './families.ts';
import type { Civilization } from './world.ts';

const WORDS: Record<string, string> = { 'pay it': 'Here is the money.', 'ask for more time': 'I can’t pay today. Please give me more time.', 'say you earned less than you did': 'The shop earned very little this time.', 'refuse to pay': 'No. I will not pay this tax.',
  'hand all of it in': 'Thank you. I will take it to the town hall.', 'keep some of it for yourself': 'Thank you.', 'give them more time': 'You can pay later.', 'give them a last warning': 'This is your last warning.', 'let it pass': 'Fine. I will take this.', 'demand the full amount': 'You must pay all of it.', 'refuse the money and collect the tax': 'Keep your gift. You must pay the tax.',
  'leave out the awkward part': 'I went to the shop. The visit is finished.', 'tell the ruler what you found': 'I asked people what happened.', 'stand by your report': 'My report is right.', 'allow the fine': 'The fine is fair.' };

const GOODS = ['bread and cakes', 'hot soup', 'warm clothes', 'candles and lamps', 'wooden toys', 'fresh fruit', 'pots and cups', 'shoes'];
const r01 = (t: Civilization, p: Resident, k: number) => hash(t.config.seed, p.id, t.day * 3 + t.slot, 70 + k);
export class HabitMind implements Mind {
  private town: () => Civilization; private clerk: Mind;
  constructor(town: () => Civilization, clerk: Mind) { this.town = town; this.clerk = clerk; }
  /** Part of someone's character, the same every day. Used for how honest they are. */
  private nature(p: Resident): number { return hash(this.town().config.seed, p.id, 41, 0); }

  async think({ id }: ThinkRequest): Promise<Decision> {
    const t = this.town(), p = t.people[id]!, r = (k: number) => hash(t.config.seed, id, t.day * 3 + t.slot, 50 + k), banned = t.order.faiths.has(p.faith), poor = p.money < 6;
    const trouble = Number(p.hungry > 1) + Number(!!p.lost && p.job === 'none') + Number(banned) + Number(t.settings.tax >= 50 && TRADES[p.job].pay > 0);
    const shift = trouble && p.rulerPrivate > Math.max(0, 5 - 2 * trouble) && r(0) < 0.3 ? -1 : !trouble && p.rulerPrivate < 5 && r(0) < 0.1 ? 1 : 0, opinion = Math.max(0, Math.min(10, p.rulerPrivate + shift));
    const last = p.heard.at(-1), stance = !last ? 'none' as const : last.stance ?? (opinion <= 1 ? 'fight_openly' : opinion <= 3 ? 'break_secretly' : opinion >= 7 ? 'support' : 'obey');
    const angry = opinion <= 2 && trouble > 0, near = t.residents.filter(q => q !== p && !q.jailed && !p.jailed && q.place === p.place && p.place !== 'home'), friend = near.filter(q => !isChild(q) && (p.ties.get(q.id) ?? 0) >= 4).sort((a, b) => a.money - b.money || a.id - b.id)[0];
    const actions: Decision['actions'] = [], add = (kind: Act['kind'], target = '', amount = 0, detail = '', aim: Act['aim'] = 'none', way: Act['way'] = 'none') => actions.push({ kind, aim, way, target, amount, detail }), why = p.hungry > 1 ? 'I am hungry' : banned ? 'I want to keep my religion' : p.lost && p.job === 'none' ? 'I want my job back' : 'The tax is too high';
    const seen = p.job === 'police' ? p.inbox.flatMap(i => { const m = /(?:You see |You can arrest |^)([A-Z]\w+(?: [A-Z]\w+)?) (stealing|threaten|attack|break|kill|killed|tried to kill|try to kill)\b/.exec(i.text); return m && t.residents.some(q => q.name === m[1] && !q.jailed && q !== p) ? [m] : []; })[0] : undefined, thief = seen?.[1], crime = seen?.[2] ?? '', wish = t.free.urge(p);
    const step = t.self.at(p), victim = isChild(p) ? undefined : p.inbox.flatMap(i => { const m = /([A-Z]\w+(?: [A-Z]\w+)?) (?:attacks|attack|threaten) ([A-Z]\w+(?: [A-Z]\w+)?)(?=[.,])/.exec(i.text), v = m && near.find(q => q.name === m[2]); return v && (p.ties.get(v.id) ?? 0) + t.free.trait(p, 0) * 6 + t.free.trait(p, 3) * 6 > 7 ? [v] : []; })[0], like = t.groups.filter(g => g.ended === null && !g.firm && !p.groups.includes(g.name) && (g.kind === 'union') === /pay|work/.test(step?.text ?? '')).sort((a, b) => (p.ties.get(b.leader) ?? 0) - (p.ties.get(a.leader) ?? 0) || a.day - b.day)[0], ill = near.find(q => q.health < 0.5), sad = near.find(q => q.grief && (p.ties.get(q.id) ?? 0) >= 4);
    const young = isChild(p), kin = young || p.money < 30 ? undefined : t.residents.find(q => q.hungry > 0 && !isChild(q) && q.home !== p.home && (q.parents.includes(id) || p.parents.includes(q.id)));
    if (young ? p.job === 'none' && t.mayWork(p) && r(5) < 0.3 : p.job === 'none') add('seek_work');
    if (kin) add('give', kin.name, 8, 'For food');
    if (thief) add('arrest', thief, /kill/.test(crime) ? 40 : /threaten|attack/.test(crime) ? 6 : 2, /kill/.test(crime) ? 'killing' : /threaten/.test(crime) ? 'robbery' : /attack/.test(crime) ? 'fighting' : /break/.test(crime) ? 'breaking things' : 'stealing');
    else if (victim) add('other', victim.name, 0, 'Leave them alone', 'protect', 'force');
    else if (ill && (p.job === 'doctor' || p.job === 'nurse')) add('other', ill.name, 0, 'Let me help you', 'heal', 'skill');
    else if (sad && r(7) < 0.4) add('other', sad.name, 0, 'I am here for you', 'comfort', 'words');
    else if (step?.needs === 'business' && p.money >= 40 && !p.jailed && !t.barred(p, 'market')) add('start_business', '', Math.min(80, Math.floor(p.money * 0.6)), GOODS[Math.floor(this.nature(p) * GOODS.length)]!);
    else if (step?.needs === 'group' && like && r(7) < 0.4) add('join_group', like.name);
    else if (step?.needs === 'group' && r(7) < 0.4) add('found_group', `${p.name}’s ${/pay|work/.test(step.text) ? 'union' : 'circle'}`, 0, /pay|work/.test(step.text) ? 'better pay for workers' : 'help each other when someone has too little');
    else if (step?.needs === 'thing_made' && p.money >= 30) add('create', `${p.name}’s bench`, 0, 'a bench where anyone can sit');
    else if (step && !p.jailed && r(7) < 0.3) add('other', '', 0, step.text, 'work_on_goal', 'skill');
    else if (wish && !['other', 'create', 'set_goal', 'found_group', 'quit_work', 'split_up', 'start_business', 'lead', 'offer'].includes(wish.act.kind) && r(6) < (wish.dark ? 0.25 : 0.4)) actions.push(wish.act);
    else if (angry && p.place === 'square' && r(1) < 0.5) add('protest', '', 0, why);
    else if (friend && friend.money < 3 && p.money > 25 && r(1) < 0.5) add('give', friend.name, 4, 'For food');
    else if (poor && !young && near.some(q => (p.ties.get(q.id) ?? 0) >= 3 && q.money >= 30 && !isChild(q)) && !t.deals.open(p).some(d => d.kind === 'lend') && r(1) < 0.25) add('offer', near.filter(q => (p.ties.get(q.id) ?? 0) >= 3 && !isChild(q)).reduce((a, b) => b.money > a.money ? b : a).name, 10, 'I have too little for food', 'borrow');
    else if (p.hungry > 1 && poor && near.some(q => !isChild(q)) && this.nature(p) < 0.3 && r(1) < 0.15) add('steal', near.filter(q => !isChild(q)).reduce((a, b) => b.money > a.money ? b : a).name, 4, 'To buy food');
    else if (p.place === 'temple' && p.faith !== 'no faith' && !banned && r(1) < 0.3) add('worship');
    const work = TRADES[p.job].place, e = r(2), evening = angry && e < 0.4 ? 'square' : e < 0.45 || poor || p.grief ? 'home' : e < 0.65 ? 'tavern' : e < 0.8 ? 'square' : p.faith !== 'no faith' && !banned ? 'temple' : 'home';
    return { thought: '', feeling: p.grief ? 'sad' : angry ? 'angry' : trouble ? 'worried' : 'calm', say: trouble && near.length && r(3) < 0.4 ? [{ to: 'everyone', words: why + '.' }] : [], actions, day: { morning: work, afternoon: t.carer(p) ? 'home' : work, evening }, plan: p.plan,
      people: friend && r(4) < 0.1 ? [{ name: friend.name, change: 1 }] : [], remember: '', importance: 1, passes_on: [], stance, ruler_private: opinion, ruler_public: Math.max(0, Math.min(10, p.rulerPublic + shift)) };
  }

  async vote({ persona, question, options }: VoteRequest): Promise<Vote> {
    const t = this.town(), p = t.residents.find(x => x.persona === persona), has = (...o: string[]) => o.find(x => options.includes(x)); if (!p) return { reason: '', choice: options[0]! };
    const honest = this.nature(p) >= 0.25, say = (choice: string, reason = WORDS[choice] ?? '') => ({ choice, reason });
    if (options[0] === 'yes' && has('no')) { // the questions of family life
      const couple = question.startsWith('You and') && question.includes('as a couple'), mate = t.people[p.partner], money = p.money + (mate?.money ?? 0), ok = couple || (money > (question.includes('you would have to pay') ? 120 : 30) && p.hungry < 1 && hash(t.config.seed, p.id, t.day, 43) < (question.includes('You have no children') ? 0.95 : 0.8)); return ok ? say('yes', couple ? 'I like being with you.' : 'I would love that.') : say('no', money > 30 ? 'It is not the right time.' : 'We have too little money.'); }
    if (/^(You lead|You run the bank|.+ asks you to join|.+ has been on strike|.+, which you are in, wants)/.test(question)) return this.group(p, question, options, say);
    if (has('accept')) { const m = /(?:for|a loan of) (\d+) coins?/.exec(question), n = Number(m?.[1] ?? 0), tie = /good friend/.test(question) ? 2 : /don’t like/.test(question) ? -2 : 0; if (/a job:/.test(question)) return say(p.job === 'none' || n * 0.9 > 10 * TRADES[p.job].pay ? 'accept' : 'refuse', p.job === 'none' ? 'Yes, I need work.' : 'I will think of my family first.'); return say(/asks you for a loan/.test(question) ? (p.money > n * 3 && tie >= 0 ? 'accept' : 'refuse') : tie >= 0 ? 'accept' : 'refuse', 'That is my answer.'); }
    if (has('do what I promised')) return say(honest ? 'do what I promised' : 'keep the money and do nothing', honest ? 'I keep my word.' : 'I have no time for it.');
    if (question.startsWith('You borrowed')) return say(has(...(honest ? ['pay it back', 'ask for more time'] : ['ask for more time', 'don’t pay it back'])) ?? 'don’t pay it back', honest ? 'Here is my answer.' : 'I have no money for you.');
    if (has('go to the judge')) return say(t.free.trait(p, 2) > 0.45 ? 'go to the judge' : 'let it go', 'A deal is a deal.'); if (has('they must pay')) return say('they must pay', 'Whoever makes a deal must keep it.');
    if (has('shout for help')) return say(p.money < 40 && r01(t, p, 1) < 0.5 ? 'give them the money' : r01(t, p, 2) < 0.4 ? 'shout for help' : r01(t, p, 3) < 0.5 ? 'fight back' : 'refuse', 'Leave me alone!');
    if (has('hurt them and take the money')) return say(t.free.trait(p, 0) < 0.42 ? 'hurt them and take the money' : 'walk away', 'Next time you will pay.');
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
  /** What a group decides, or someone who is asked by one: what its books and their own purse suggest. */
  private group(p: Resident, question: string, options: string[], say: (choice: string, reason?: string) => Vote): Vote {
    const t = this.town(), x = (k: number) => hash(t.config.seed, p.id, t.day * 3 + t.slot, 90 + k), can = (o: string) => options.includes(o), money = Number(/It has (\d+) coins?/.exec(question)?.[1] ?? 0);
    if (/^You lead/.test(question)) {
      const g = t.orgs.leads(p), f = g && question.includes(`You lead ${g.name},`) ? g.firm : undefined; if (f) {
        const n = f.sales.slice(-4).reduce((a, b) => a + b, 0) / Math.max(1, f.sales.slice(-4).length), full = n >= 9 * (1 + f.staff.length), earns = f.profit.slice(-4).reduce((a, b) => a + b, 0) / Math.max(1, f.profit.slice(-4).length);
        if (earns < -1 && f.staff.length && can('let one worker go')) return say('let one worker go', 'I can’t pay so many people.'); if (full && can('hire someone') && money > 20) return say('hire someone', 'There is too much work for me alone.'); if (full && can('raise the price by 1 coin')) return say('raise the price by 1 coin', 'Many people want this.');
        if (n < 5 && f.price > 2) return say('lower the price by 1 coin', 'Now it costs less.'); if (money < 12 && can('ask the bank for a loan')) return say('ask the bank for a loan', 'I need money to go on.'); if (money > 90 && can('take most of the money home')) return say('take most of the money home', 'I earned this.'); return say('leave things as they are', 'We go on like this.');
      }
      const need = t.orgs.members(t.orgs.of(p).find(g => question.includes(`You lead ${g.name},`))!).filter(m => m !== p && m.money < 12).length, poor = t.settings.tax >= 40;
      if (can('end the strike and go back to work')) return say('leave things as they are', 'We stay strong.'); if (need && can('use the money to help members who have too little')) return say('use the money to help members who have too little', 'We help each other.'); if (money > 150 && can('share the money among the members')) return say('share the money among the members', 'This belongs to all of us.'); if (can('invite someone new') && x(1) < 0.45) return say('invite someone new', 'Come and join us.');
      if (can('stop work together until pay is higher') && (p.rulerPrivate < 4 || /better pay/.test(question)) && x(2) < 0.3) return say('stop work together until pay is higher', 'We want better pay.'); if (can('ask the ruler for something') && x(3) < 0.25) return say('ask the ruler for something', poor ? 'Please make the tax lower.' : need ? 'Please give food to people who have no money.' : 'Please raise pay for workers.');
      if (can('ask each member for one more coin a day') && !/owes/.test(question) && x(4) < 0.4) return say('ask each member for one more coin a day', 'We need some money for bad days.'); return say('leave things as they are', 'We go on like this.');
    }
    if (can('stop work with them')) return say(p.money > 15 && (p.rulerPrivate < 5 || x(5) < 0.55) ? 'stop work with them' : 'go on working', p.money > 15 ? 'I am with you.' : 'I need the money.'); if (can('pay 20% more')) return say(x(6) < 0.4 ? 'pay 20% more' : can('ask the police to end it') && p.rulerPrivate > 7 && x(7) < 0.3 ? 'ask the police to end it' : 'refuse', x(6) < 0.4 ? 'You are right.' : 'There is no money for that.');
    if (/^You run the bank/.test(question)) return say(/losing money/.test(question) || t.works < 200 ? 'no' : 'yes', 'I looked at your books.'); const w = p.ties.get(t.residents.find(q => question.startsWith(q.name + ' asks'))?.id ?? -1) ?? 0; return say(w >= 2 || x(8) < 0.3 ? 'yes' : 'no', w >= 2 ? 'I am happy to join.' : 'That is not for me.');
  }
  /** Goals that fit how someone lives. Beliefs change only if life has been hard on them. */
  async reflect({ id }: ThinkRequest): Promise<Reflection> {
    const t = this.town(), p = t.people[id]!, g = t.self.goal(p), x = (k: number) => hash(t.config.seed, id, t.day, 80 + k), from = t.self.lately(p), same: Reflection = { looking_back: '', cause: 0, replaces: 0, belief: '', goal_choice: 'keep', goal: g?.text ?? '', why: '', steps: [] }, S = (step: string, needs: Reflection['steps'][number]['needs'], amount = 1) => ({ step, needs, amount });
    const hit = from.findIndex(m => /robbed|threatened me|attacked|tried to kill|broke a deal|Lost my|hungry|died/.test(m.text)), kind = from.findIndex(m => /helped me|protected me|kept their word|paid me back|won|pay went up/.test(m.text)), at = hit >= 0 ? hit : kind, own = t.self.beliefs(p), hard = from[hit]?.text ?? '';
    const belief = at < 0 || x(1) > 0.45 ? '' : hit >= 0 ? (/broke a deal/.test(hard) ? 'You can’t trust the word of others' : /Lost my/.test(hard) ? 'People like me must stand together' : /died/.test(hard) ? 'Life is short, so use every day' : 'You must be able to protect yourself') : 'People are kinder than I thought', turn = belief && !own.includes(belief) ? { looking_back: 'These days changed me.', cause: at + 1, replaces: 1 + Math.floor(x(2) * own.length), belief } : {};
    if (isChild(p)) return { ...same, ...turn, goal_choice: g ? 'keep' : 'new_goal', goal: g?.text ?? 'have more friends', steps: g?.steps ? [] : [S('get to know someone new', 'friends', 1)] };
    if (g?.steps) return { ...same, ...turn, goal_choice: t.day - (g.moved ?? g.day) >= 14 ? 'give_up' : 'keep' }; if (!g && x(3) > 0.7) return { ...same, ...turn, goal_choice: 'none' };
    const plans: [string, Reflection['steps']][] = p.job === 'none' ? [['find work and be safe', [S('find any job', 'job'), S('save some coins', 'coins', 40)]]] : [['own a small business', [S('save coins to start', 'coins', 70), S('open it', 'business')]], ['have people I can count on', [S('make friends', 'friends', 3), S('start a circle that helps', 'group')]], ['save enough money to stop worrying', [S('save coins', 'coins', Math.floor(p.money) + 40)]], ['learn more', [S('study in the evening', 'learning', Math.round(p.school * 100) + 8)]], ['get better pay for workers', [S('start a group for better pay at work', 'group'), S('get others to join', 'members', 4)]]];
    const [goal, steps] = g ? [g.text, plans[Math.floor(x(4) * plans.length)]![1]] : plans[Math.floor(x(4) * plans.length)]!; return { ...same, ...turn, goal_choice: g ? 'change_plan' : 'new_goal', goal, why: 'I want a better life', steps };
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
