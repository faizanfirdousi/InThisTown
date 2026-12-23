import { hash } from '@inthistown/engine';
import type { Measure, Reading } from './laws.ts';
import { readChildren } from './laws.ts';
import { groupOf } from './society.ts';
import type { Answer, AskRequest, Decision, Mind, Reflection, Vote, VoteRequest, ThinkRequest, WriteRequest, Writing } from './mind.ts';

/** NOT an AI. Canned behaviour that exercises every part of the town, for tests and for looking at the
    screen without spending money. The server and the site say so whenever it is in use. */
export class DemoMind implements Mind {
  private n = 0;
  async think({ id, now }: ThinkRequest): Promise<Decision> {
    const moment = /It is (\w+) on day (\d+)/.exec(now)!, r = (k: number) => hash(id, Number(moment[2]), moment[1]!.length, k), near = /With you here[^:]*: ([^.]+)\./.exec(now)?.[1]?.split(', ') ?? [];
    const codes = [...now.matchAll(/\bL\d+\b/g)].map(m => m[0]), friend = near[Math.floor(r(1) * near.length)] ?? '', angry = r(2) < 0.2 && codes.length > 0, police = /you are a police officer/.test(now);
    this.n++;
    const work = 'work';
    const actions: Decision['actions'] = [], add = (kind: Decision['actions'][number]['kind'], target = '', amount = 0, detail = '') => actions.push({ kind, target, amount, detail });
    if (angry) add('protest', '', 0, 'Take it back'); else if (friend && r(3) < 0.02) add('steal', friend, 10); else if (friend && r(3) < 0.05) add('give', friend, 2, 'For lunch'); else if (r(3) < 0.055) add('found_group', `The Circle of ${id}`, 0, 'to meet and talk'); else if (r(3) < 0.065) add('create', `Bench number ${id}`, 0, 'a bench where anyone can sit'); else if (r(3) < 0.075) add('start_business', `Shop number ${id}`, 40, 'bread'); else if (friend && r(3) < 0.095) actions.push({ kind: 'other', aim: 'persuade', way: 'words', target: friend, amount: 0, detail: 'We should talk more' });
    const thief = /You see (.+?) stealing/.exec(now)?.[1]; if (police && thief) add('arrest', thief, 3, 'theft');
    return { thought: codes.length ? 'I keep thinking about that rule.' : 'An ordinary day.', feeling: angry ? 'angry' : 'calm', say: friend && r(4) < 0.4 ? [{ to: friend, words: codes.length ? `Did you hear? Something about ${codes[0]}.` : 'Morning.' }] : [], actions,
      day: { morning: work, afternoon: work, evening: angry ? 'square' : r(5) < 0.3 ? 'tavern' : r(5) < 0.55 ? 'square' : 'home' }, plan: '', people: friend ? [{ name: friend, change: 1 }] : [], remember: codes.length ? 'Heard about a rule' : '', importance: 5,
      passes_on: codes.slice(0, 1), stance: !codes.length ? 'none' : angry ? 'fight_openly' : (['support', 'obey', 'obey', 'break_secretly'] as const)[Math.floor(r(6) * 4)]!, ruler_private: angry ? 2 : 5, ruler_public: 5 };
  }
  /** Finds a few plain phrasings, so rules have visible effects without an AI. */
  async read(rule: string): Promise<Reading> {
    const young = readChildren(rule); if (young) return { measures: young };
    const t = rule.toLowerCase(), group = groupOf(t) ?? 'everyone', base: Measure = { kind: 'tax', group, place: 'none', job: 'none', amount: 0, when: 'always' }, out: Measure[] = [], add = (m: Partial<Measure>) => { out.push({ ...base, ...m }); };
    const place = (/shop|market/.test(t) ? 'market' : /tavern|pub|school|temple|clinic|court|farm/.exec(t)?.[0].replace('pub', 'tavern') ?? 'none') as Measure['place'], n = Number(/\d+/.exec(t)?.[0] ?? 0);
    if (/tax/.test(t) && n && /shop|business|merchant/.test(t)) add({ kind: 'shop_tax', group: 'everyone', amount: n });
    else if (/religion|faith/.test(t) && /except|but|only/.test(t)) add({ kind: 'only_faith', group });
    else if (/may not work/.test(t)) add({ kind: 'bar_from_work' }); else if (/clos|shut/.test(t) && place !== 'none') add({ kind: 'close_place', group: 'everyone', place, when: /noon/.test(t) ? 'from_noon' : 'always' });
    else if (/tax/.test(t) && n) add({ kind: 'tax', amount: n }); else if (/bread|food/.test(t) && /free/.test(t)) add({ kind: 'free_food', group: 'everyone' });
    return { measures: out };
  }
  async vote({ persona, question, options }: VoteRequest): Promise<Vote> { return { reason: 'So the script says', choice: options[Math.floor(hash(persona.length, [...question].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1e6, 7), options.length, 3) * options.length)]! }; }
  async reflect({ id }: ThinkRequest): Promise<Reflection> { return { looking_back: 'The script says so', cause: hash(id, 5, 5, 5) < 0.5 ? 1 : 0, replaces: 1, belief: `Scripts repeat themselves (${id})`, goal_choice: 'new_goal', goal: `do task number ${id}`, why: 'It is in the script', steps: [{ step: 'work on it', needs: 'effort', amount: 3 }, { step: 'save coins', needs: 'coins', amount: 60 }] }; }
  async answer({ question }: AskRequest): Promise<Answer> { return { answer: `This is a script, not an AI, so there is no real answer to “${question}”.`, unsaid: '' }; }
  async write({ task }: WriteRequest): Promise<Writing> { return { headline: 'Demo text, not written by an AI', body: /“([^”]+)”/.exec(task)?.[1] ?? 'A quiet day.' }; }
}
