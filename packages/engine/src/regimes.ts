import type { Policy } from './config.ts';

/** A government is only a bundle of rules, each of which can be changed on its own. None of these
    entries says how things turn out. */
export const REGIMES = {
  lottery: { rulers: 'lottery' },
  socialdem: { tax: 42, ubi: 2, clinic: 150, minWage: 8 },
  coops: { owners: 'coop' },
  commune: { owners: 'coop', pay: 'equal', freeFood: true, tax: 45 },
  planned: { owners: 'state', fixedPrices: true, rulers: 'appointed', courts: false, press: false },
  demplanned: { owners: 'state', fixedPrices: true },
  dictator: { rulers: 'appointed', courts: false, press: false, crackdown: true, borders: true, surplus: 'hoard' },
} as const satisfies Record<string, Partial<Policy>>;

export const SINGLE_CHANGES = {
  noweekend: { days: 7 },
  threeday: { days: 3 },
  rituals: { ritual: 7 },
  unaccountable: { rulers: 'appointed', courts: false, press: false },
  nopolice: { police: 0 },
  ubi: { ubi: 3, tax: 40 },
  equalpay: { pay: 'equal' },
  printing: { print: 600 },
} as const satisfies Record<string, Partial<Policy>>;
