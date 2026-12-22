import { describe, expect, it } from 'vitest';
import { ASSUME, ENGINE_VERSION, METRICS, ORDINARY, WorldError, causes, decodeWorld, effect, encodeWorld, judge, parseWorld, replay, runPair, theoryJobs, Town } from '../src/index.ts';
import type { Averages, PairResult, World } from '../src/index.ts';

const fake = (diffs: number[], base = 100): PairResult[] => diffs.map((d, i) => {
  const all = (v: number) => Object.fromEntries(METRICS.map(m => [m, v])) as Averages;
  return { seed: i, base: all(base), test: all(base + d) };
});
const spread = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));

describe('verdicts', () => {
  it('needs four pairs in five to agree', () => {
    expect(effect(fake(spread(20, i => i < 16 ? 10 : -10)), 'gdp').finding).toBe('up');
    expect(effect(fake(spread(20, i => i < 15 ? 10 : -10)), 'gdp').finding).toBe('unclear');
    expect(effect(fake(spread(20, () => -10)), 'gdp').finding).toBe('down');
  });
  it('calls a tiny but perfectly consistent change too small to matter', () => {
    expect(effect(fake(spread(20, () => 0.5)), 'gdp').finding).toBe('small');
    expect(effect(fake(spread(20, () => 0)), 'gdp').finding).toBe('small');
  });
  it('does not hide a large disagreement as small', () => {
    expect(effect(fake(spread(20, i => i % 2 ? 30 : -30)), 'gdp').finding).toBe('unclear');
  });
  it('separates holds, opposite and depends', () => {
    const up = effect(fake(spread(20, () => 10)), 'gdp'), down = effect(fake(spread(20, () => -10)), 'gdp'), small = effect(fake(spread(20, () => 0)), 'gdp');
    expect(judge([up, up, up], 1)).toBe('holds'); expect(judge([up, up, up], -1)).toBe('opposite');
    expect(judge([up, small, down], 1)).toBe('depends'); expect(judge([small, small, small], 1)).toBe('small');
  });
  it('an unchanged policy has exactly no effect', () => {
    const r = runPair({ seed: 4, days: 200, base: ORDINARY, test: { ...ORDINARY }, assume: ASSUME });
    expect(r.test).toEqual(r.base);
  });
  it('no weekends still depends on how much tiredness hurts, as in version 1', () => {
    const jobs = theoryJobs({ policy: { ...ORDINARY, days: 7 }, assumption: 'fatigue', years: 1, pairs: 10 }, ORDINARY);
    const found = jobs.map(j => effect(j.map(runPair), 'gdp').finding);
    expect(found[0]).toBe('up'); expect(found[2]).toBe('down');
  });
});

const world: World = { version: ENGINE_VERSION, seed: 42, assume: { ...ASSUME, fatigue: 1.6 }, day: 400, changes: [{ day: 56, set: { days: 7 } }, { day: 200, set: { rulers: 'lottery', police: 0 } }] };

describe('saved worlds', () => {
  it('survive a link and replay exactly', () => {
    const again = decodeWorld(encodeWorld(world));
    expect(again).toEqual(world);
    const a = replay(world).mine, b = replay(again).mine;
    expect(a.hist).toEqual(b.hist); expect(a.events).toEqual(b.events); expect(a.policy.rulers).toBe('lottery');
  });
  it('replay the same as playing live', () => {
    const live = new Town(world.seed, { assume: world.assume, log: true });
    live.run(56); Object.assign(live.policy, { days: 7 }); live.run(144); Object.assign(live.policy, { rulers: 'lottery', police: 0 }); live.run(200);
    expect(replay(world).mine.hist).toEqual(live.hist);
  });
  it.each([
    ['nothing', null], ['another rules version', { ...world, version: ENGINE_VERSION + 1 }], ['a huge day', { ...world, day: 1e9 }], ['a fractional seed', { ...world, seed: 1.5 }],
    ['an unknown decision', { ...world, changes: [{ day: 1, set: { nukes: 1 } }] }], ['a prototype key', { ...world, changes: [{ day: 1, set: JSON.parse('{"__proto__":{"days":3}}') }] }],
    ['a value out of range', { ...world, changes: [{ day: 1, set: { police: 1e9 } }] }], ['a value between steps', { ...world, changes: [{ day: 1, set: { jail: 7 } }] }], ['a wrong type', { ...world, changes: [{ day: 1, set: { press: 'yes' } }] }], ['NaN', { ...world, assume: { fatigue: NaN } }],
    ['dates out of order', { ...world, changes: [{ day: 9, set: {} }, { day: 3, set: {} }] }], ['a decision after the end', { ...world, day: 10 }], ['a list as assumptions', { ...world, assume: [] }],
  ])('refuse %s', (_n, bad) => { expect(() => parseWorld(bad)).toThrow(WorldError); });
  it('refuse a damaged link', () => { for (const s of ['', '%%%', 'abc', 'x'.repeat(70_000)]) expect(() => decodeWorld(s)).toThrow(WorldError); });
});

it('traces an event back to its causes without looping', () => {
  const t = new Town(5, { policy: { police: 0, courts: false }, log: true }).run(720);
  const deep = t.events.map(e => causes(t, e.id)).sort((a, b) => b.length - a.length)[0]!;
  expect(deep.length).toBeGreaterThan(1);
  expect(new Set(deep.map(c => c.event.id)).size).toBe(deep.length);
});
