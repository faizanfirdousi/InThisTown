/* The rebuilt engine must be the prototype plus switches. With every new mechanism off it has to
   reproduce the prototype's history exactly, bit for bit, under every kind of policy. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ORDINARY, PROTOTYPE_MECHANISMS } from '../src/config.ts';
import type { Policy } from '../src/config.ts';
import { exp, pow } from '../src/math.ts';
import { Town } from '../src/town.ts';

interface OldTown { hist: Record<string, number>[]; people: { cash: number; griev: number; alive: boolean }[]; count: Record<string, number>; run(days: number): OldTown }
type OldSim = { Town: new (seed: number, policy: object, assume: object, log: boolean) => OldTown };

const source = readFileSync(new URL('../../../Govern one town/engine.js', import.meta.url), 'utf8');
const math = Object.create(Math) as Math; Object.defineProperties(math, { exp: { value: exp }, pow: { value: pow } });
// Load the original file untouched, giving it our reproducible exp and pow.
const load = new Function('Math', 'globalThis', 'window', 'module', source + '\nreturn globalThis.TownSim');
const old = load(math, {}, undefined, undefined) as OldSim;

const cases: [string, Partial<Policy>, object][] = [
  ['ordinary', {}, {}],
  ['no weekends', { days: 7 }, { days: 7 }],
  ['rituals', { ritual: 7 }, { ritual: 7 }],
  ['no police', { police: 0 }, { police: 0 }],
  ['basic income', { ubi: 3, tax: 40 }, { ubi: 3, tax: 40 }],
  ['printing', { print: 600 }, { print: 600 }],
  ['no accountability', { rulers: 'appointed', courts: false, press: false }, { elections: false, courts: false, press: false }],
  ['iron rule', { rulers: 'appointed', courts: false, press: false, crackdown: true, borders: true, days: 7, hours: 10, ritual: 7 },
    { elections: false, courts: false, press: false, crackdown: true, borders: true, days: 7, hours: 10, ritual: 7 }],
];

describe('matches the prototype with new mechanisms off', () => {
  it.each(cases)('%s', (_name, policy, oldPolicy) => {
    for (const seed of [11, 977, 1003]) {
      const a = new old.Town(seed, oldPolicy, {}, true).run(900);
      const b = new Town(seed, { policy: { ...ORDINARY, ...policy, surplus: 'hoard' }, mechanisms: PROTOTYPE_MECHANISMS, log: true }).run(900);
      expect(b.count).toEqual(a.count);
      expect(b.people.map(p => [p.cash, p.griev, p.alive])).toEqual(a.people.map(p => [p.cash, p.griev, p.alive]));
      expect(b.hist.map(({ stolen: _s, shortage: _m, ...h }) => h)).toEqual(a.hist);
    }
  });
});
