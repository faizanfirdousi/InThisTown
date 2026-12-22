import { ASSUME, ASSUME_MAX, ENGINE_VERSION, ORDINARY, POLICY_RULES, YEAR } from './config.ts';
import type { Assumptions, Policy } from './config.ts';
import { Town } from './town.ts';

/** Everything needed to replay a town exactly: a seed, the guesses, and the dated decisions. */
export interface World { version: number; seed: number; assume: Assumptions; changes: Change[]; day: number }
export interface Change { day: number; set: Partial<Policy> }

export const MAX_DAYS = 20 * YEAR;
const MAX_CHANGES = 1000, MAX_LINK = 60_000;

export class WorldError extends Error {}
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
function whole(x: unknown, min: number, max: number, what: string): number {
  if (typeof x !== 'number' || !Number.isInteger(x) || x < min || x > max) throw new WorldError(what + ' is not valid');
  return x;
}

/** Links and saved files come from strangers, so nothing in them is trusted. */
export function parsePolicy(x: unknown): Partial<Policy> {
  if (!isObject(x)) throw new WorldError('A decision is not valid');
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(x)) {
    if (!Object.hasOwn(POLICY_RULES, key)) throw new WorldError('Unknown decision');
    const rule = POLICY_RULES[key as keyof Policy];
    const ok = rule.kind === 'number' ? typeof value === 'number' && value >= rule.min && value <= rule.max && Number.isInteger((value - rule.min) / rule.step)
      : rule.kind === 'switch' ? typeof value === 'boolean' : typeof value === 'string' && rule.options.includes(value);
    if (!ok) throw new WorldError('The value for "' + key + '" is not valid');
    out[key] = value;
  }
  return out as Partial<Policy>;
}

export function parseWorld(x: unknown): World {
  if (!isObject(x)) throw new WorldError('This is not a saved town');
  const version = whole(x.version, 1, 1e6, 'The version');
  if (version !== ENGINE_VERSION) throw new WorldError('This town was made with version ' + version + ' of the rules, and this site runs version ' + ENGINE_VERSION + '. Its history would come out differently');
  const day = whole(x.day, 0, MAX_DAYS, 'The day'), seed = whole(x.seed, 0, 0x7fffffff, 'The seed');
  if (!isObject(x.assume)) throw new WorldError('The assumptions are not valid');
  const assume = { ...ASSUME };
  for (const [key, value] of Object.entries(x.assume)) {
    if (!Object.hasOwn(ASSUME, key)) throw new WorldError('Unknown assumption');
    if (typeof value !== 'number' || !(value >= 0 && value <= ASSUME_MAX)) throw new WorldError('An assumption is out of range');
    assume[key as keyof Assumptions] = value;
  }
  if (!Array.isArray(x.changes) || x.changes.length > MAX_CHANGES) throw new WorldError('The decisions are not valid');
  let last = 0;
  const changes = x.changes.map((c: unknown): Change => {
    if (!isObject(c)) throw new WorldError('A decision is not valid');
    last = whole(c.day, last, day, 'A decision date');
    return { day: last, set: parsePolicy(c.set) };
  });
  return { version, seed, assume, changes, day };
}

export function encodeWorld(w: World): string {
  return btoa(JSON.stringify(w)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function decodeWorld(text: string): World {
  if (text.length > MAX_LINK) throw new WorldError('This link is too long to be a saved town');
  let data: unknown;
  try { data = JSON.parse(atob(text.replaceAll('-', '+').replaceAll('_', '/'))); } catch { throw new WorldError('This link is damaged'); }
  return parseWorld(data);
}

/** Your town and the ordinary one beside it. */
export function replay(w: World): { mine: Town; ordinary: Town } {
  const mine = new Town(w.seed, { policy: ORDINARY, assume: w.assume, log: true });
  const ordinary = new Town(w.seed, { policy: ORDINARY, assume: w.assume });
  let i = 0;
  const apply = () => { while (i < w.changes.length && w.changes[i]!.day <= mine.day) Object.assign(mine.policy, w.changes[i++]!.set); };
  while (mine.day < w.day) { apply(); mine.step(); ordinary.step(); }
  apply();
  return { mine, ordinary };
}

/** Follow an event back through the earlier events that led to it, nearest cause first. */
export function causes(town: Town, id: number, limit = 12): { event: Town['events'][number]; depth: number }[] {
  const out: { event: Town['events'][number]; depth: number }[] = [], seen = new Set<number>([id]);
  let layer = [id];
  for (let depth = 0; layer.length && out.length < limit; depth++) {
    const next: number[] = [];
    for (const e of layer) {
      const event = town.events[e]; if (!event) continue;
      if (depth) out.push({ event, depth });
      for (const b of event.because) if (!seen.has(b)) { seen.add(b); next.push(b); }
    }
    layer = next;
  }
  return out.slice(0, limit);
}
