/* What a rule changes in the town itself. An AI clerk reads the ruler's words and picks from this list.
   Whether people obey is up to them; these are the parts no single person decides: pay, doors, permits. */
import { z } from 'zod';
import { PLACES } from './mind.ts';
import type { Place } from './mind.ts';
import { FAITHS, PEOPLES, RANKS, TRADES, tradeOf, BELIEVERS } from './society.ts';
import type { Job } from './society.ts';
import { ADULT } from './families.ts';

const names = [...FAITHS, ...PEOPLES, ...RANKS].map(k => k.name), JOBS = Object.keys(TRADES).filter(j => j !== 'none' && j !== 'retired');
export const MEASURES = ['forbid_faith', 'only_faith', 'bar_from_work', 'bar_from_place', 'close_place', 'forbid_job', 'tax', 'shop_tax', 'daily_money', 'support_without_work', 'wage', 'free_food', 'control_press', 'free_press', 'end_rank_customs', 'child_work', 'school_for_children', 'child_limit', 'baby_money', 'inheritance_tax'] as const;
export const Reading = z.object({ measures: z.array(z.object({
  kind: z.enum(MEASURES),
  group: z.enum(['everyone', 'woman', 'man', 'child', ...names] as [string, ...string[]]).describe('Whom it is about. "everyone" if nobody in particular'),
  place: z.enum(['none', ...PLACES]), job: z.enum(['none', ...JOBS] as [string, ...string[]]),
  amount: z.number().describe('Percent for tax and wage (100 is today’s pay), coins a day for money, years of age for child_work, number of children for child_limit, percent for inheritance_tax. Otherwise 0'),
  when: z.enum(['always', 'from_noon', 'evening']),
})) });
export type Reading = z.infer<typeof Reading>;
export type Measure = Reading['measures'][number];

export const CLERK = `For this one task you are not a resident but the town clerk, who writes down what a new rule changes in practice. List only what the words clearly say, usually one or two measures. If the rule only asks people to behave in some way (sing, be polite, not criticise the ruler), the list is empty: people and police deal with that themselves.
- forbid_faith: group is the religion that is banned. "X is not allowed" and "ban X" are this, once for each religion named as banned, even if the rule also says that others may stay. Saying that a religion is allowed is not a measure.
- only_faith: only for rules that ban ALL religions but one, with words such as "only", "except" or "all but". group is the one that stays allowed. "Ban all religions except X" is this. "Ban all religion" is this with group "no faith". If one may stay but it isn't named, use group "everyone". Christians mean Christianity, Muslims mean Islam, Jews mean Judaism, and so on.
- bar_from_work: group may not work. With a job, only that job is closed to them.
- bar_from_place: group may not enter place.
- close_place: place is closed: always, from_noon, or evening. "work" is the factory, "market" is all shops, "tavern" is the pub, "temple" is the prayer house of all religions (churches, mosques and temples).
- forbid_job: job is abolished.
- shop_tax: percent of what shops take in, which officials must go and collect. Any tax on shops, businesses, merchants, traders or the pub is this, not tax.
- tax: percent of pay taken from group. daily_money: coins a day given to group. support_without_work: coins a day for those without work.
- wage: percent of today's pay, for job or for all ("none"). Double is 200, half is 50.
- child_work: amount is the youngest age at which children may do paid work. "Children may not work" is 18. "Children may work from age 12" is 12.
- school_for_children: every child must go to school. Money for families or parents is daily_money with group child.
- child_limit: amount is the most children one family may have. baby_money: amount is the coins a family gets once for each new baby. inheritance_tax: amount is the percent the town takes of the money the dead leave behind. "Nobody may inherit" is 100.
- free_food, control_press, free_press. end_rank_customs: the class people were born into no longer counts for jobs.
Never list the same change twice. Money measures need a number in the rule, or an obvious one such as 0 for "abolish tax".`;

