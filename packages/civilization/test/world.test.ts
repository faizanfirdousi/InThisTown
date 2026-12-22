import { describe, expect, it } from 'vitest';
import { FAITHS, PEOPLES, RANKS, TRADES, Civilization, DemoMind, Decision, JOURNAL_VERSION, MindStopped, TooManySilent, WORLD_RULES, lifeOf, mistaken, records, replay, stories, trace, watch } from '../src/index.ts';
import { developments, groupOf, known, outlook, readFaiths, simplify } from '../src/index.ts';
import type { Announcement, CaseRuling, Entry, Form, Measure, Mind, Reading, Ruling, ThinkRequest, VoteRequest } from '../src/index.ts';

const decree = { text: 'Everyone must sing in the square at dawn.', paper: false, speech: false, notice: false };
const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: { morning: 'home', afternoon: 'home', evening: 'home' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const mind = (f: (r: ThinkRequest) => Partial<Decision> = () => ({})): Mind => ({ think: async r => ({ ...idle, ...f(r) }), write: async r => ({ headline: 'News', body: r.task.includes('sing') ? 'We are to sing.' : 'Quiet.' }), read: async () => ({ measures: [] }), vote: async r => ({ reason: 'Because.', choice: r.options.at(-1)! }), answer: async () => ({ answer: 'Yes.', unsaid: '' }) });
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
    const out: Mind = { think: async () => { throw new MindStopped('no money left'); }, write: async () => { throw new MindStopped('no money left'); }, read: async () => ({ measures: [] }), vote: async r => ({ reason: 'Because.', choice: r.options.at(-1)! }), answer: async () => ({ answer: 'Yes.', unsaid: '' }) }, u = new Civilization({ seed: 3, size: 40 });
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
    const { t, before } = await ruled({ kind: "only_faith", group: "Christianity" }), clerics = t.people.filter(p => before[p.id] === 'cleric'), faiths = t.people.map(p => p.faith);
    for (const p of clerics) expect(p.job).toBe(p.faith === 'Christianity' ? 'cleric' : 'none'); const river = t.residents.find(p => p.faith === 'Islam')!; expect(t.describe(river)).toMatch(/Islam, which the ruler has forbidden/); const lantern = t.residents.find(p => p.faith === 'Christianity' && p.heard.length)!; expect(t.describe(lantern)).toMatch(/Christianity, which is still allowed/);
    undo(t); expect(t.people.map(p => p.job)).toEqual(before); expect(t.people.map(p => p.faith)).toEqual(faiths); expect(t.laws[0]!.ended).toBe(1);
  });
  it('every kind of measure is gone without a trace once the rule is taken back', async () => {
    for (const o of [{ kind: 'bar_from_work', group: 'woman' }, { kind: 'forbid_job', job: 'teacher' }, { kind: 'close_place', place: 'market' }, { kind: 'tax', amount: 60 }, { kind: 'free_food' }, { kind: 'control_press' }, { kind: 'support_without_work', amount: 9 }, { kind: 'bar_from_place', group: 'Valley people', place: 'farm' }] as Partial<Measure>[]) {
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

describe('the record of what led to what', () => {
  const act = (kind: 'arrest' | 'hide_faith' | 'give', target: string, detail = '', amount = 2) => ({ actions: [{ kind, target, amount, detail }] });
  const banned = async () => { const t = new Civilization({ seed: 7, size: 60 }), clerk: Mind = { ...mind(), read: async () => ({ measures: [{ kind: 'only_faith', group: 'Christianity', place: 'none', job: 'none', amount: 0, when: 'always' }] }) }; t.announce({ ...decree, text: 'One religion only.', notice: true, speech: true }); await t.step(clerk); return { t, clerk }; };
  it('follows a rule to who lost by it, and back again', async () => {
    const { t } = await banned(), rule = trace(t, t.events.find(e => e.kind === 'decree')!.id)!, lost = t.people.filter(p => p.lost).map(p => p.id);
    expect(lost.length).toBeGreaterThan(0); expect(rule.hurt.sort()).toEqual(lost.sort()); expect(rule.gained).toEqual([]); expect(rule.after.some(e => e.kind === 'speech')).toBe(true);
    const job = t.events.find(e => e.kind === 'life')!, back = trace(t, job.id)!; expect(back.before[0]!.kind).toBe('decree'); expect(back.law?.id).toBe('L1');
  });
  it('doesn’t call it the rule’s doing when someone merely acts after hearing of it', async () => {
    const t = new Civilization({ seed: 7, size: 60 }), [a, b] = t.residents.filter(p => p.job === 'works'); t.announce({ ...decree, notice: true, speech: true }); await t.step(mind(r => r.id === a!.id ? act('give', b!.name, 'lunch') : {}));
    const rule = trace(t, t.events.find(e => e.kind === 'decree')!.id)!; expect(t.events.some(e => e.kind === 'deed')).toBe(true); expect(rule.gained).toEqual([]);
  });
  it('an arrest is part of both lives, and names what the officer had just heard about that person', async () => {
    const t = new Civilization({ seed: 7, size: 60 }), cop = t.residents.find(p => p.job === 'police')!, x = t.residents.find(p => p.job === 'works')!;
    await t.step(mind(r => r.id === x.id ? { say: [{ to: cop.name, words: 'I took the bread' }] } : {})); await t.step(mind(r => r.id === cop.id ? act('arrest', x.name, 'theft', 3) : {}));
    const e = t.events.find(e => e.kind === 'police')!; expect(t.events[e.because]!.who).toBe(x.id); expect(e.why).toMatch(/bread/); expect(lifeOf(t, x.id)).toContain(e); expect(lifeOf(t, cop.id)).toContain(e); expect(trace(t, e.id)!.hurt).toEqual([x.id]); expect(watch(t).some(w => w.id === x.id)).toBe(true);
  });
  it('knows what people have wrong', async () => {
    const { t } = await banned(), p = t.people.find(x => x.heard.length && x.job !== 'police' && x.job !== 'official' && x.job !== 'judge')!; t.announce({ ...decree, repeals: 'L1' }); expect(mistaken(t, p)[0]).toMatch(/still counts/); t.announce({ ...decree, repeals: 'L1' });
  });
  it('makes short stories out of a busy town, always with a title, and links only backwards in time', async () => {
    const t = new Civilization({ seed: 7, size: 60, focus: 12 }), m = new DemoMind(); t.announce({ ...decree, paper: true, speech: true, notice: true }); for (let i = 0; i < 24; i++) await t.step(m);
    const s = stories(t); expect(s.length).toBe(12); for (const x of s) { expect(x.title.length).toBeGreaterThan(5); expect(x.people.length).toBeLessThanOrEqual(4); expect(x.moments.length).toBeGreaterThan(0); } expect(new Set(s.map(x => x.id)).size).toBe(12);
    for (const e of t.events) { expect(e.because).toBeLessThan(e.id); trace(t, e.id); } expect(trace(t, 1e6)).toBeNull(); expect(records(t).length).toBeLessThan(9000);
  });
});

it('the shared instructions suggest no reaction to any policy', () => {
  expect(WORLD_RULES).toMatch(/No reaction is expected of you/); expect(WORLD_RULES).not.toMatch(/democra|socialis|communis|capitalis|dictator/i);
  expect(Decision.safeParse(idle).success).toBe(true);
});

describe('how the town is governed', () => {
  const quiet = { text: 'x', paper: false, speech: false, notice: false }, voter = (f: (r: VoteRequest) => string): Mind => ({ ...mind(), vote: async r => ({ reason: 'My reasons.', choice: f(r) }) });
  const fresh = (form: Partial<Form>) => { const t = new Civilization({ seed: 4, size: 60 }), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }]; const say = (a: Announcement) => { t.announce(a); log.push({ type: 'announce', announcement: a }); }, rule = (r: Ruling) => { t.rule(r); log.push(r); }; if (Object.keys(form).length) say({ ...quiet, text: 'A new order.', form }); return { t, log, say, rule, step: (m: Mind) => t.step(m, { record: e => { log.push(e); } }) }; };
  const same = (log: Entry[], t: Civilization) => { const pic = (x: Civilization) => JSON.stringify([x.day, x.slot, x.events, x.laws, x.seats, x.form, x.papers, x.treasury, x.works, x.people.map(p => [p.job, p.money, p.jailed, p.place, p.heard, p.inbox])]); expect(pic(replay(JSON.parse(JSON.stringify(log)) as Entry[]))).toBe(pic(t)); };

  it('a council can block a rule, the ruler can overrule it, and nothing changes before that', async () => {
    const g = fresh({ rule: 'council' }), { t } = g; expect(t.seats.length).toBe(3);
    g.say({ ...quiet, text: 'Double tax.', settings: { tax: 80 } }); const law = t.laws[1]!; expect(law.state).toBe('voting'); expect(t.settings.tax).not.toBe(80);
    await g.step(voter(() => 'block')); expect(law.state).toBe('blocked'); expect(law.votes.length).toBe(3); expect(t.settings.tax).not.toBe(80); expect(t.events.some(e => /council said no/.test(e.text))).toBe(true);
    g.rule({ type: 'overrule', law: law.id }); expect(law.state).toBe('force'); expect(t.settings.tax).toBe(80); same(g.log, t);
  });
  it('a council that agrees lets a rule through, also when it is asked to give up its power', async () => {
    const g = fresh({ rule: 'council' }), { t } = g; g.say({ ...quiet, repeals: 'L1' }); expect(t.form.rule).toBe('council');
    await g.step(voter(r => r.options[0]!)); expect(t.form.rule).toBe('ruler'); expect(t.seats).toEqual([]); same(g.log, t);
  });
  it('an election fills the council with whoever got most votes, and is held again', async () => {
    const g = fresh({ rule: 'elected' }), { t } = g, names = t.election!.candidates.map(i => t.people[i]!.name), want = names[2]!;
    const m = voter(r => r.options.includes(want) ? want : r.options[0]!); for (let i = 0; i < 4; i++) await g.step(m);
    expect(t.seats.length).toBe(3); expect(t.people[t.seats[0]!]!.name).toBe(want); expect(t.refuse({ type: 'appoint', office: 'council', id: 1, out: -1 })).toMatch(/don’t choose/);
    for (let i = 0; i < 33; i++) await g.step(m); expect(t.events.filter(e => /chose its council/.test(e.text)).length).toBe(2); same(g.log, t);
  }, 30_000);
  it('an independent judge decides on arrests. When the ruler controls the court, only the ruler does', async () => {
    const jailer = (r: ThinkRequest, t: Civilization): Partial<Decision> => t.people[r.id]!.job === 'police' && !t.residents.some(p => p.jailed) ? { actions: [{ kind: 'arrest', target: t.residents.find(p => p.place === t.people[r.id]!.place && p.job !== 'police' && p.job !== 'judge')?.name ?? '', amount: 5, detail: 'singing' }] } : {};
    const a = fresh({}), held = { ...voter(r => r.options.includes('set free') ? 'set free' : r.options[0]!), think: async (r: ThinkRequest) => ({ ...idle, ...jailer(r, a.t) }) }; for (let i = 0; i < 6; i++) await a.step(held);
    expect(a.t.events.some(e => /^Judge .+ set .+ free/.test(e.text))).toBe(true); expect(a.t.refuse({ type: 'appoint', office: 'judge', id: a.t.residents.find(p => p.job === 'works')!.id, out: -1 })).toMatch(/independent/); same(a.log, a.t);
    const b = fresh({ court: 'ruler' }), m = { ...held, think: async (r: ThinkRequest) => ({ ...idle, ...jailer(r, b.t) }) }; for (let i = 0; i < 6 && !b.t.residents.some(p => p.jailed); i++) await b.step(m);
    const p = b.t.residents.find(p => p.jailed)!; expect(p).toBeDefined(); expect(b.t.events.some(e => /^Judge/.test(e.text))).toBe(false); b.rule({ type: 'jail', id: p.id, days: 30 }); expect(p.jailed).toBe(30); b.rule({ type: 'jail', id: p.id, days: 0 }); expect(p.jailed).toBe(0); same(b.log, b.t);
  });
  it('someone can be appointed, and whoever they replace is out of work', () => {
    const g = fresh({ court: 'ruler' }), { t } = g, old = t.residents.find(p => p.job === 'judge')!, next = t.residents.find(p => p.job === 'works')!;
    g.rule({ type: 'appoint', office: 'judge', id: next.id, out: old.id }); expect([next.job, old.job]).toEqual(['judge', 'none']); expect(t.residents.filter(p => p.job === 'judge').length).toBe(1); same(g.log, t);
  });
  it('money is never made or lost, whoever owns the shops, and everyone earns the same when the town does', async () => {
    for (const owners of ['private', 'state', 'shared'] as const) { const g = fresh({ owners, support: 'all', school: 'paid' }), before = total(g.t); for (let i = 0; i < 9; i++) await g.step(mind(() => ({ day: { morning: 'work', afternoon: 'work', evening: 'home' } }))); expect(total(g.t)).toBeCloseTo(before, 4); same(g.log, g.t); }
  });
  it('an official religion empties offices, school can be made compulsory, and both can be undone', () => {
    const g = fresh({ faith: 'Christianity' }), { t } = g; expect(t.residents.filter(p => ['official', 'judge', 'police', 'teacher'].includes(p.job)).every(p => p.faith === 'Christianity')).toBe(true);
    g.say({ ...quiet, form: { school: 'compulsory' } }); expect(t.residents.filter(p => p.age < 24).every(p => p.job === 'student')).toBe(true);
    const jobs = JSON.stringify(new Civilization({ seed: 4, size: 60 }).people.map(p => p.job)); g.say({ ...quiet, repeals: 'L1' }); g.say({ ...quiet, repeals: 'L2' }); expect(JSON.stringify(t.people.map(p => p.job))).toBe(jobs); same(g.log, t);
  });
  it('two papers have different readers, and a controlled press leaves one', async () => {
    const g = fresh({}), { t } = g; for (let i = 0; i < 6; i++) await g.step(mind()); expect(new Set(t.papers.map(p => p.paper))).toEqual(new Set(['post', 'kettle']));
    g.say({ ...quiet, text: 'Sing.', paper: true }); await g.step(mind()); const from = new Set(t.residents.flatMap(p => p.heard.filter(h => h.how === 'paper').map(h => h.from))); expect(from).toEqual(new Set(['the Town News', 'The Free Voice'])); same(g.log, t);
    const n = t.papers.length; g.say({ ...quiet, form: { press: 'controlled' } }); for (let i = 0; i < 6; i++) await g.step(mind()); expect(t.papers.slice(n).every(p => p.paper === 'post')).toBe(true); expect(t.settings.freePress).toBe(false); same(g.log, t);
  });
});

describe('a tax on shops', () => {
  const quiet = { text: 'Shops pay a tenth.', paper: false, speech: false, notice: false }, reading: Reading = { measures: [{ kind: 'shop_tax', group: 'everyone', place: 'none', job: 'none', amount: 30, when: 'always' }] };
  /** Answers by the start of an option, so each test says exactly what people do. */
  const begin = (answers: string[], form: Partial<Form> = {}) => {
    const t = new Civilization({ seed: 7, size: 60 }), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }], say = (a: Announcement) => { t.announce(a); log.push({ type: 'announce', announcement: a }); }, rule = (r: Ruling | CaseRuling) => { const no = t.refuse(r); if (!no) { t.rule(r); log.push(r); } return no; };
    if (Object.keys(form).length) say({ ...quiet, text: 'Order.', form }); const before = total(t); say({ ...quiet, reading });
    const m: Mind = { ...mind(), vote: async r => ({ reason: 'My words.', choice: r.options.find(o => answers.some(a => o.startsWith(a))) ?? r.options[0]! }) };
    return { t, log, say, rule, before, step: () => t.step(m, { record: e => { log.push(e); } }) };
  };
  const same = (log: Entry[], t: Civilization) => { const pic = (x: Civilization) => JSON.stringify([x.day, x.slot, x.events, x.laws, x.treasury, x.works, x.levy.shops, x.levy.cases, x.people.map(p => [p.job, p.money, p.jailed, p.memories, p.inbox])]); expect(pic(replay(JSON.parse(JSON.stringify(log)) as Entry[]))).toBe(pic(t)); };

  it('is collected by an official, handed in and reported', async () => {
    const g = begin(['pay it', 'hand all', 'report exactly']), { t } = g; expect(t.levy.cases.length).toBe(1); expect(t.levy.shops.length).toBeGreaterThan(3); await g.step();
    const c = t.levy.cases[0]!; expect([c.stage, c.did, c.then, c.claim]).toEqual(['done', 'pay', 'hand_in', 'truth']); expect(c.got).toBe(c.owed); expect(t.levy.doubts(c)).toEqual([]); expect(total(t)).toBeCloseTo(g.before, 4);
    expect(t.people[c.by]!.job).toBe('official'); expect(t.describe(t.people[c.owner]!)).toContain('You own the'); for (let i = 0; i < 8; i++) await g.step(); expect(new Set(t.levy.cases.map(c => c.owner)).size).toBeGreaterThan(3); expect(total(t)).toBeCloseTo(g.before, 4); same(g.log, t);
  });
  it('can end in an official’s pocket. The ruler sees that something is wrong, but not what', async () => {
    const g = begin(['pay it', 'keep some', 'write that everything']), { t } = g; await g.step(); const c = t.levy.cases[0]!; expect(c.kept).toBeGreaterThan(0); expect(t.levy.doubts(c)[0]).toMatch(/the town got/);
    const seen = JSON.stringify(developments(t, false)); expect(seen).toContain('looks strange'); expect(seen).not.toMatch(/kept \d/); expect(trace(t, t.events.find(e => /kept \d/.test(e.text))!.id, false)).toBeNull(); expect(t.events.filter(known).some(e => /kept \d/.test(e.text))).toBe(false); same(g.log, t);
  });
  it('can be looked into: someone is sent, takes time, and may cover it up', async () => {
    for (const told of ['tell the ruler', 'cover up']) {
      const g = begin(['pay it', 'keep some', 'write that everything', told, 'tell everything']), { t } = g; await g.step(); const c = t.levy.cases[0]!;
      expect(g.rule({ type: 'check', case: 1, id: c.by })).toMatch(/part of it/); const scout = t.residents.filter(p => p.id !== c.by && p.id !== c.owner).sort((a, b) => b.school - a.school);
      for (const p of scout.slice(0, 4)) { expect(g.rule({ type: 'check', case: 1, id: p.id })).toBeNull(); expect(c.looks.at(-1)!.state).toBe('going'); await g.step(); await g.step(); expect(c.looks.at(-1)!.state).toBe('done'); if (c.looks.at(-1)!.found) break; }
      const l = c.looks.at(-1)!; expect(l.found).toBe(true); expect(l.told).toBe(told === 'cover up' ? 'cover' : 'truth'); expect(t.levy.doubts(c).some(d => /tells a different story/.test(d))).toBe(told !== 'cover up');
      expect(g.rule({ type: 'again', case: 1 })).toBeNull(); await g.step(); expect(c.again).toMatchObject({ state: 'done', truth: true }); expect(g.rule({ type: 'again', case: 1 })).toMatch(/already/); same(g.log, t);
    }
  });
  it('a judge can stop a fine, unless the ruler controls the court. An owner can be let off', async () => {
    const g = begin(['refuse to pay', 'look away', 'report exactly', 'cancel']), { t } = g; await g.step(); const c = t.levy.cases[0]!, owner = t.people[c.owner]!; expect(t.events.some(e => /refused to pay/.test(e.text))).toBe(true);
    expect(g.rule({ type: 'fine', case: 1, id: owner.id, amount: 5 })).toBeNull(); await g.step(); expect(c.fines[0]!.state).toBe('cancelled'); expect(g.rule({ type: 'pardon', case: 1 })).toBeNull(); expect(t.levy.shop(owner.id)!.warned).toBe(0); expect(g.rule({ type: 'leave', case: 1 })).toMatch(/closed/); same(g.log, t);
    const b = begin(['refuse to pay', 'look away'], { court: 'ruler' }); await b.step(); const d = b.t.levy.cases[0]!, had = b.t.people[d.owner]!.money; b.rule({ type: 'fine', case: 1, id: d.owner, amount: 5 }); expect(b.t.people[d.owner]!.money).toBeCloseTo(had - 5, 4); expect(total(b.t)).toBeCloseTo(b.before, 4); same(b.log, b.t);
  });
  it('stops when the rule is taken back, and works with a scripted town for weeks', async () => {
    const g = begin([]), { t } = g; await g.step(); g.say({ ...quiet, repeals: 'L1' }); expect(t.shopTax).toBeNull(); await g.step(); const n = t.levy.cases.length; for (let i = 0; i < 5; i++) await g.step(); expect(t.levy.cases.length).toBe(n);
    const u = new Civilization({ seed: 5, size: 60, focus: 12 }), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: u.config }], a = { ...quiet, text: 'Shops pay a tax of 40%' }, was = total(u); u.announce(a); log.push({ type: 'announce', announcement: a }); const m = new DemoMind();
    for (let i = 0; i < 60; i++) await u.step(m, { record: e => { log.push(e); } }); expect(new Set(u.levy.cases.map(c => c.did)).size).toBeGreaterThan(3); expect(total(u)).toBeCloseTo(was, 3); same(log, u);
  }, 30_000);
  it('the council can stop it before anyone is asked, and the outlook says who does what', async () => {
    const g = begin(['block'], { rule: 'council' }), { t } = g; expect(t.levy.cases.length).toBe(0); expect(outlook(t, ['shop_tax']).approve).toMatch(/council must/); await g.step(); expect(t.laws[1]!.state).toBe('blocked'); expect(t.levy.cases.length).toBe(0);
    g.rule({ type: 'overrule', law: 'L2' }); expect(t.levy.cases.length).toBe(1); same(g.log, t);
  });
  it('people who have gone hungry for days come to the ruler’s attention', () => {
    const t = new Civilization({ seed: 7, size: 60 }); expect(developments(t)).toEqual([]); for (const p of t.residents.slice(0, 4)) p.hungry = 3; expect(developments(t)[0]).toMatchObject({ id: 'hunger', urgent: true }); expect(developments(t)[0]!.title).toContain('3 others');
  });
  it('what an official learns reaches a ruler they are loyal to', () => {
    for (const [opinion, told] of [[6, true], [1, false]] as const) { const t = new Civilization({ seed: 7, size: 60 }), cop = t.residents.find(p => p.job === 'police')!, x = t.residents.find(p => p.job === 'works')!; cop.rulerPrivate = opinion; const e = t.event('faith', `${x.name} secretly prayed`, x); t.tell(cop, `You notice ${x.name} praying.`, 7, e.id); expect(known(e)).toBe(told); }
  });
});

