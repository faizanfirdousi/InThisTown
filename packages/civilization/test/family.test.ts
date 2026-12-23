import { describe, expect, it } from 'vitest';
import { Civilization, DemoMind, HabitMind, JOURNAL_VERSION, inWords, isChild, readChildren, relatives, replay } from '../src/index.ts';
import type { Decision, Entry, Measure, Mind, Resident, ThinkRequest } from '../src/index.ts';

const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: { morning: 'work', afternoon: 'work', evening: 'home' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const mind = (f: (r: ThinkRequest) => Partial<Decision> = () => ({})): Mind => ({ think: async r => ({ ...idle, ...f(r) }), write: async () => ({ headline: 'News', body: 'Quiet.' }), read: async () => ({ measures: [] }), vote: async r => ({ reason: 'Because.', choice: r.options.at(-1)! }), answer: async () => ({ answer: 'Yes.', unsaid: '' }) });
const act = (id: number, ...actions: Decision['actions']) => mind(r => r.id === id ? { actions } : {}), town = (seed = 7, size = 60) => new Civilization({ seed, size, families: true });
const rule = (t: Civilization, text: string) => t.announce({ text, paper: true, speech: true, notice: true, reading: { measures: readChildren(text)! } }), days = async (t: Civilization, n: number, m: Mind = mind()) => { for (let i = 0; i < n * 3; i++) await t.step(m); };
const at = (t: Civilization, p: Resident) => t.people.filter(q => q !== p && q.home === p.home);

describe('families', () => {
  it('are real people who fit together, in towns of every size', () => {
    for (const seed of [1, 2, 3, 7, 42, 99]) for (const size of [10, 30, 60, 120, 300]) {
      const t = town(seed, size), kids = t.people.filter(isChild); expect(t.people.length).toBe(size); expect(new Set(t.people.map(p => p.name)).size).toBe(size); expect(kids.length).toBe(Math.round(size * 0.25));
      for (const p of t.people) { for (const i of p.parents) expect(t.people[i]!.age - p.age, p.name).toBeGreaterThanOrEqual(18); if (p.partner >= 0) { expect(t.people[p.partner]!.partner).toBe(p.id); expect(t.people[p.partner]!.home).toBe(p.home); expect(isChild(p)).toBe(false); } }
      for (const k of kids) { expect(k.parents.some(i => t.people[i]!.home === k.home)).toBe(true); expect(k.persona).not.toMatch(/love|drink/i); }
    }
  });
  it('call each other by the right words', () => {
    const t = town(), child = t.people.find(p => isChild(p) && p.parents.some(i => t.people[i]!.parents.length))!, parent = t.people[child.parents.find(i => t.people[i]!.parents.length)!]!, old = t.people[parent.parents[0]!]!, word = (a: Resident, b: Resident) => relatives(t.people, a).find(r => r.id === b.id)?.word;
    expect(word(child, parent)).toMatch(/mother|father|parent/); expect(word(parent, child)).toMatch(/son|daughter|child/); expect(word(child, old)).toMatch(/^grand/); expect(word(old, child)).toMatch(/^grand/); expect(t.describe(parent)).toContain(child.name);
  });
  it('live for months without anyone going hungry for long, and read back the same', async () => {
    const t = town(42), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }], start = t.money(), m = new HabitMind(() => t, new DemoMind()), keep = (e: Entry) => { log.push(JSON.parse(JSON.stringify(e)) as Entry); };
    const say = (text: string) => { const announcement = { text, paper: true, speech: true, notice: true, reading: { measures: readChildren(text)! } }; t.announce(announcement); keep({ type: 'announce', announcement }); };
    for (let d = 0; d < 90; d++) { if (d === 5) say('Children may work from age 12'); if (d === 30) say('Children must go to school'); if (d === 40) say('Families get 2 coins a day for each child'); for (let i = 0; i < 3; i++) await t.step(m, { record: keep }); }
    expect(t.residents.length).toBeGreaterThan(55); expect(t.money() + t.leftWith).toBeCloseTo(start, 4); expect(t.events.some(e => /turned 18/.test(e.text))).toBe(true); expect(t.events.some(e => /started school/.test(e.text))).toBe(true);
    const see = (x: Civilization) => JSON.stringify([x.people.map(p => ({ ...p, ties: [...p.ties] })), x.events, x.history]); expect(see(replay(log))).toBe(see(t));
  });
  it('take in a child whose parents are in jail, and get them back afterwards', async () => {
    const t = town(), child = t.people.find(p => isChild(p) && at(t, p).filter(q => !isChild(q)).every(q => p.parents.includes(q.id)))!, home = child.home, parents = child.parents.map(i => t.people[i]!);
    for (const p of parents) { p.jailed = 3; p.place = 'jail'; } await days(t, 1); expect(child.home).not.toBe(home); expect(child.fostered).toBe(true); expect(t.guardian(child)).toBeDefined(); await days(t, 4); expect(child.home).toBe(home); expect(child.fostered).toBe(false);
  });
  it('move away together', async () => {
    const t = town(), child = t.people.find(p => isChild(p) && p.parents.length === 1)!, p = t.people[child.parents[0]!]!; await days(t, 2, act(p.id, { kind: 'leave_town', target: '', amount: 0, detail: 'To the city' })); expect([p.here, child.here]).toEqual([false, false]);
  });
});
describe('children', () => {
  it('never think with the AI while they are small, vote, or hold an office', async () => {
    const t = town(), asked = new Set<number>(); t.announce({ text: 'x', paper: true, speech: true, notice: true, form: { rule: 'elected' } }); const m = mind(r => { asked.add(r.id); return {}; }), votes = new Set<string>(); await days(t, 3, { ...m, vote: async r => { votes.add(r.persona); return { reason: '', choice: r.options[0]! }; } });
    expect([...asked].every(i => t.people[i]!.age >= 13)).toBe(true); expect([...asked].some(i => isChild(t.people[i]!))).toBe(true); expect(votes.size).toBeGreaterThan(5); expect([...votes].some(v => /You are a child/.test(v))).toBe(false); expect(t.seats.some(i => isChild(t.people[i]!))).toBe(false); expect(t.refuse({ type: 'appoint', office: 'official', id: t.people.find(isChild)!.id, out: -1 })).toMatch(/child/);
  });
  it('are kept out of violence, couples and jail, whatever anyone tries', async () => {
    const t = town(), teen = t.people.find(p => p.age >= 13 && isChild(p))!, police = t.people.find(p => p.job === 'police')!, other = t.people.find(p => !isChild(p) && p.job !== 'police' && p.partner < 0 && !relatives(t.people, teen).some(r => r.id === p.id))!, health = teen.health; let turn = 0;
    const m = mind(r => { if (r.id === teen.id) return { day: { morning: 'square', afternoon: 'square', evening: 'tavern' }, actions: [{ kind: 'move_in_with', target: other.name, amount: 0, detail: '' }, { kind: 'attack', target: other.name, amount: 0, detail: '' }] }; if (r.id === other.id) return { day: { morning: 'square', afternoon: 'square', evening: 'square' }, actions: [{ kind: turn++ % 2 ? 'attack' : 'move_in_with', target: teen.name, amount: 0, detail: '' }] }; if (r.id === police.id) return { actions: [{ kind: 'arrest', target: teen.name, amount: 9, detail: 'noise' }] }; return {}; });
    for (let i = 0; i < 9; i++) { await t.step(m); expect(teen.place).not.toBe('tavern'); expect(teen.place).not.toBe('jail'); } expect(teen.health).toBeGreaterThanOrEqual(health - 0.01); expect([teen.partner, teen.jailed]).toEqual([-1, 0]); expect(t.events.some(e => e.kind === 'crime')).toBe(false); expect(t.events.some(e => /home to their family/.test(e.text))).toBe(true);
  });
  it('may work or not, as the rules say, and taking a rule back undoes it', async () => {
    const t = town(), teen = t.people.find(p => p.age >= 14 && p.age < 17)!, seek = act(teen.id, { kind: 'seek_work', target: 'farmer', amount: 0, detail: '' }); await days(t, 1, seek); expect(teen.job).toBe('farmer'); expect(t.describe(teen)).toMatch(/You are 1\d, a child/);
    rule(t, 'Children may not work'); expect(teen.job).toBe('student'); await days(t, 1, seek); expect(teen.job).toBe('student'); t.announce({ text: '', paper: false, speech: false, notice: false, repeals: 'L1' }); await days(t, 1, seek); expect(teen.job).toBe('farmer');
    rule(t, 'Children must go to school'); expect(teen.job).toBe('student'); expect(t.mayWork(teen)).toBe(false);
  });
  it('bring money to the family, and leave school when nobody can pay for it', async () => {
    const t = town(), child = t.people.find(p => p.job === 'student' && isChild(p))!, rich = t.guardian(child)!, had = rich.money; rule(t, 'Families get 40 coins a day for each child'); await days(t, 1); expect(child.money).toBe(0); expect(at(t, child).reduce((a, p) => a + p.money, 0)).toBeGreaterThan(had);
    const u = town(3), poor = u.people.find(p => p.job === 'student' && isChild(p))!; u.announce({ text: 'x', paper: false, speech: false, notice: false, form: { school: 'paid' } }); for (const p of u.people) if (p.home === poor.home) p.money = 0; await u.step(mind()); await u.step(mind()); for (const p of u.people) if (p.home === poor.home) p.money = 0; await u.step(mind()); expect(poor.job).toBe('none');
  });
  it('plain rules about them are read the same way every time, and longer ones go to the clerk', () => {
    const say = (s: string) => readChildren(s)?.map(m => inWords(m as Measure)); for (const s of ['Children may not work', 'No child may work.', 'Child labour is banned', 'Ban child labor', 'Kids can not work']) expect(say(s), s).toEqual(['Children may not do paid work']);
    expect(say('Children may work from age 12')).toEqual(['Children may do paid work from the age of 12']); expect(say('All children must go to school')).toEqual(['Every child from 6 to 17 must go to school']); expect(say('School is mandatory for all kids')).toEqual(['Every child from 6 to 17 must go to school']); expect(say('Families get 3 coins a day for each child')).toEqual(['Families get 3 coins a day for each child']);
    for (const s of ['Children may not work on Sundays', 'Children must go to school or pay 5 coins', 'Women may not work', 'Shops pay 20%']) expect(say(s), s).toBeUndefined();
  });
});