const the = (g: string) => g === 'everyone' ? 'everyone' : g === 'child' ? 'children' : g === 'woman' ? 'women' : g === 'man' ? 'men' : FAITHS.some(f => f.name === g) ? (g === 'no faith' ? 'people of no faith' : BELIEVERS[g]!) : PEOPLES.some(f => f.name === g) ? g : `the ${g.toLowerCase()}`;
const PLACE: Record<string, string> = { home: 'homes', work: 'the factory', market: 'the market', square: 'the square', tavern: 'the pub', hall: 'the town hall', farm: 'the farm', school: 'the school', court: 'the court', temple: 'the prayer house', clinic: 'the clinic' };
const up = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** A measure in plain words, or nothing if it makes no sense. */
export function inWords(m: Measure): string | undefined {
  const faith = FAITHS.some(f => f.name === m.group), who = the(m.group), a = Math.round(m.amount);
  switch (m.kind) {
    case 'forbid_faith': return faith ? (m.group === 'no faith' ? 'Everyone must have a religion' : `${m.group} is forbidden`) : undefined;
    case 'only_faith': return faith ? (m.group === 'no faith' ? 'All religion is forbidden' : `Every religion except ${m.group} is forbidden`) : undefined;
    case 'bar_from_work': return m.job === 'none' ? `${up(who)} may not work` : `${up(who)} may not work as ${tradeOf(m.job as Job)}`;
    case 'bar_from_place': return m.place === 'none' || m.place === 'home' ? undefined : `${up(who)} may not enter ${PLACE[m.place]}`;
    case 'close_place': return m.place === 'none' || m.place === 'home' ? undefined : `${up(PLACE[m.place]!)} is closed${m.when === 'from_noon' ? ' from noon' : m.when === 'evening' ? ' in the evening' : ''}`;
    case 'forbid_job': return m.job === 'none' ? undefined : `Nobody may work as ${tradeOf(m.job as Job)}`;
    case 'tax': return a >= 0 && a <= 100 ? `Tax on pay is ${a}%${m.group === 'everyone' ? '' : ' for ' + who}` : undefined;
    case 'shop_tax': return a >= 0 && a <= 100 ? (a ? `Shops, the pub and the bank pay ${a}% of what they take in` : 'Shops pay no tax') : undefined;
    case 'daily_money': return a > 0 && m.group === 'child' ? `Families get ${a} ${a === 1 ? 'coin' : 'coins'} a day for each child` : a > 0 ? `${up(who)} ${m.group === 'everyone' ? 'gets' : 'get'} ${a} coins a day` : undefined;
    case 'support_without_work': return a >= 0 ? `People without work get ${a} coins a day` : undefined;
    case 'wage': return a >= 0 && a !== 100 ? `Pay is ${a}% of what it was${m.job === 'none' ? '' : ' for the job of ' + tradeOf(m.job as Job)}` : undefined;
    case 'free_food': return 'Food is free, and the town pays';
    case 'control_press': return 'The ruler’s office controls the newspaper';
    case 'free_press': return 'The newspaper is free to print what it likes';
    case 'child_work': return a >= ADULT ? 'Children may not do paid work' : `Children may do paid work from the age of ${Math.max(10, a)}`;
    case 'school_for_children': return 'Every child from 6 to 17 must go to school';
    case 'child_limit': return a >= 0 && a <= 10 ? (a ? `A family may have ${a} ${a === 1 ? 'child' : 'children'} at most. Whoever has more pays 40 coins` : 'Couples may have no children. Whoever does pays 40 coins') : undefined;
    case 'baby_money': return a > 0 ? `A family gets ${a} ${a === 1 ? 'coin' : 'coins'} for each new baby` : undefined;
    case 'inheritance_tax': return a >= 0 && a <= 100 ? (a ? `The town takes ${a}% of the money that dead people leave behind` : 'Families keep all the money that dead people leave behind') : undefined;
    case 'end_rank_customs': return 'The class people were born into no longer counts for jobs';
  }
}
export type Spot = Exclude<Place, 'jail'>;

/** Plain rules that ban or allow whole religions, read without an AI, because a small model mixes these up. Nothing if the
    rule isn't one of them: then it is up to the clerk. */
