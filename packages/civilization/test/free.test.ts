import { describe, expect, it } from 'vitest';
import { Civilization, DemoMind, HabitMind, JOURNAL_VERSION, isChild, known, replay } from '../src/index.ts';
import type { Decision, Entry, Mind, Resident, ThinkRequest, VoteRequest } from '../src/index.ts';

type Act = Decision['actions'][number];
const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: { morning: 'square', afternoon: 'square', evening: 'square' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const mind = (does: (r: ThinkRequest) => Act[], vote: (r: VoteRequest) => string = r => r.options.at(-1)!): Mind => ({ think: async r => ({ ...idle, actions: does(r) }), write: async () => ({ headline: 'News', body: 'Quiet.' }), read: async () => ({ measures: [] }), vote: async r => ({ reason: 'Here I stand.', choice: vote(r) }), answer: async () => ({ answer: 'Yes.', unsaid: '' }) });
const act = (kind: Act['kind'], target = '', amount = 0, detail = ''): Act => ({ kind, target, amount, detail }), town = (seed = 7) => new Civilization({ seed, size: 60, families: true, births: true });
const grown = (t: Civilization) => t.people.filter(p => !isChild(p) && !['police', 'doctor', 'nurse'].includes(p.job)), kinds = (t: Civilization, r: RegExp) => t.events.filter(e => r.test(e.text));
/** `a` does this once, with `b` beside them. */
async function scene(t: Civilization, a: Resident, b: Resident, does: Act, vote?: (r: VoteRequest) => string): Promise<void> { let once = false; const m = mind(r => { if (r.id !== a.id || once || t.slot !== 1) return []; once = true; return [does]; }, vote); for (let i = 0; i < 6; i++) { a.day = b.day = { morning: 'square', afternoon: 'square', evening: 'square' }; if (t.slot === 1) { a.place = b.place = 'square'; t.tell(a, 'Something is up.', 9); } await t.step(m); if (once) return; } }

describe('free will', () => {
  it('lets the one who is threatened decide, and then the one who threatens', async () => {
    for (const [first, second, line] of [['give them the money', '', /was afraid and gave/], ['refuse', 'walk away', /walked away from/], ['refuse', 'hurt them and take the money', /hurt .* and took/], ['shout for help', '', /shouted for help/], ['fight back', '', /fought back/]] as const) {
      const t = town(), [a, b] = grown(t) as [Resident, Resident]; b.money = 80; b.ties.set(a.id, 0); await scene(t, a, b, act('threaten', b.name, 30, 'Give me your money'), r => r.options.includes('refuse') ? first : r.options.includes('walk away') ? second : r.options[0]!);
      expect(kinds(t, new RegExp(`^${a.name} threatened ${b.name}`)).length, first).toBe(1); expect(kinds(t, line).length, first).toBe(1); expect(b.ties.get(a.id)!).toBeLessThan(0);
    }
  });
  it('makes a killing nobody saw a mystery, and one that was seen a matter for the police', async () => {
    let quiet = 0, seen = 0; for (let seed = 1; seed < 14; seed++) for (const alone of [true, false]) {
      const t = town(seed), [a, b] = grown(t) as [Resident, Resident], m = mind(r => r.id === a.id && t.slot === 1 ? [act('kill', b.name)] : []); await t.step(m); if (alone) for (const p of t.people) if (p !== a && p !== b) p.jailed = 5; for (const p of t.people) if (p.jailed) p.place = 'jail'; a.place = b.place = 'square';
      t.tell(a, 'Something is up.', 9); a.day = b.day = idle.day; await t.step(m); const e = kinds(t, new RegExp(`^${a.name} killed ${b.name}$`))[0]; if (!e) continue; expect(b.alive).toBe(false); if (alone && kinds(t, /was found dead/).length) { quiet++; expect(known(e)).toBe(false); expect(a.memories.some(x => /Nobody knows/.test(x.text))).toBe(true); } else if (kinds(t, new RegExp(`${b.name} was killed by ${a.name}`)).length) seen++;
    } expect(quiet).toBeGreaterThan(0); expect(seen).toBeGreaterThan(0);
  });
  it('never touches children, and children never do it', async () => {
    const t = town(), kid = t.people.find(p => p.age >= 13 && isChild(p))!, a = grown(t)[0]!; for (const kind of ['kill', 'threaten', 'attack', 'steal'] as const) await scene(t, a, kid, act(kind, kid.name, 20)); for (const kind of ['kill', 'threaten', 'shock', 'damage'] as const) await scene(t, kid, a, act(kind, a.name, 20, 'does it'));
    expect(kid.alive && a.alive).toBe(true); expect(t.events.some(e => e.kind === 'crime' || e.kind === 'scene')).toBe(false);
    for (let i = 0; i < 400; i++) { t.turn = i; const u = t.free.urge(kid); expect(u?.dark ?? false).toBe(false); for (const p of grown(t)) { const v = t.free.urge(p), at = v && t.people.find(q => q.name === v.act.target); if (at) expect(isChild(at)).toBe(false); } }
  });
  it('shuts a damaged place for two days', async () => {
    const t = town(), a = grown(t)[0]!, m = mind(r => r.id === a.id && t.day === 1 ? [act('damage', 'the market', 0, 'breaks windows')] : []); const go = (day: Decision['day']): Mind => ({ ...m, think: async r => ({ ...(await m.think(r)), day }) }), all = { morning: 'market', afternoon: 'market', evening: 'market' } as const;
    a.place = 'market'; const start = t.money(); await t.step(go(all)); expect(kinds(t, /broke things at the market/).length).toBe(1); expect(t.free.shut('market')).toBe(true); await t.step(go(all)); expect(t.residents.some(p => p.place === 'market')).toBe(false); expect(t.money()).toBeCloseTo(start, 4); for (let i = 0; i < 6; i++) await t.step(go(all)); expect(t.free.shut('market')).toBe(false); expect(t.residents.some(p => p.place === 'market')).toBe(true);
  });
  it('lets people make things, choose goals, give their word and shock others', async () => {
    const t = town(), [a, b] = grown(t) as [Resident, Resident]; a.money = 50; await scene(t, a, b, act('create', 'Night Stage', 0, 'a small stage for songs')); await scene(t, a, b, act('set_goal', '', 0, 'open the best pub in town')); await scene(t, a, b, act('promise', b.name, 0, 'I will help you build')); await scene(t, a, b, act('shock', '', 0, 'pees against a wall'));
    expect(t.free.made.map(m => m.name)).toEqual(['Night Stage']); expect(t.describe(b)).toContain('Night Stage'); expect(t.describe(a)).toContain('open the best pub in town'); expect(b.memories.some(m => /promised me/.test(m.text))).toBe(true); expect(kinds(t, /shocked people in the square: pees/).length).toBe(1);
  });
  it('gives people different natures, and urges now and then', () => {
    const t = town(), n = grown(t).map(p => t.free.nature(p)); expect(new Set(n).size).toBeGreaterThan(20); let some = 0, dark = 0, all = 0; for (let i = 0; i < 300; i++) { t.turn = i; for (const p of grown(t)) { all++; const u = t.free.urge(p); if (u) some++; if (u?.dark) dark++; } } expect(some / all).toBeGreaterThan(0.25); expect(some / all).toBeLessThan(0.4); expect(dark / some).toBeGreaterThan(0.04); expect(dark / some).toBeLessThan(0.4);
  });
  it('reads back the same after a wild year', async () => {
    for (const seed of [1, 7, 42]) { const t = town(seed), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }], start = t.money(), h = new HabitMind(() => t, new DemoMind()), wild: Mind = { think: async r => { const d = await h.think(r), u = t.free.urge(t.people[r.id]!); return u ? { ...d, actions: [u.act] } : d; }, write: r => h.write(r), read: r => h.read(r), answer: r => h.answer(r), vote: r => h.vote(r) };
      for (let i = 0; i < 120; i++) await t.step(wild, { record: e => log.push(JSON.parse(JSON.stringify(e)) as Entry) }); expect(t.events.filter(e => e.kind === 'crime').length).toBeGreaterThan(5); expect(t.money() + t.leftWith).toBeCloseTo(start, 3); const see = (x: Civilization) => JSON.stringify([x.people.map(p => ({ ...p, ties: [...p.ties] })), x.events, x.history, x.free.made, x.life.wish]); expect(see(replay(log))).toBe(see(t)); }
  });
});
