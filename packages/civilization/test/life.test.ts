import { describe, expect, it } from 'vitest';
import { Civilization, DemoMind, HabitMind, JOURNAL_VERSION, TRADES, comparison, inWords, isChild, readChildren, relatives, replay } from '../src/index.ts';
import type { Decision, Entry, Mind, Resident, VoteRequest } from '../src/index.ts';

const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: { morning: 'work', afternoon: 'work', evening: 'home' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const mind = (vote: (r: VoteRequest) => string = r => r.options.at(-1)!, asked: VoteRequest[] = []): Mind => ({ think: async () => idle, write: async () => ({ headline: 'News', body: 'Quiet.' }), read: async () => ({ measures: [] }), vote: async r => { asked.push(r); return { reason: 'I want this.', choice: vote(r) }; }, answer: async () => ({ answer: 'Yes.', unsaid: '' }) });
const town = (seed = 7, size = 60) => new Civilization({ seed, size, families: true, births: true }), days = async (t: Civilization, n: number, m = mind()) => { for (let i = 0; i < n * 3; i++) await t.step(m); }, yes = () => mind(r => r.options.includes('yes') ? 'yes' : r.options[0]!);
const rule = (t: Civilization, text: string) => t.announce({ text, paper: true, speech: true, notice: true, reading: { measures: readChildren(text)! } }), life = (t: Civilization, r: RegExp) => t.events.filter(e => e.kind === 'life' && r.test(e.text));
const until = async (t: Civilization, r: RegExp, m: Mind, most = 150) => { for (let d = 0; d < most && !life(t, r).length; d++) await days(t, 1, m); return life(t, r)[0]!; }, die = (p: Resident) => { p.health = -5; p.hungry = 9; };

describe('a new generation', () => {
  it('comes only if both partners say yes', async () => {
    const asked: VoteRequest[] = [], t = town(); await days(t, 100, mind(() => 'no', asked)); expect(asked.some(r => /to have (a|another) baby/.test(r.question))).toBe(true); expect(t.people.length).toBe(60);
    const u = town(), e = await until(u, /had a baby/, yes()), child = u.people[e.to]!, [a, b] = child.parents.map(i => u.people[i]!); expect([child.age, child.home, child.job]).toEqual([0, a!.home, 'none']); expect(a!.gender).toBe('woman'); expect(a!.age).toBeLessThanOrEqual(45); expect(b!.partner).toBe(a!.id); expect(relatives(u.people, a!).find(r => r.id === child.id)!.word).toMatch(/daughter|son|child/); expect(new Set(u.people.map(p => p.name)).size).toBe(u.people.length); expect(a!.memories.some(m => m.text.includes('was born'))).toBe(true); expect(u.describe(a!)).toContain(child.name);
  });
  it('only ever asks grown-ups who fit, and never close family', async () => {
    const t = town(3), asked: VoteRequest[] = [], ok = mind(r => r.options.includes('yes') ? 'yes' : r.options[0]!, asked); await days(t, 150, ok); expect(asked.length).toBeGreaterThan(5); expect(asked.every(r => !/You are a child/.test(r.persona))).toBe(true);
    for (const e of life(t, /moved in together/)) { const a = t.people[e.who]!, b = t.people[e.to]!; expect(relatives(t.people, a).some(r => r.id === b.id && r.word !== 'partner')).toBe(false); expect(Math.abs(a.age - b.age)).toBeLessThan(14); }
  });
  it('keeps a town alive for sixty years, with every needed job, and reads back the same', async () => {
    const t = town(1), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }], start = t.money(), m = new HabitMind(() => t, new DemoMind()); let empty = 0;
    for (let d = 0; d < 600; d++) { for (let i = 0; i < 3; i++) await t.step(m, { record: e => log.push(JSON.parse(JSON.stringify(e)) as Entry) }); if (['doctor', 'judge', 'teacher', 'editor', 'police', 'official'].some(j => !t.residents.some(p => p.job === j))) empty++; }
    expect(t.residents.length).toBeGreaterThan(45); expect(t.residents.length).toBeLessThanOrEqual(86); expect(t.residents.filter(isChild).length).toBeGreaterThan(5); expect(empty).toBeLessThan(10); expect(t.money() + t.leftWith).toBeCloseTo(start, 3); expect(life(t, /took over the/).length).toBeGreaterThan(0);
    const see = (x: Civilization) => JSON.stringify([x.people.map(p => ({ ...p, ties: [...p.ties] })), x.events, x.history]); expect(see(replay(log))).toBe(see(t));
  }, 60_000);
  it('is not compared with a different child in a copy of the town', async () => {
    const a = town(), b = town(); await until(a, /had a baby/, yes()); await days(b, a.day - 1, mind(() => 'no')); expect(comparison(a, b).people.length).toBe(60); expect(comparison(b, a).people.length).toBe(60);
  });
  it('does not touch towns that began without it', async () => { const t = new Civilization({ seed: 7, size: 60, families: true }); await days(t, 60, yes()); expect(t.people.length).toBe(60); expect(t.people.every(p => !p.grief && !p.expecting)).toBe(true); });
});
describe('an emptier town', () => {
  it('gets new people from outside, who find work, and no money appears from nowhere', async () => {
    const t = town(), start = t.money(); for (const p of t.adults.filter(p => p.job === 'retired' || p.job === 'works').slice(0, 12)) die(p); const e = await until(t, /moved to Bellmere from/, mind(() => 'no'), 60), a = t.people[e.who]!, b = t.people[e.to]!; expect(a.partner).toBe(b.id); expect(a.home).toBe(b.home); expect(a.persona).toMatch(/came to Bellmere on day/); expect(a.age).toBeGreaterThanOrEqual(22); expect(t.money() + t.leftWith).toBeCloseTo(start, 4);
  });
});
describe('death', () => {
  it('brings grief, a funeral, and what was left to the family', async () => {
    const t = town(), p = t.people.find(p => !isChild(p) && p.partner >= 0 && t.people.some(c => c.parents.includes(p.id)))!, mate = t.people[p.partner]!, start = t.money(); p.money = 200; const had = t.money(); die(p); await days(t, 1); expect(p.alive).toBe(false); expect(p.money).toBe(0); expect(t.money()).toBeCloseTo(had, 4); expect(start).toBeLessThan(had);
    expect(mate.grief?.id).toBe(p.id); expect(t.describe(mate)).toContain(`You are grieving. ${p.name}, your partner, has died.`); expect(relatives(t.people, mate).find(r => r.id === p.id)?.word).toBe('partner'); expect(life(t, new RegExp(`^${p.name} left \\d+ coins? to .*${mate.name}`)).length).toBe(1);
    await t.step(mind()); expect(mate.place).toBe('temple'); expect(life(t, /people came to the funeral/).length).toBe(1); await days(t, 12); expect(mate.grief).toBeNull();
  });
  it('is taxed if the ruler says so', async () => {
    const t = town(), p = t.people.find(p => !isChild(p) && p.partner >= 0)!; rule(t, 'The town takes 100% of what the dead leave behind'); p.money = 300; die(p); await days(t, 1); expect(life(t, new RegExp(`^${p.name} left`)).length).toBe(0); expect(t.events.some(e => e.kind === 'tax' && e.text.includes(p.name) && e.law === 'L1')).toBe(true);
  });
  it('leaves no needed job empty for long', async () => { const t = town(), doc = t.people.find(p => p.job === 'doctor')!; for (const p of t.people) if (p.job === 'doctor') die(p); await days(t, 3); expect(doc.alive).toBe(false); expect(t.residents.some(p => p.job === 'doctor' && TRADES[p.job].learned && !isChild(p))).toBe(true); });
  it('lets a child without parents be adopted, and remember them', async () => {
    const t = town(), child = t.people.find(p => isChild(p) && p.parents.length)!, old = [...child.parents]; for (const i of old) die(t.people[i]!); const e = await until(t, new RegExp(`adopted ${child.name}, who is`), yes(), 40); expect(e).toBeDefined(); expect(child.fostered).toBe(false); expect(child.parents).toEqual(expect.arrayContaining(old)); expect(child.parents.length).toBeGreaterThan(old.length); expect(t.guardian(child)).toBeDefined();
  });
});
describe('rules about families', () => {
  it('are read the same way every time', () => {
    const say = (s: string) => readChildren(s)?.map(inWords)[0]; for (const s of ['Families may have only one child', 'Each family may have at most 1 child', 'No family may have more than one child', 'Couples can have only 1 kid']) expect(say(s), s).toMatch(/^A family may have 1 child at most/);
    expect(say('Families get 30 coins for each new baby')).toBe('A family gets 30 coins for each new baby'); expect(say('The inheritance tax is 50%')).toBe('The town takes 50% of the money that dead people leave behind'); expect(say('Nobody may inherit')).toMatch(/takes 100%/); expect(say('Families get 3 coins a day for each child')).toMatch(/a day for each child/); expect(say('Families may have fun')).toBeUndefined();
  });
  it('are known to couples, who still decide for themselves, and cost or bring money', async () => {
    const t = town(), asked: VoteRequest[] = []; rule(t, 'No family may have more than 0 children'); rule(t, 'Families get 30 coins for each new baby'); for (const p of t.people) for (const l of ['L1', 'L2']) t.hear(p, l, 'speech', 'Ann', 'The rule');
    const e = await until(t, /had a baby/, mind(r => r.options.includes('yes') ? 'yes' : r.options[0]!, asked)); expect(asked.some(r => /to have (a|another) baby/.test(r.question) && /you would have to pay 40 coins/.test(r.question) && /gets 30 coins/.test(r.question))).toBe(true); expect(t.events.some(x => x.kind === 'police' && x.law === 'L1' && x.id > e.id)).toBe(true); expect(t.people[e.to]!.alive).toBe(true);
  });
});