export function readFaiths(rule: string): Measure[] | undefined {
  const make = (kind: Measure['kind'], groups: string[]): Measure[] => groups.map(group => ({ kind, group, place: 'none', job: 'none', amount: 0, when: 'always' }));
  const real = FAITHS.filter(f => f.name !== 'no faith').map(f => f.name), t = rule.toLowerCase().replace(/[’']/g, '').trim(), named = (s: string) => real.filter(f => new RegExp(`\\b${f}\\b`, 'i').test(s));
  const BAN = /\b(bans?|banned|forbid|forbids|forbidden|illegal|outlaw(ed)?|prohibit(ed)?|abolish(ed)?|not (be )?(allowed|permitted|legal))\b/, FREE = /\b(allowed|legal|permitted)\b/;
  if (!named(t).length && !/\b(religions?|faiths?)\b/.test(t)) return undefined;
  if (/\b(from|in|at|into|work\w*|jobs?|enter|teach\w*|schools?|public|tax\w*|pay|jail\w*|coins?|if|unless|until|criti\w*)\b/.test(t)) return undefined; // about more than whether it may exist
  if (/\b(not|never|no longer|nobody|dont|cannot|cant) (be )?(ban\w*|illegal|forb\w*|prohibit\w*|outlaw\w*)\b|\b(unban|lift|undo|remove|stop|end)\w*\b|\?/.test(t)) return undefined;
  const every = /\b(all|every|any|other)( other)? (religions?|faiths?)\b/, but = /\b(?:but|except(?: for)?|apart from|other than|besides)\b(.*)$/.exec(t);
  if (BAN.test(t) && every.test(t)) {
    if (!but) return named(t).length ? undefined : make('only_faith', ['no faith']);
    const stay = named(but[1]!); return stay.length && !BAN.test(but[1]!.replace(/\b(is|are) (banned|forbidden|illegal|not allowed)\b/, '')) ? make('only_faith', stay) : /\bone\b/.test(but[1]!) ? make('only_faith', ['everyone']) : undefined;
  }
  if (/\bonly\b/.test(t) && FREE.test(t) && !BAN.test(t)) return named(t).length ? make('only_faith', named(t)) : /\bone (religion|faith)\b/.test(t) ? make('only_faith', ['everyone']) : undefined;
  const parts = t.split(/[.;,]|\bbut\b|\bwhile\b/), out = parts.flatMap(p => BAN.test(p) ? named(p) : []); if (out.length) return parts.some(p => BAN.test(p) && FREE.test(p.replace(BAN, ''))) ? undefined : make('forbid_faith', [...new Set(out)]);
  return FREE.test(t) || /\b(may|can) (follow|practi[cs]e)\b/.test(t) ? BAN.test(t) ? undefined : [] : undefined;
}

/** Plain rules about children and families, read the same way every time. Nothing if the rule says more than this. */
export function readChildren(rule: string): Measure[] | undefined {
  const t = rule.toLowerCase().replace(/[’']/g, '').replace(/[.!]+$/, '').replace(/\s+/g, ' ').trim(), CHILD = '(?:all |every |the )?(?:children|child|kids?)', make = (kind: Measure['kind'], amount: number, group: Measure['group'] = 'everyone'): Measure[] => [{ kind, group, place: 'none', job: 'none', amount, when: 'always' }], is = (s: string) => new RegExp(`^(?:${s})$`).exec(t);
  if (is(`${CHILD} (?:may|can|must|should|are) ?not (?:allowed to )?(?:do paid )?work|no child (?:may|can) work|(?:child labou?r|child work) is (?:banned|forbidden|illegal|not allowed)|(?:ban|stop|end) child (?:labou?r|work)`)) return make('child_work', ADULT);
  const from = is(`${CHILD} (?:may|can) (?:do paid )?work (?:from|at) (?:the )?(?:age )?(?:of )?(\\d+)(?: years)?`); if (from) return make('child_work', Number(from[1]));
  if (is(`${CHILD} (?:must|has to|have to) (?:go to|attend) school|(?:school|schooling|education) is (?:mandatory|compulsory|required) for ${CHILD}`)) return make('school_for_children', 0);
  const money = is(`(?:families|parents|every family) (?:will )?gets? (\\d+) coins? (?:a|per|every|each) day (?:for|per) (?:each|every|a)? ?child`) ?? is(`(?:families|parents) (?:will )?get (\\d+) coins? (?:for|per) (?:each|every) child(?: (?:a|per|every|each) day)?`); if (money) return make('daily_money', Number(money[1]), 'child');
  const N = '(no|one|two|three|four|five|\\d+)', num = (s: string) => /^\d+$/.test(s) ? Number(s) : ['no', 'one', 'two', 'three', 'four', 'five'].indexOf(s), WHO = '(?:(?:all |every |each |a |any )?(?:family|families|couples?|parents))';
  const most = is(`${WHO} (?:may|can|must|should) (?:only )?have (?:only |at most |up to |a maximum of |no more than |not more than )?${N} (?:child|children|kids?)(?: at most)?`) ?? is(`(?:no (?:family|couple)|nobody) (?:may|can) have more than ${N} (?:child|children|kids?)`); if (most) return make('child_limit', num(most[1]!));
  const gift = is(`${WHO} (?:will )?gets? (\\d+) coins? (?:for|per) (?:each|every|a)?(?: new)? ?(?:baby|babies|newborn)`); if (gift) return make('baby_money', Number(gift[1]));
  const estate = is('(?:the )?(?:inheritance tax|tax on inheritance) (?:is|of) (\\d+) ?(?:%|percent)') ?? is('the (?:town|ruler) (?:takes|gets) (\\d+) ?(?:%|percent) of (?:the money|what|everything|all) (?:that )?(?:the dead|dead people) leave(?: behind)?'); if (estate) return make('inheritance_tax', Number(estate[1]));
  return is('(?:nobody|no one) (?:may|can) inherit(?: anything| money)?|inheritance is (?:banned|forbidden)|ban inheritance') ? make('inheritance_tax', 100) : undefined;
}
