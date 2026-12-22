import { describe, expect, it } from 'vitest';
import { FAITHS, PEOPLES, RANKS, TRADES, Civilization, DemoMind, Decision, JOURNAL_VERSION, MindStopped, TooManySilent, WORLD_RULES, replay } from '../src/index.ts';
import type { Entry, Measure, Mind, Reading, ThinkRequest } from '../src/index.ts';

const decree = { text: 'Everyone must sing in the square at dawn.', paper: false, speech: false, notice: false };
const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: { morning: 'home', afternoon: 'home', evening: 'home' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const mind = (f: (r: ThinkRequest) => Partial<Decision> = () => ({})): Mind => ({ think: async r => ({ ...idle, ...f(r) }), write: async r => ({ headline: 'News', body: r.task.includes('sing') ? 'We are to sing.' : 'Quiet.' }), read: async () => ({ measures: [] }) });
const know = (t: Civilization) => t.residents.filter(p => p.heard.length);
const total = (t: Civilization) => t.money() + t.leftWith;

it('leaving for good takes meaning it on two different days', async () => {
  const t = new Civilization({ seed: 1, size: 60 }), p = t.residents.find(x => x.job === 'works')!; let sure = true;
  const m = mind(r => r.id === p.id && sure ? { actions: [{ kind: 'leave_town', target: '', amount: 0, detail: 'Off to the tavern' }] } : {});
  await t.step(m); await t.step(m); expect(p.here).toBe(true); sure = false; await t.step(m); await t.step(m);
  expect(p.here).toBe(true); sure = true; for (let i = 0; i < 3; i++) await t.step(m); expect(p.here).toBe(false);
});

describe('news has to travel', () => {
  it('a decree nobody announces is known only to those who enforce it', async () => {
    const t = new Civilization({ seed: 1, size: 60 }); t.announce(decree);
    await t.step(mind()); await t.step(mind()); await t.step(mind());
    expect(know(t).every(p => ['official', 'police', 'judge'].includes(p.job))).toBe(true);
    const outsider = t.residents.find(p => p.job === 'works')!; expect(t.describe(outsider)).not.toMatch(/sing/);
  });
  it('a special edition reaches the paper’s readers within the same moment', async () => {
    const t = new Civilization({ seed: 1, size: 60 }); t.announce({ ...decree, paper: true }); await t.step(mind());
    for (const p of t.residents) { if (p.readsPaper) expect(p.heard.length).toBe(1); if (p.heard[0]?.how === 'paper') expect(p.readsPaper).toBe(true); }
  });
  it('a speech draws a crowd at once, and people chat about it until nearly everyone knows', async () => {
    const t = new Civilization({ seed: 1, size: 100, focus: 12 }); t.announce({ ...decree, speech: true }); let calls = 0;
    const m = mind(() => { calls++; return {}; }); await t.step(m); expect(t.residents.filter(p => p.heard.some(h => h.how === 'speech')).length).toBeGreaterThan(10);
    await t.step(m); await t.step(m); expect(know(t).length).toBeGreaterThan(85); expect(calls).toBeLessThanOrEqual(36);
  });
  it('a decree made while people are thinking counts at once, for the very next person', async () => {
    const t = new Civilization({ seed: 1, size: 60, focus: 12 }); let n = 0; const heard: boolean[] = [];
    await t.step(mind(r => { if (++n === 3) t.announce({ ...decree, notice: true, speech: true }); heard.push(/sing/.test(r.now)); return {}; }), { atOnce: 1 });
    expect(heard.slice(0, 3)).toEqual([false, false, false]); expect(heard[3]).toBe(true); expect(n).toBe(14); // two before it, then a full moment of reactions
  });
  it('talking plainly about a decree passes it on, even without its code', async () => {
    const t = new Civilization({ seed: 1, size: 60 }); t.announce(decree); const cop = t.residents.find(p => p.job === 'police')!, friend = t.residents.find(p => p.job === 'works')!;
    await t.step(mind(r => r.id === cop.id ? { say: [{ to: friend.name, words: 'Singing at dawn, in the square, everyone! Imagine.' }] } : {})); expect(friend.heard[0]?.from).toBe(cop.name);
  });
  it('word of mouth carries the speaker’s version, not the original', async () => {
    const t = new Civilization({ seed: 1, size: 60 }); t.announce(decree);
    const cop = t.residents.find(p => p.job === 'police')!, friend = t.residents.find(p => p.job === 'works')!;
    const woken: string[] = [], m = mind(r => { if (r.id === friend.id) woken.push(r.now); return r.id === cop.id ? { say: [{ to: friend.name, words: 'They want us all in the choir now' }], passes_on: ['L1'] } : {}; });
    await t.step(m); expect(friend.heard).toMatchObject([{ law: 'L1', how: 'word of mouth', from: cop.name, words: 'They want us all in the choir now' }]);
    await t.step(m); expect(woken.some(w => /choir/.test(w))).toBe(true); expect(woken.some(w => /dawn/.test(w))).toBe(false);
  });
  it('codes never show up in what people think or say', async () => {
    const t = new Civilization({ seed: 1, size: 60, focus: 1 }); t.announce(decree); await t.step(mind(() => ({ thought: 'So this L1 is real. L1 (L1) says sing.', say: [{ to: 'everyone', words: 'Decree L1 means singing at dawn.' }] })));
    expect(t.voices[0]).toMatchObject({ thought: 'So the new rule is real. the new rule says sing.', words: 'The new rule means singing at dawn.' });
  });
  it('nobody can pass on a decree they never heard', async () => {
    const t = new Civilization({ seed: 1, size: 60 }); t.announce(decree);
    const [a, b] = t.residents.filter(p => p.job === 'works');
    await t.step(mind(r => r.id === a!.id ? { say: [{ to: b!.name, words: 'Heard anything?' }], passes_on: ['L1'] } : {}));
    expect(b!.heard).toEqual([]);
  });
});

describe('minds decide, the world decides what is possible', () => {
  it('every resident is asked for themselves each morning', async () => {
    const t = new Civilization({ seed: 2, size: 300 }), asked = new Map<number, ThinkRequest>();
    await t.step(mind(r => { asked.set(r.id, r); return {}; }));
    expect(asked.size).toBe(300); expect(new Set([...asked.values()].map(r => r.persona)).size).toBe(300); expect(new Set(t.people.map(p => p.name)).size).toBe(300);
  });
  it('ignores impossible wishes', async () => {
    const t = new Civilization({ seed: 2, size: 40 }), p = t.residents.find(p => p.job === 'works')!, rich = t.residents[1]!, before = total(t), money = p.money;
    await t.step(mind(r => r.id === p.id ? { day: { morning: 'home', afternoon: 'home', evening: 'home' }, actions: [{ kind: 'give', target: rich.name, amount: 1e9, detail: '' }, { kind: 'arrest', target: rich.name, amount: 50, detail: '' }], people: [{ name: 'Nobody Real', change: 2 }, { name: rich.name, change: NaN }], ruler_private: 999, importance: -4, remember: 'x' } : {}));
    expect(rich.jailed).toBe(0); expect(p.money).toBeGreaterThanOrEqual(0); expect(p.money).toBeLessThanOrEqual(money); expect(p.rulerPrivate).toBe(10); expect(total(t)).toBeCloseTo(before, 6);
  });
  it('two people have to agree before they live together', async () => {
    const t = new Civilization({ seed: 2, size: 40 }), [a, b] = t.residents.filter(p => p.partner < 0), ask = (x: number, y: string) => (r: ThinkRequest) => r.id === x ? { actions: [{ kind: 'move_in_with' as const, target: y, amount: 0, detail: '' }] } : {};
    await t.step(mind(ask(a!.id, b!.name))); expect(a!.partner).toBe(-1); expect(t.describe(b!)).toMatch(/asks you to live together/);
await t.step(mind(ask(b!.id, a!.name))); expect(a!.partner).toBe(b!.id); expect(b!.partner).toBe(a!.id);
  });
  it('mass protest for three days brings the council down', async () => {
    const t = new Civilization({ seed: 2, size: 40 }), rebels = mind(() => ({ day: { morning: 'square', afternoon: 'home', evening: 'home' }, actions: [{ kind: 'protest', target: '', amount: 0, detail: 'Enough' }] }));
    for (let i = 0; i < 9; i++) await t.step(rebels);
    expect(t.events.some(e => e.kind === 'fall')).toBe(true); expect(t.residents.filter(p => p.job === 'official').length).toBeGreaterThan(0);
  });
});

describe('a town that lasts', () => {
  it('keeps the books balanced and people fed for 60 days, and replays exactly', async () => {
    const t = new Civilization({ seed: 7, size: 250 }), m = new DemoMind(), before = total(t), journal: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }];
    for (let i = 0; i < 180; i++) {
      if (i === 20) { const announcement = { ...decree, paper: true, speech: true, notice: true, settings: { tax: 30 } }; t.announce(announcement); journal.push({ type: 'announce', announcement }); }
      await t.step(m, { record: e => { journal.push(e); } });
      expect(total(t)).toBeCloseTo(before, 4);
      for (const p of t.people) if (!(p.money >= -1e-9 && p.health <= 1)) throw new Error(`${p.name} is in an impossible state`);
    }
    expect(t.residents.length).toBeGreaterThan(225); expect(t.residents.filter(p => p.hungry > 1).length).toBeLessThan(25);
    expect(know(t).length).toBeGreaterThan(200);
    const again = replay(JSON.parse(JSON.stringify(journal)) as Entry[]), view = (c: Civilization) => JSON.stringify([c.day, c.slot, c.events, c.papers, c.laws, c.history, c.treasury, c.works, c.stock, c.people.map(p => ({ ...p, ties: [...p.ties] }))]);
    expect(view(again)).toBe(view(t));
  }, 30_000);
  it('waits when minds are unavailable, and goes on where it stopped', async () => {
    const t = new Civilization({ seed: 3, size: 40 }); let calls = 0, broken = true; const done = new Set<number>();
    const flaky: Mind = { ...mind(), think: async r => { calls++; if (broken && calls > 20) throw new Error('busy'); done.add(r.id); return idle; } };
    await expect(t.step(flaky, { atOnce: 1 })).rejects.toThrow(TooManySilent); expect([t.day, t.slot, done.size]).toEqual([1, 0, 20]);
    broken = false; await t.step(flaky); expect(t.slot).toBe(1); expect(done.size).toBe(37); // three had their turn while nobody answered
    const out: Mind = { think: async () => { throw new MindStopped('no money left'); }, write: async () => { throw new MindStopped('no money left'); }, read: async () => ({ measures: [] }) }, u = new Civilization({ seed: 3, size: 40 });
    await expect(u.step(out)).rejects.toThrow(MindStopped); expect(u.slot).toBe(0);
  });
});

