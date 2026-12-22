import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { ORDINARY, Town, REGIMES, SINGLE_CHANGES } from '../src/index.ts';
import type { Policy } from '../src/index.ts';
import { exp, log, pow } from '../src/math.ts';
import { anyPolicy, anySeed } from './any.ts';

describe('under any rules at all', () => {
  it('keeping a log never changes what happens', () => {
    fc.assert(fc.property(anySeed, anyPolicy, (seed, policy) => {
      const a = new Town(seed, { policy, log: true }).run(250), b = new Town(seed, { policy, log: false }).run(250);
      expect(a.hist).toEqual(b.hist); expect(a.count).toEqual(b.count);
    }), { numRuns: 25 });
  });

  it('causes always come before their effects', () => {
    const t = new Town(5, { policy: { police: 0, courts: false }, log: true }).run(720);
    expect(t.events.some(e => e.because.length)).toBe(true);
    for (const e of t.events) for (const b of e.because) { expect(b).toBeLessThan(e.id); expect(t.events[b]!.day).toBeLessThanOrEqual(e.day); }
  });

  it('never names sexual violence in news or life stories', () => {
    const t = new Town(5, { policy: { police: 0, courts: false }, log: true }).run(720);
    expect(t.count.sexual).toBeGreaterThan(0);
    expect(JSON.stringify([t.events, t.people.map(p => p.life)])).not.toMatch(/sexual|rape/i);
  });

  it('survives everyone leaving or dying', () => {
    const t = new Town(3).run(10);
    for (const p of t.people) if (p.alive) { t.treasury += p.cash; p.cash = 0; p.alive = false; t.quit(p); p.owns = -1; p.job = 'none'; }
    t.policy.borders = true;
    expect(t.run(400).hist.at(-1)!.pop).toBe(0);
    for (const v of Object.values(t.hist.at(-1)!)) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('the ordinary town stays ordinary for ten years (roadmap stage A)', () => {
  const towns = Array.from({ length: 10 }, (_, i) => new Town(1000 + i).run(3600));
  const year = (y: number, k: 'gdp' | 'price' | 'crime' | 'well' | 'unemp' | 'pop' | 'approve' | 'treasury') =>
    towns.reduce((a, t) => { const h = t.hist.filter(x => x.day > (y - 1) * 360 && x.day <= y * 360); return a + h.reduce((b, x) => b + x[k], 0) / h.length; }, 0) / towns.length;
  it('holds steady from year 2 to year 10', () => {
    for (const k of ['gdp', 'pop', 'well'] as const) expect(Math.abs(year(10, k) / year(2, k) - 1), k).toBeLessThan(0.08);
    for (let y = 2; y <= 10; y++) { expect(year(y, 'price'), 'price').toBeGreaterThan(3); expect(year(y, 'price'), 'price').toBeLessThan(6); }
    expect(year(10, 'unemp')).toBeLessThan(6);
    expect(year(10, 'crime') / year(3, 'crime')).toBeLessThan(1.5);
    expect(year(10, 'treasury')).toBeLessThan(year(2, 'treasury') * 1.5);
  });
  it('never falls, and still differs from one set of people to the next', () => {
    for (const t of towns) expect(t.count.falls).toBe(0);
    expect(new Set(towns.map(t => t.hist.at(-1)!.gdp)).size).toBe(towns.length);
  });
});

it('prints nothing when nobody is left to receive it', () => {
  // Found by fuzzing: an empty town with the printing press still on used to lose track of money.
  for (const surplus of ['works', 'dividend', 'hoard'] as const) {
    const t = new Town(3, { policy: { print: 50, surplus } }).run(5);
    for (const p of t.people) if (p.alive) { t.treasury += p.cash; p.cash = 0; p.alive = false; t.quit(p); p.owns = -1; p.job = 'none'; }
    t.policy.borders = true; t.run(60);
    expect(Math.abs(t.money() - t.startMoney - t.minted)).toBeLessThan(1e-6);
  }
});

describe('reproducible arithmetic', () => {
  it('agrees with the built-in functions to about 15 digits', () => {
    fc.assert(fc.property(fc.double({ min: -50, max: 50, noNaN: true }), x => { expect(Math.abs(exp(x) / Math.exp(x) - 1)).toBeLessThan(1e-14); }));
    fc.assert(fc.property(fc.double({ min: 1e-12, max: 1e12, noNaN: true }), x => { expect(Math.abs(log(x) - Math.log(x))).toBeLessThan(1e-13); }));
    fc.assert(fc.property(fc.double({ min: 1e-6, max: 100, noNaN: true }), fc.double({ min: 0, max: 4, noNaN: true }), (x, y) => { expect(Math.abs(pow(x, y) / Math.pow(x, y) - 1)).toBeLessThan(1e-13); }));
    expect([pow(0, 1.6), pow(0, 0), exp(0), log(1)]).toEqual([0, 1, 1, 0]);
  });
  it('the rules never call a function that differs between browsers', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = new URL('../src/', import.meta.url);
    for (const f of readdirSync(dir, { recursive: true }) as string[]) if (f.endsWith('.ts')) {
      const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code, f).not.toMatch(/Math\.(?!floor|min|max|abs|round|ceil|sqrt|imul)\w+|\*\*|Date\b|performance|toLocale/);
    }
  });
});

describe('presets', () => {
  it('only use real decisions, and each one changes something', () => {
    for (const [name, set] of Object.entries({ ...REGIMES, ...SINGLE_CHANGES })) {
      expect(Object.entries(set).every(([k, v]) => ORDINARY[k as keyof Policy] !== v), name).toBe(true);
    }
  });
});
