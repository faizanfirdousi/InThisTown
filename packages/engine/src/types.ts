export type Job = 'worker' | 'owner' | 'official' | 'police' | 'retired' | 'none';
export type Place = 'home' | 'work' | 'hall' | 'beat' | 'market' | 'square' | 'jail';

export interface Memory { day: number; text: string; event: number }

export interface Person {
  readonly id: number; readonly name: string; age: number;
  // who they are: fixed for life
  readonly empathy: number; readonly impulse: number; readonly greed: number; readonly conform: number;
  readonly caution: number; readonly courage: number; readonly skill: number; readonly lean: number;
  /** What they think fair pay is. 0: everyone alike. 1: whoever contributes more gets more. */
  readonly desert: number;
  // how they are doing
  cash: number; job: Job; firm: number; owns: number;
  fatigue: number; stress: number; health: number; belong: number; griev: number; legit: number;
  poor: number; hungry: number; shock: number;
  /** The chance of being caught that they believe in, which can be wrong. */
  caught: number;
  // who they know
  friends: number[]; partner: number; enemy: number; hate: number;
  jail: number; crimes: number; alive: boolean; here: boolean;
  where: Place; protesting: boolean;
  // the record. Written only when the town keeps a log, and never read by the rules
  life: Memory[]; marks: { money: number; hate: number; blow: number };
}

export interface Firm { readonly id: number; cash: number; wage: number; owner: number; staff: number; out: number }

export type EventKind = 'theft' | 'fraud' | 'assault' | 'murder' | 'graft' | 'protest' | 'fall' | 'vote' | 'council'
  | 'pair' | 'split' | 'left' | 'death' | 'laidoff';

export interface TownEvent {
  readonly id: number; day: number; kind: EventKind; text: string;
  who: number; whom: number;
  why: string;
  /** Earlier events that led here. Following these back gives the cause chain. */
  because: number[];
}

export interface Counts {
  theft: number; fraud: number; assault: number; sexual: number; sexualReported: number; murder: number;
  graft: number; stolen: number; deaths: number; left: number; came: number; votedOut: number; falls: number;
}

export interface Week {
  day: number; gdp: number; perHour: number; perHead: number; crime: number; well: number; tired: number;
  belong: number; health: number; approve: number; says: number; gini: number; unemp: number; pop: number;
  price: number; treasury: number; poor: number;
  /** Crowns stolen by officials so far. */
  stolen: number;
  /** Share of wanted goods people could not get, because the market had run out. */
  shortage: number;
}
export type Metric = Exclude<keyof Week, 'day'>;
