/* Random rules, random people, random guesses about human nature: the tools for fuzzing the town. */
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { POLICY_RULES, Town } from '../src/index.ts';
import type { Policy } from '../src/index.ts';

export const anyPolicy = fc.record(Object.fromEntries(Object.entries(POLICY_RULES).map(([k, r]) => [k,
  r.kind === 'number' ? fc.integer({ min: 0, max: (r.max - r.min) / r.step }).map(n => r.min + n * r.step) : r.kind === 'switch' ? fc.boolean() : fc.constantFrom(...r.options),
]))) as unknown as fc.Arbitrary<Policy>;
export const anySeed = fc.integer({ min: 0, max: 0x7fffffff });
export const anyAssume = fc.record({ fatigue: level(), bonding: level(), deterrence: level(), resent: level(), voice: level(), incentive: level(), fairness: level() });
function level() { return fc.constantFrom(0, 0.4, 1, 1.6, 2); }

export function checkSane(t: Town): void {
  const scale = Math.max(1, t.startMoney + Math.abs(t.minted));
  expect(Math.abs(t.money() - t.startMoney - t.minted) / scale).toBeLessThan(1e-9);
  expect(t.treasury).toBeGreaterThanOrEqual(-1e-6);
  expect(t.stock).toBeGreaterThanOrEqual(0);
  for (const f of t.firms) {
    expect(f.staff).toBe(t.people.filter(p => p.firm === f.id).length);
    expect(f.cash).toBeGreaterThanOrEqual(-1e-6);
  }
  for (const p of t.people) {
    for (const k of ['fatigue', 'stress', 'health', 'belong', 'griev', 'legit', 'shock', 'hate', 'caught'] as const) if (p.alive && p.here && !(p[k] >= 0 && p[k] <= 1)) throw new Error(`${k} = ${p[k]}`);
    if (!(p.cash >= -1e-6)) throw new Error('cash = ' + p.cash);
    if (p.alive && p.here && p.partner >= 0) {
      const q = t.person(p.partner);
      if (q.partner !== p.id || !q.alive || !q.here) throw new Error('one-sided couple');
    }
    if (p.firm >= 0 && p.job !== 'worker') throw new Error('on a payroll but not a worker: ' + p.job);
    if (p.age < 18) throw new Error('not an adult');
  }
  for (const h of t.hist) for (const v of Object.values(h)) if (!Number.isFinite(v)) throw new Error('bad figure in the record');
}

/** Live under one random government, then switch to another. Split over files so they run in parallel. */
export function fuzz(runs: number): void {
  it('money balances and nobody ends up in an impossible state', () => {
    fc.assert(fc.property(anySeed, anyPolicy, anyPolicy, anyAssume, (seed, first, second, assume) => {
      const t = new Town(seed, { policy: first, assume, log: true }).run(200);
      checkSane(t);
      t.policy = { ...second };
      checkSane(t.run(300));
    }), { numRuns: runs });
  }, 60_000);
}
