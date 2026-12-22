/** Raised whenever a change to the rules can change a history. Stored in every saved world. */
export const ENGINE_VERSION = 2;

export const YEAR = 360;
export const FOOD = 0.6;
export const BASE_PRICE = 5;
export const FIRMS = 12;
export const START_POPULATION = 240;

/* ------------------------------------------------------------------ policy: what a ruler decides */

export type Rulers = 'elected' | 'lottery' | 'appointed';
export type Owners = 'private' | 'coop' | 'state';
export type Pay = 'skill' | 'equal';
export type Surplus = 'works' | 'dividend' | 'hoard';

export interface Policy {
  days: number; hours: number; ritual: number;
  tax: number; minWage: number; ubi: number; print: number; clinic: number;
  police: number; jail: number; crackdown: boolean; borders: boolean;
  rulers: Rulers; courts: boolean; press: boolean;
  owners: Owners; pay: Pay; fixedPrices: boolean; freeFood: boolean; surplus: Surplus;
}

export const ORDINARY: Readonly<Policy> = Object.freeze({
  days: 5, hours: 8, ritual: 0,
  tax: 18, minWage: 5, ubi: 0, print: 0, clinic: 60,
  police: 8, jail: 40, crackdown: false, borders: false,
  rulers: 'elected', courts: true, press: true,
  owners: 'private', pay: 'skill', fixedPrices: false, freeFood: false, surplus: 'works',
});

export type Rule =
  | { kind: 'number'; min: number; max: number; step: number }
  | { kind: 'switch' }
  | { kind: 'choice'; options: readonly string[] };

export const POLICY_RULES: { readonly [K in keyof Policy]: Rule } = {
  days: { kind: 'number', min: 2, max: 7, step: 1 },
  hours: { kind: 'number', min: 4, max: 14, step: 1 },
  ritual: { kind: 'number', min: 0, max: 14, step: 1 },
  tax: { kind: 'number', min: 0, max: 60, step: 1 },
  minWage: { kind: 'number', min: 0, max: 16, step: 1 },
  ubi: { kind: 'number', min: 0, max: 8, step: 1 },
  print: { kind: 'number', min: 0, max: 1500, step: 50 },
  clinic: { kind: 'number', min: 0, max: 300, step: 10 },
  police: { kind: 'number', min: 0, max: 40, step: 1 },
  jail: { kind: 'number', min: 0, max: 180, step: 5 },
  crackdown: { kind: 'switch' }, borders: { kind: 'switch' },
  rulers: { kind: 'choice', options: ['elected', 'lottery', 'appointed'] },
  courts: { kind: 'switch' }, press: { kind: 'switch' },
  owners: { kind: 'choice', options: ['private', 'coop', 'state'] },
  pay: { kind: 'choice', options: ['skill', 'equal'] },
  fixedPrices: { kind: 'switch' }, freeFood: { kind: 'switch' },
  surplus: { kind: 'choice', options: ['works', 'dividend', 'hoard'] },
};

/* ------------------------------------------------------- assumptions: guesses about human nature */

export interface Assumptions {
  fatigue: number; bonding: number; deterrence: number; resent: number;
  voice: number; incentive: number; fairness: number;
}
export const ASSUME: Readonly<Assumptions> = Object.freeze({
  fatigue: 1, bonding: 1, deterrence: 1, resent: 1, voice: 1, incentive: 1, fairness: 1,
});
export const ASSUME_MAX = 2;

/* ------------------------------------------- mechanisms: every addition since the prototype,
                                                each with an off switch (SOP 4.3) */

export interface Mechanisms {
  /** Birthdays, retirement, younger newcomers, and losing touch with the dead and departed. */
  lifecycle: boolean;
  /** How rulers are chosen decides who they are. Off: any worker with a clean record. */
  council: boolean;
  /** Effort responds to the share of your own work you keep. */
  effort: boolean;
  /** Anger at having less than your friends, or at being paid less than you contribute. */
  fairness: boolean;
  /** A fresh queue at the market each day, so shortages don't always hit the same people. */
  queue: boolean;
}
export const MECHANISMS: Readonly<Mechanisms> = Object.freeze({ lifecycle: true, council: true, effort: true, fairness: true, queue: true });
export const PROTOTYPE_MECHANISMS: Readonly<Mechanisms> = Object.freeze({ lifecycle: false, council: false, effort: false, fairness: false, queue: false });
