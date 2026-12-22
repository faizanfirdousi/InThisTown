/* What a rule changes in the town itself. An AI clerk reads the ruler's words and picks from this list.
   Whether people obey is up to them; these are the parts no single person decides: pay, doors, permits. */
import { z } from 'zod';
import { PLACES } from './mind.ts';
import type { Place } from './mind.ts';
import { FAITHS, PEOPLES, RANKS, TRADES, tradeOf } from './society.ts';
import type { Job } from './society.ts';

const names = [...FAITHS, ...PEOPLES, ...RANKS].map(k => k.name), JOBS = Object.keys(TRADES).filter(j => j !== 'none' && j !== 'retired');
export const MEASURES = ['forbid_faith', 'only_faith', 'bar_from_work', 'bar_from_place', 'close_place', 'forbid_job', 'tax', 'daily_money', 'support_without_work', 'wage', 'free_food', 'control_press', 'free_press', 'end_rank_customs'] as const;
export const Reading = z.object({ measures: z.array(z.object({
  kind: z.enum(MEASURES),
  group: z.enum(['everyone', 'woman', 'man', ...names] as [string, ...string[]]).describe('Whom it is about. "everyone" if nobody in particular'),
  place: z.enum(['none', ...PLACES]), job: z.enum(['none', ...JOBS] as [string, ...string[]]),
  amount: z.number().describe('Percent for tax and wage (100 is today’s pay), crowns a day for money. Otherwise 0'),
  when: z.enum(['always', 'from_noon', 'evening']),
})) });
export type Reading = z.infer<typeof Reading>;
export type Measure = Reading['measures'][number];

export const CLERK = `For this one task you are not a resident but the town clerk, who writes down what a new rule changes in practice. List only what the words clearly say, usually one or two measures. If the rule only asks people to behave in some way (sing, be polite, not criticise the ruler), the list is empty: people and police deal with that themselves.
- forbid_faith: group is the religion that is banned.
- only_faith: group is the one religion that stays allowed. "Ban all religions except X" is this. "Ban all religion" is this with group "no faith". If one may stay but it isn't named, it is Lantern.
- bar_from_work: group may not work. With a job, only that job is closed to them.
- bar_from_place: group may not enter place.
- close_place: place is closed: always, from_noon, or evening. "work" is the factory, "market" is all shops.
- forbid_job: job is abolished.
- tax: percent of pay taken from group. daily_money: crowns a day given to group. support_without_work: crowns a day for those without work.
- wage: percent of today's pay, for job or for all ("none"). Double is 200, half is 50.
- free_food, control_press, free_press. end_rank_customs: birth rank no longer counts when people are hired.
Never list the same change twice. Money measures need a number in the rule, or an obvious one such as 0 for "abolish tax".`;

const the = (g: string) => g === 'everyone' ? 'everyone' : g === 'woman' ? 'women' : g === 'man' ? 'men' : FAITHS.some(f => f.name === g) ? (g === 'no faith' ? 'people of no faith' : `followers of the ${g}`) : PEOPLES.some(f => f.name === g) ? `${g} people` : `the ${g}`;
const PLACE: Record<string, string> = { home: 'homes', work: 'the Works', market: 'the market', square: 'the square', tavern: 'the tavern', hall: 'the town hall', farm: 'the farm', school: 'the school', court: 'the court', temple: 'the temple', clinic: 'the clinic' };
const up = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A measure in plain words, or nothing if it makes no sense. */
export function inWords(m: Measure): string | undefined {
  const faith = FAITHS.some(f => f.name === m.group), who = the(m.group), a = Math.round(m.amount);
  switch (m.kind) {
    case 'forbid_faith': return faith ? (m.group === 'no faith' ? 'Everyone must have a religion' : `The ${m.group} is forbidden`) : undefined;
    case 'only_faith': return faith ? (m.group === 'no faith' ? 'All religion is forbidden' : `Every religion except the ${m.group} is forbidden`) : undefined;
    case 'bar_from_work': return m.job === 'none' ? `${up(who)} may not work` : `${up(who)} may not work as ${tradeOf(m.job as Job)}`;
    case 'bar_from_place': return m.place === 'none' || m.place === 'home' ? undefined : `${up(who)} may not enter ${PLACE[m.place]}`;
    case 'close_place': return m.place === 'none' || m.place === 'home' ? undefined : `${up(PLACE[m.place]!)} is closed${m.when === 'from_noon' ? ' from noon' : m.when === 'evening' ? ' in the evening' : ''}`;
    case 'forbid_job': return m.job === 'none' ? undefined : `Nobody may work as ${tradeOf(m.job as Job)}`;
    case 'tax': return a >= 0 && a <= 100 ? `Tax on pay is ${a}%${m.group === 'everyone' ? '' : ' for ' + who}` : undefined;
    case 'daily_money': return a > 0 ? `${up(who)} ${m.group === 'everyone' ? 'gets' : 'get'} ${a} crowns a day` : undefined;
    case 'support_without_work': return a >= 0 ? `People without work get ${a} crowns a day` : undefined;
    case 'wage': return a >= 0 && a !== 100 ? `Pay is ${a}% of what it was${m.job === 'none' ? '' : ' for the job of ' + tradeOf(m.job as Job)}` : undefined;
    case 'free_food': return 'Food is free, and the treasury pays';
    case 'control_press': return 'The ruler’s office controls the newspaper';
    case 'free_press': return 'The newspaper is free to print what it likes';
    case 'end_rank_customs': return 'Birth rank no longer counts when people are hired';
  }
}
export type Spot = Exclude<Place, 'jail'>;
