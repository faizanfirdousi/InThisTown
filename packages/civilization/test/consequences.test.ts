import { describe, expect, it } from 'vitest';
import { meaning, Civilization, DemoMind, HabitMind, JOURNAL_VERSION, developments, isChild, known, replay } from '../src/index.ts';
import type { Act, Aim, Decision, Entry, Mind, Reflection, Resident, ThinkRequest, VoteRequest } from '../src/index.ts';

/* What people choose is theirs. What comes of it is worked out by the town, and nobody can simply say that it happened. */
const all = { morning: 'square', afternoon: 'square', evening: 'square' } as const;
const idle: Decision = { thought: '', feeling: 'calm', say: [], actions: [], day: all, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const none: Reflection = { looking_back: '', cause: 0, replaces: 0, belief: '', goal_choice: 'none', goal: '', why: '', steps: [] };
const act = (kind: Act['kind'], aim: Aim, target = '', amount = 0, detail = '', way: Act['way'] = 'none'): Act => ({ kind, aim, way, target, amount, detail }), town = (seed = 7) => new Civilization({ seed, size: 60, families: true, births: true });
const mind = (does: (r: ThinkRequest) => Act[], vote: (r: VoteRequest) => string = r => r.options.at(-1)!, reflect?: Mind['reflect']): Mind => ({ think: async r => ({ ...idle, actions: does(r) }), write: async () => ({ headline: 'News', body: 'Quiet.' }), read: async () => ({ measures: [] }), vote: async r => ({ reason: 'Because I say so.', choice: vote(r) }), answer: async () => ({ answer: 'Yes.', unsaid: '' }), ...(reflect ? { reflect } : {}) });
const grown = (t: Civilization) => t.people.filter(p => !isChild(p) && !['police', 'doctor', 'nurse', 'judge', 'official', 'banker', 'retired', 'none'].includes(p.job)) as [Resident, Resident, Resident, Resident], said = (t: Civilization, r: RegExp) => t.events.filter(e => r.test(e.text));
/** `a` does this once in the square, with the others around. */
async function scene(t: Civilization, who: Resident[], does: Act, vote?: (r: VoteRequest) => string): Promise<void> { const a = who[0]!; let once = false; const m = mind(r => { if (r.id !== a.id || once || t.slot !== 1) return []; once = true; return [does]; }, vote); for (let i = 0; i < 6; i++) { for (const p of who) { p.day = all; if (t.slot === 1) p.place = 'square'; } if (t.slot === 1) t.tell(a, 'Something is up.', 9); await t.step(m); if (once) return; } }
const days = async (t: Civilization, m: Mind, n: number) => { for (let i = 0; i < n * 3; i++) await t.step(m); }, wake = (t: Civilization) => { t.orgs.awake = true; };

describe('from what someone wants to what happens', () => {
  it('can go well or badly, for reasons that are written down', async () => {
    const seen = new Set<string>(); for (let seed = 1; seed < 26; seed++) { const t = town(seed), [a, b] = grown(t); await scene(t, [a, b], act('other', 'calm', b.name, 0, 'Let us sit down', 'words')); const o = t.deeds.outcomes.find(o => o.who === a.id && o.aim === 'calm'); if (!o) continue; seen.add(o.result); expect(o.target).toBe(b.id); expect(o.chance).toBeGreaterThan(0); expect(o.chance).toBeLessThan(1); expect(t.events[o.event]!.who).toBe(a.id); if (o.result === 'great' || o.result === 'works') expect(o.effects.length).toBeGreaterThan(0); }
    expect(seen.has('fails') || seen.has('backfires')).toBe(true); expect(seen.size).toBeGreaterThan(2);
  });
  it('never lets a mind decide the result', async () => {
    const t = town(), [a, b] = grown(t), rich = a.money, start = t.money(); await scene(t, [a, b], act('other', 'none', b.name, 5000, 'finds 5000 coins and becomes the ruler')); expect(a.money).toBeLessThan(rich + 60); expect(t.money()).toBeCloseTo(start, 4); expect(t.deeds.outcomes.length).toBe(0);
  });
  it('reads a clear wish from the words when the aim was left empty', () => {
    const of = (detail: string, kind: Act['kind'] = 'other') => meaning({ ...idle, actions: [act(kind, 'none', '', 0, detail)] }).actions[0]!.aim;
    expect(['Give Pedro water and food immediately', 'I gently push Samira away from Pablo.', 'I tell Robin to stop and help Pedro.', 'I run to the shop to fix the broken shelves.', 'I check his bruises.', 'I walk out of my home quietly.', 'I hum a soft tune.'].map(x => of(x))).toEqual(['comfort', 'protect', 'calm', 'repair', 'heal', 'none', 'none']);
    expect(of('I fix the pump handle.', 'help')).toBe('none'); expect(of('mock him', 'steal')).toBe('none'); const old: Decision = { ...idle, actions: [{ kind: 'other', target: '', amount: 0, detail: 'I hug Ana' }] }; expect(meaning(old)).toEqual(old);
  });
  it('needs proof before the police act on what someone says', async () => {
    let believed = 0; for (let seed = 1; seed < 20; seed++) { const t = town(seed), [a, b, c] = grown(t); await scene(t, [b, c, a], act('steal', 'none', c.name, 5)); const crime = t.events.find(e => e.kind === 'crime' && e.who === b.id); if (!crime) continue; t.deeds.learn(crime.id, a.id); await scene(t, [a, b, c], act('other', 'accuse', b.name, 0, 'You are a thief')); const e = said(t, new RegExp(`${a.name} accused ${b.name}.*people believed it`))[0]; if (!e) continue; believed++; expect(e.text).toContain(crime.text); expect(t.deeds.outcomes.find(o => o.event === e.id)!.factors.some(f => f.what === 'They really know something')).toBe(true); }
    expect(believed).toBeGreaterThan(2);
  });
  it('keeps children out of fights and tricks', async () => {
    const t = town(), kid = t.people.find(p => p.age >= 13 && isChild(p))!, a = grown(t)[0]; for (const aim of ['trick', 'shame', 'accuse'] as const) await scene(t, [a, kid], act('other', aim, kid.name, 5, 'x')); for (const aim of ['trick', 'protect'] as const) await scene(t, [kid, a], act('other', aim, a.name, 5, 'x')); expect(t.deeds.outcomes.length).toBe(0);
    await scene(t, [kid, a], act('start_business', 'none', 'Kid Corner', 30, 'sells sweets')); await scene(t, [a, kid], act('offer', 'hire', kid.name, 5, 'work')); expect(t.groups.length).toBe(0); expect(t.deals.all.length).toBe(0);
  });
});

describe('goals and beliefs', () => {
  it('counts a step only when it is really done', async () => {
    const t = town(), a = grown(t)[0]; a.goal = null; a.money = 20; t.self.settle(a, { ...none, goal_choice: 'new_goal', goal: 'open a tea house', why: 'I love tea', steps: [{ step: 'save coins', needs: 'coins', amount: 60 }, { step: 'open the shop', needs: 'business', amount: 1 }] }, null);
    t.self.check(a); expect(t.self.view(a)!.steps.map(s => [s.now, s.done])).toEqual([[20, null], [0, null]]); a.money = 80; t.self.check(a); expect(t.self.view(a)!.steps[0]!.done).toBe(t.day); expect(a.goal).not.toBeNull();
    wake(t); t.orgs.open(a, 'Tea House', 40, 'tea'); expect(a.goal).toBeNull(); expect(a.past.at(-1)).toMatchObject({ text: 'open a tea house', over: 'reached' }); expect(said(t, /reached their goal.*open a tea house/).length).toBe(1);
  });
  it('gives a step that nothing can check to hard work instead', () => { const t = town(), a = grown(t)[0]; t.self.settle(a, { ...none, goal_choice: 'new_goal', goal: 'find out who stole my bike', steps: [{ step: 'ask people at the pub', needs: 'coins', amount: 50 }] }, null); expect(a.goal!.steps![0]!.needs).toBe('effort'); });
  it('changes what someone believes only through something that happened to them', () => {
    const t = town(), a = grown(t)[0], was = t.self.beliefs(a)[0]!, says = { ...none, replaces: 1, belief: 'Nobody helps you but yourself', looking_back: 'It hurt' }; t.self.settle(a, says, null); expect(a.changes).toEqual([]); expect(t.self.beliefs(a)[0]).toBe(was);
    t.self.settle(a, says, { day: 1, text: 'My shop was robbed', weight: 9, event: 0 }); expect(a.changes[0]).toMatchObject({ from: was, to: 'Nobody helps you but yourself', cause: 'My shop was robbed' }); expect(a.persona).toContain('Nobody helps you but yourself'); expect(a.persona).not.toContain(was + '.'); const e = t.events[a.changes[0]!.event]!; expect(e.kind).toBe('belief'); expect(known(e)).toBe(false);
  });
  it('asks people to look back only now and then', async () => {
    let asked = 0; const t = town(), m = mind(() => [], undefined, async () => { asked++; return none; }); await days(t, m, 6); expect(asked).toBeGreaterThan(5); expect(asked).toBeLessThan(6 * 3 * 2 + 1);
  });
});

describe('groups with money and power', () => {
  it('opens a business with the owner’s own money, which can fail', async () => {
    const t = town(), a = grown(t)[0]; wake(t); a.money = 50; const start = t.money(); t.orgs.open(a, 'Night Kitchen', 4000, 'soup'); const g = t.groups[0]!; expect(a.money).toBe(0); expect(g.till).toBe(40); expect(t.money()).toBeCloseTo(start, 4); expect(a.job).toBe('market');
    g.till = 0; g.firm!.price = 9; g.trust = 0; t.treasury += 40; await days(t, mind(() => [], r => r.options[0]!), 9); expect(g.ended).not.toBeNull(); expect(g.why).toMatch(/couldn’t pay its bills/); expect(a.memories.some(m => /Lost my business/.test(m.text))).toBe(true); expect(t.groups.length).toBe(1);
    const poor = grown(t)[1]; poor.money = 3; t.orgs.open(poor, 'Dream Shop', 100, 'dreams'); expect(t.groups.length).toBe(1);
  });
  const union = async (answer: string) => {
    const t = town(), w = grown(t).filter(p => !t.levy.shop(p.id)).slice(0, 4); wake(t); const g = t.orgs.make('Workers United', 'a union for better pay', w[0]!.id); for (const p of w) p.groups.push(g.name); const boss = t.residents.find(p => p.job === 'official')!; t.orgs.lead(w[0]!, act('lead', 'strike', g.name), 'We need more');
    await days(t, mind(() => [], r => r.options.includes('stop work with them') ? 'stop work with them' : r.options.includes('pay 20% more') ? answer : r.options[0]!), 3); return { t, g, w, boss };
  };
  it('wins more pay with a strike, or doesn’t', async () => {
    const won = await union('pay 20% more'); expect(said(won.t, /called a strike/).length).toBe(1); expect(said(won.t, /joined the strike/).length).toBeGreaterThan(0); expect(said(won.t, /won its strike/).length).toBe(1); expect(won.t.orgs.raise(won.w[0]!)).toBeCloseTo(1.2); expect(won.g.strike).toBeNull();
    const lost = await union('refuse'); expect(said(lost.t, /refused to pay the strikers/).length).toBeGreaterThan(0); expect(lost.t.orgs.raise(lost.w[0]!)).toBe(1); expect(known(said(lost.t, /called a strike/)[0]!)).toBe(true);
  });
  it('keeps what a group does among itself from the ruler', () => {
    const t = town(), w = grown(t).slice(0, 3); wake(t); const g = t.orgs.make('The Night Crew', 'a gang', w[0]!.id); expect(g.kind).toBe('gang'); for (const p of w) p.groups.push(g.name); g.till = 60; for (const aim of ['ask_money', 'share_money'] as const) t.orgs.lead(w[0]!, act('lead', aim, g.name), ''); const inner = said(t, /The Night Crew/); expect(inner.length).toBeGreaterThan(1); expect(inner.every(e => !known(e))).toBe(true);
  });
  const asks = () => { const t = town(), w = grown(t).slice(0, 3); wake(t); const g = t.orgs.make('Bread for All', 'help the poor', w[0]!.id); for (const p of w) p.groups.push(g.name); t.orgs.lead(w[0]!, act('lead', 'petition', g.name), 'Please make food free'); return { t, g, w }; };
  it('takes a yes from the ruler as a promise', async () => {
    const quiet = mind(() => [], r => r.options[0]!), a = asks(); expect(developments(a.t)[0]!.title).toMatch(/Bread for All asks you/); expect(a.t.refuse({ type: 'reply', petition: 2, yes: true })).toMatch(/Nobody/); a.t.rule({ type: 'reply', petition: 1, yes: true }); expect(a.t.refuse({ type: 'reply', petition: 1, yes: false })).toMatch(/already/); await days(a.t, quiet, 7); expect(a.t.orgs.petitions[0]!.kept).toBe(false); expect(said(a.t, /promised Bread for All something, but no rule came/).length).toBe(1); expect(a.w[1]!.memories.some(m => /broke a promise/.test(m.text))).toBe(true);
    const b = asks(); b.t.rule({ type: 'reply', petition: 1, yes: true }); b.t.announce({ text: 'Food is free.', paper: true, speech: false, notice: false, settings: { freeFood: true } }); await days(b.t, quiet, 7); expect(b.t.orgs.petitions[0]!.kept).toBe(true);
    const c = asks(); await days(c.t, quiet, 11); expect(c.t.orgs.petitions[0]).toMatchObject({ state: 'no', kept: false }); expect(said(c.t, /never answered/).length).toBe(1);
  });
});

describe('deals', () => {
  const lend = async (end: string, court = '') => { const t = town(), [a, b] = grown(t); a.money = 60; b.money = 40; const start = t.money(), m = b; await scene(t, [a, b], act('offer', 'lend', b.name, 20), r => r.options[0]!); await days(t, mind(() => { if (m.money < 40) { t.works -= 40 - m.money; m.money = 40; } return []; }, r => r.options.includes('don’t pay it back') ? end : r.options.includes('go to the judge') ? 'go to the judge' : r.options.includes('they must pay') ? court : r.options[0]!), 13); expect(t.money() + t.leftWith).toBeCloseTo(start, 3); return { t, a, b, d: t.deals.all[0]! }; };
  it('are kept, or broken and taken to the judge', async () => {
    const good = await lend('pay it back'); expect(good.d).toMatchObject({ kind: 'lend', owed: 22, state: 'kept' }); expect(good.b.ties.get(good.a.id) ?? 0).toBeGreaterThanOrEqual(0); expect(good.t.deals.broken(good.b)).toBe(0);
    const bad = await lend('don’t pay it back', 'they must pay'); expect(bad.d.state).toBe('broken'); expect(said(bad.t, /must pay/).some(e => e.kind === 'police')).toBe(true); expect(bad.t.deals.broken(bad.b)).toBe(1); expect(bad.a.ties.get(bad.b.id)!).toBeLessThan(0);
  });
  it('wait a day for someone who gives no answer, instead of asking forever', async () => {
    let asked = 0; const t = town(), [a, b] = grown(t); a.money = 60; await scene(t, [a, b], act('offer', 'lend', b.name, 20), r => r.options[0]!); const m = mind(() => [], r => r.options.includes('don’t pay it back') ? (asked++, 'what?') : r.options[0]!); await days(t, m, 14); expect(asked).toBeGreaterThan(1); expect(asked).toBeLessThan(8); expect(t.people.every(p => p.money >= 0)).toBe(true);
  });
  it('need both sides, and money that is there', async () => {
    const t = town(), [a, b] = grown(t); a.money = 30; await scene(t, [a, b], act('offer', 'buy', b.name, 500, 'your house')); expect(t.deals.all.length).toBe(0); await scene(t, [a, b], act('offer', 'buy', b.name, 10, 'fix my roof'), r => r.options.includes('refuse') ? 'refuse' : r.options[0]!); await days(t, mind(() => [], r => r.options.includes('refuse') ? 'refuse' : r.options[0]!), 1); expect(t.deals.all[0]!.state).toBe('refused'); expect(said(t, /said no to the deal/).length).toBe(1);
  });
});

describe('a town where all this goes on', () => {
  it('loses no money and reads back the same', async () => {
    for (const seed of [1, 7, 42]) {
      const t = town(seed), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: t.config }], start = t.money(), h = new HabitMind(() => t, new DemoMind()); let k = 0, calls = 0;
      const rich: Mind = { write: r => h.write(r), read: r => h.read(r), answer: r => h.answer(r), reflect: r => h.reflect(r), vote: async r => { if (++calls > 400) throw new Error('asks forever'); return ++k % 7 === 0 ? { reason: '', choice: 'nonsense' } : k % 4 ? h.vote(r) : { reason: 'I feel like it', choice: r.options[k % r.options.length]! }; },
        think: async r => { const d = await h.think(r), p = t.people[r.id]!, q = t.around(p).find(x => x !== p); if (isChild(p) || !q || ++k % 5) return d; const x = (['lend', 'buy', 'borrow', 'peace', 'calm', 'trick', 'persuade', 'shame', 'find_out', 'accuse'] as const)[k % 10]!; return { ...d, actions: [act(k % 10 < 4 ? 'offer' : 'other', x, q.name, 8, 'a small thing', 'words')] }; } };
      for (let i = 0; i < 120; i++) { calls = 0; await t.step(rich, { record: e => log.push(JSON.parse(JSON.stringify(e)) as Entry) }); expect(calls).toBeLessThan(400); }
      expect(t.money() + t.leftWith).toBeCloseTo(start, 3); expect(t.people.every(p => p.money >= -1e-9)).toBe(true); expect(t.groups.every(g => g.till >= -1e-9)).toBe(true); expect(t.deals.all.some(d => d.state === 'kept')).toBe(true); expect(t.groups.length).toBeGreaterThan(1);
      const see = (x: Civilization) => JSON.stringify([x.people.map(p => ({ ...p, ties: [...p.ties] })), x.events, x.history, x.groups, x.deals.all, x.deeds.outcomes, x.orgs.petitions, x.agency.report()]); expect(see(replay(log))).toBe(see(t));
      const f = t.agency.report(); expect(f.real!).toBeGreaterThan(0); expect(f.real!).toBeLessThanOrEqual(f.acts!); expect(f.own!).toBeLessThanOrEqual(100); expect(f.mobility!).toBeGreaterThanOrEqual(0); expect(f.reached).toBeGreaterThan(0);
    }
  }, 60_000);
  it('stays as it was for people who decided in the old way', async () => {
    const t = town(), m = mind(() => []); m.think = async r => ({ ...idle, actions: r.id % 9 ? [] : [{ kind: 'found_group', target: `Circle ${r.id}`, amount: 0, detail: 'be together' }] }); await days(t, m, 6); expect(t.orgs.awake).toBe(false); expect(t.groups.length).toBeGreaterThan(0); expect(t.events.some(e => ['org', 'strike', 'deal', 'goal', 'belief'].includes(e.kind))).toBe(false);
  });
});