it('an older town gets simple names, and nothing else about it changes', () => {
  const old = [{ type: 'town', version: JOURNAL_VERSION, config: { seed: 7, size: 60 } }, { type: 'mind', id: 1, seen: 0, decision: { ...idle, thought: 'The Ashborn owe me two crowns, says the Kettle.', say: [{ to: 'everyone', words: 'The Lantern is kind.' }], actions: [{ kind: 'give', target: 'Nobody Known', amount: 1, detail: '' }] } }] as Entry[];
  const now = simplify(old), t = replay(now), p = t.people[1]!; expect(p.thought).toBe('The Lowest class owe me two coins, says the Free Voice.'); expect(p.words).toBe('Christianity is kind.'); expect(p.money).toBe(replay(old).people[1]!.money);
  expect(simplify(now)).toBe(now); const fresh = new Civilization({ seed: 3, size: 120 }); expect(simplify([{ type: 'town', version: JOURNAL_VERSION, config: fresh.config }])).toHaveLength(1); expect(fresh.config.plain).toBe(true);
  expect(new Set(fresh.people.map(p => p.name)).size).toBe(120); expect(fresh.people.every(p => p.name.length <= 14)).toBe(true);
});

it('knows the followers of each religion by name, and picks the largest when a rule names none', () => {
  expect(['Muslims', 'a Christian', 'Jewish people', 'jewellers', 'atheists', 'Buddhism'].map(groupOf)).toEqual(['Islam', 'Christianity', 'Judaism', undefined, 'no faith', 'Buddhism']);
  const t = new Civilization({ seed: 7, size: 60 }); expect(new Set(t.people.map(p => p.faith)).size).toBe(7); expect(t.named([{ kind: 'only_faith', group: 'everyone', place: 'none', job: 'none', amount: 0, when: 'always' }])[0]!.group).toBe('Christianity');
  const only = (group: string): Measure => ({ kind: 'only_faith', group, place: 'none', job: 'none', amount: 0, when: 'always' }); expect(t.named([only('Islam'), only('Judaism')]).map(m => m.kind + ' ' + m.group)).toEqual(['forbid_faith Christianity', 'forbid_faith Hinduism', 'forbid_faith Buddhism', 'forbid_faith Sikhism']);
  expect(t.named([only('Islam'), { ...only('Hinduism'), kind: 'forbid_faith' }])).toEqual([only('Islam')]);
});

it('plain rules about religion are read the same way every time, and unusual ones go to the clerk', () => {
  const read = (s: string) => readFaiths(s)?.map(m => `${m.kind} ${m.group}`).join(', ');
  for (const [rule, means] of [['Ban all religion but one', 'only_faith everyone'], ['Every religion except Islam is banned.', 'only_faith Islam'], ['All religion is banned', 'only_faith no faith'], ['Only Islam and Hinduism are allowed', 'only_faith Islam, only_faith Hinduism'], ['Muslims and Jews may pray, but Christianity is not allowed', 'forbid_faith Christianity'], ['Make Sikhism illegal', 'forbid_faith Sikhism'],
    ['Ban Islam but Judaism is allowed', 'forbid_faith Islam'], ['People may follow any religion they like.', ''], ['All religions are allowed', '']] as const) expect(read(rule), rule).toBe(means);
  for (const rule of ['Shops must close at noon', 'Only Muslims are allowed in the market', 'Ban religion from schools', 'Buddhists may not work as teachers', 'Islam is not banned', 'Lift the ban on Islam', 'Is Islam banned?', 'Ban insults against any religion if they hurt people']) expect(readFaiths(rule), rule).toBeUndefined();
});