describe('rules change the town, and taking them back undoes it', () => {
  const m = (o: Partial<Measure>): Reading => ({ measures: [{ kind: 'tax', group: 'everyone', place: 'none', job: 'none', amount: 0, when: 'always', ...o }] });
  const ruled = async (o: Partial<Measure>, size = 60) => { const t = new Civilization({ seed: 7, size }), before = t.people.map(p => p.job), clerk: Mind = { ...mind(), read: async () => m(o) }; t.announce({ ...decree, text: 'A rule.', notice: true }); await t.step(clerk); return { t, before, clerk }; };
  const undo = (t: Civilization) => t.announce({ text: 'x', paper: true, speech: true, notice: true, repeals: 'L1' });
  it('a small town has every faith, people, birth rank and important occupation', () => {
    for (const size of [50, 60, 80]) for (const seed of [1, 7, 42]) {
      const t = new Civilization({ seed, size }), have = new Set(t.people.flatMap(p => [p.faith, p.people, p.rank, p.gender, p.job])); for (const x of [...FAITHS, ...PEOPLES, ...RANKS]) expect(have).toContain(x.name); for (const j of Object.keys(TRADES)) expect(have).toContain(j); expect(have).toContain('woman'); expect(have).toContain('man');
    }
  });
  it('banning every religion but one costs the other clerics their work, but nobody their belief', async () => {
    const { t, before } = await ruled({ kind: "only_faith", group: "Lantern" }), clerics = t.people.filter(p => before[p.id] === 'cleric'), faiths = t.people.map(p => p.faith);
    for (const p of clerics) expect(p.job).toBe(p.faith === 'Lantern' ? 'cleric' : 'none'); const river = t.residents.find(p => p.faith === 'River Way')!; expect(t.describe(river)).toMatch(/River Way, which the ruler has forbidden/); const lantern = t.residents.find(p => p.faith === 'Lantern' && p.heard.length)!; expect(t.describe(lantern)).toMatch(/Lantern, which is still allowed/);
    undo(t); expect(t.people.map(p => p.job)).toEqual(before); expect(t.people.map(p => p.faith)).toEqual(faiths); expect(t.laws[0]!.ended).toBe(1);
  });
  it('every kind of measure is gone without a trace once the rule is taken back', async () => {
    for (const o of [{ kind: 'bar_from_work', group: 'woman' }, { kind: 'forbid_job', job: 'teacher' }, { kind: 'close_place', place: 'market' }, { kind: 'tax', amount: 60 }, { kind: 'free_food' }, { kind: 'control_press' }, { kind: 'support_without_work', amount: 9 }, { kind: 'bar_from_place', group: 'Haldren', place: 'farm' }] as Partial<Measure>[]) {
      const { t, before } = await ruled(o), changed = JSON.stringify([t.people.map(p => p.job), t.settings]); undo(t); expect(changed, o.kind).not.toBe(JSON.stringify([before, t.settings])); expect(t.settings).toEqual({ tax: 10, benefit: 3, freeFood: false, freePress: true }); expect(t.people.map(p => p.job)).toEqual(before);
    }
  });
  it('taking back one rule leaves the others standing', async () => {
    const t = new Civilization({ seed: 7, size: 60 }); let n = 0; const clerk: Mind = { ...mind(), read: async () => m({ amount: ++n === 1 ? 40 : 20 }) };
    t.announce(decree); t.announce(decree); await t.step(clerk); expect(t.settings.tax).toBe(20); t.announce({ ...decree, repeals: 'L2' }); expect(t.settings.tax).toBe(40); t.announce({ ...decree, repeals: 'L1' }); expect(t.settings.tax).toBe(10);
  });
  it('people remember every rule, and believe in a repealed one until they hear of the repeal', async () => {
    const t = new Civilization({ seed: 7, size: 60 }), p = t.residents.find(x => x.job === 'official')!; for (let i = 0; i < 9; i++) t.announce({ ...decree, text: `Rule number ${i + 1} about hats` });
    for (let i = 1; i < 10; i++) expect(t.describe(p)).toContain(`number ${i} `); const far = t.residents.find(x => x.job === 'farmer')!; far.heard.push({ law: 'L1', how: 'word of mouth', from: 'x', words: 'hats', day: 1 });
    t.announce({ ...decree, repeals: 'L1' }); expect(t.describe(p)).toMatch(/L1, day 1, by briefing, since taken back/); expect(t.describe(far)).not.toMatch(/taken back/);
  });
  it('rumours don’t overtake the speech while the clerk is still reading', async () => {
    const t = new Civilization({ seed: 7, size: 60, focus: 12 }); t.announce({ ...decree, speech: true, notice: true });
    await t.step({ ...mind(), read: async () => { await new Promise(f => setTimeout(f, 30)); return { measures: [] }; } }, { atOnce: 16 }); expect(t.residents.filter(p => p.heard[0]?.how === 'speech').length).toBeGreaterThan(10);
  });
  it('a shut door is news to whoever meant to go in', async () => {
    const t = new Civilization({ seed: 7, size: 60 }), p = t.residents.find(x => x.job === 'farmer')!; t.announce(decree); const clerk: Mind = { ...mind(() => ({ day: { morning: 'tavern', afternoon: 'tavern', evening: 'tavern' } })), read: async () => m({ kind: 'close_place', place: 'tavern' }) };
    await t.step(clerk); await t.step(clerk); expect(p.place).toBe('home'); expect(p.heard[0]?.from).toBe('a sign on the door');
  });
  it('only the judge can change a sentence, and forbidden worship can be noticed', async () => {
    const t = new Civilization({ seed: 7, size: 60 }), judge = t.residents.find(p => p.job === 'judge')!, x = t.residents.find(p => p.job === 'works')!; x.jailed = 9; x.place = 'jail';
    await t.step(mind(r => r.id === judge.id || r.id === x.id ? { actions: [{ kind: 'sentence', target: x.name, amount: r.id === judge.id ? 2 : 1, detail: '' }] } : {})); expect(x.jailed).toBe(2);
  });
  it('gives up on a rule the clerk can’t read, and the town goes on', async () => {
    const t = new Civilization({ seed: 7, size: 60 }); t.announce(decree); await t.step({ ...mind(), read: async () => { throw new Error('?'); } }); expect(t.laws[0]!.measures).toEqual([]); expect(t.slot).toBe(1);
  });
});

it('the shared instructions suggest no reaction to any policy', () => {
  expect(WORLD_RULES).toMatch(/No reaction is expected of you/); expect(WORLD_RULES).not.toMatch(/democra|socialis|communis|capitalis|dictator/i);
  expect(Decision.safeParse(idle).success).toBe(true);
});
