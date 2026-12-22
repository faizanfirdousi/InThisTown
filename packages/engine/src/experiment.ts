import { ASSUME, YEAR } from './config.ts';
import type { Assumptions, Policy } from './config.ts';
import { average } from './phases/weekly.ts';
import { Town } from './town.ts';
import type { Metric } from './types.ts';

export const METRICS: readonly Metric[] = ['gdp', 'perHour', 'perHead', 'well', 'crime', 'tired', 'belong', 'health', 'approve', 'says', 'gini', 'poor', 'unemp', 'price', 'pop', 'treasury', 'stolen', 'shortage'];

/** The smallest change worth talking about: a share of the ordinary level or an absolute amount,
    whichever is larger. Consistent changes below this are reported as too small to matter (PRD E1). */
export const MATTERS: { readonly [K in Metric]: { rel: number; abs: number } } = {
  gdp: { rel: 0.03, abs: 0 }, perHour: { rel: 0.03, abs: 0 }, perHead: { rel: 0.03, abs: 0 }, price: { rel: 0.05, abs: 0 }, pop: { rel: 0.03, abs: 0 },
  treasury: { rel: 0.15, abs: 0 }, stolen: { rel: 0.25, abs: 200 },
  well: { rel: 0, abs: 2 }, tired: { rel: 0, abs: 2 }, belong: { rel: 0, abs: 2 }, health: { rel: 0, abs: 2 }, approve: { rel: 0, abs: 5 }, says: { rel: 0, abs: 5 },
  gini: { rel: 0, abs: 3 }, poor: { rel: 0, abs: 1.5 }, unemp: { rel: 0, abs: 1.5 }, shortage: { rel: 0, abs: 2 },
  crime: { rel: 0.2, abs: 1 },
};

export type Averages = Record<Metric, number>;
export interface PairJob { seed: number; days: number; base: Policy; test: Policy; assume: Assumptions }
export interface PairResult { seed: number; base: Averages; test: Averages }

/** Two towns with the same people and the same luck, one difference in rules. The first third is
    left out so the result isn't dominated by the shock of the change. */
export function runPair(job: PairJob): PairResult {
  const side = (policy: Policy): Averages => {
    const t = new Town(job.seed, { policy, assume: job.assume }).run(job.days);
    return Object.fromEntries(METRICS.map(m => [m, average(t.hist, m, job.days / 3)])) as Averages;
  };
  return { seed: job.seed, base: side(job.base), test: side(job.test) };
}

/** up / down: clear and large enough. small: consistent but tiny. unclear: the pairs disagree. */
export type Finding = 'up' | 'down' | 'small' | 'unclear';
export interface Effect {
  finding: Finding; median: number; low: number; high: number; base: number;
  ups: number; downs: number; pairs: number; threshold: number; diffs: number[];
}

const median = (s: number[]): number => { const m = s.length >> 1; return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2; };

/** A direction counts when at least four pairs in five agree. With 20 pairs that happens by luck
    less than 1 time in 100. `low` and `high` hold the middle 80% of pairs. */
export function effect(results: PairResult[], metric: Metric): Effect {
  const diffs = results.map(r => r.test[metric] - r.base[metric]), sorted = [...diffs].sort((a, b) => a - b), n = diffs.length;
  if (!n) throw new Error('No pairs to compare');
  const base = results.reduce((a, r) => a + r.base[metric], 0) / n, mid = median(sorted), rule = MATTERS[metric];
  const threshold = Math.max(rule.abs, rule.rel * Math.abs(base)), need = Math.ceil(n * 0.8), cut = Math.floor(n * 0.1);
  const ups = diffs.filter(x => x > 0).length, downs = diffs.filter(x => x < 0).length;
  // Judged on size first: a change nobody would notice is small whether or not the pairs agree on its sign.
  const tiny = Math.max(Math.abs(sorted[cut]!), Math.abs(sorted[n - 1 - cut]!)) < threshold;
  const consistent = ups >= need || downs >= need;
  const finding: Finding = tiny || (consistent && Math.abs(mid) < threshold) ? 'small' : !consistent ? 'unclear' : ups >= need ? 'up' : 'down';
  return { finding, median: mid, low: sorted[cut]!, high: sorted[n - 1 - cut]!, base, ups, downs, pairs: n, threshold, diffs };
}

export const SETTINGS = [{ name: 'weak', value: 0.4 }, { name: 'normal', value: 1 }, { name: 'strong', value: 1.6 }] as const;
export type Verdict = 'holds' | 'opposite' | 'small' | 'unclear' | 'depends';

/** `depends` is the interesting one: the answer changes with the guess about human nature. */
export function judge(effects: Effect[], direction: 1 | -1): Verdict {
  const want = direction > 0 ? 'up' : 'down', found = new Set(effects.map(e => e.finding));
  if (found.size !== 1) return 'depends';
  const only = effects[0]!.finding;
  return only === want ? 'holds' : only === 'small' || only === 'unclear' ? only : 'opposite';
}

export interface Theory { policy: Policy; assumption: keyof Assumptions; years: number; pairs: number; assume?: Assumptions }
export const FIRST_SEED = 1000;

export function theoryJobs(theory: Theory, ordinary: Policy): PairJob[][] {
  return SETTINGS.map(s => Array.from({ length: theory.pairs }, (_, i) => ({
    seed: FIRST_SEED + i, days: theory.years * YEAR, base: ordinary, test: theory.policy,
    assume: { ...ASSUME, ...theory.assume, [theory.assumption]: s.value },
  })));
}

/** Push every assumption to weak and strong, one at a time (PRD E2). */
export function sensitivityJobs(theory: Omit<Theory, 'assumption'>, ordinary: Policy): { assumption: keyof Assumptions; jobs: [PairJob[], PairJob[]] }[] {
  return (Object.keys(ASSUME) as (keyof Assumptions)[]).map(assumption => {
    const [weak, , strong] = theoryJobs({ ...theory, assumption }, ordinary);
    return { assumption, jobs: [weak!, strong!] };
  });
}

export interface Swing { assumption: keyof Assumptions; weak: Effect; strong: Effect; swing: number; flips: boolean }
export function rankSwings(rows: { assumption: keyof Assumptions; weak: PairResult[]; strong: PairResult[] }[], metric: Metric): Swing[] {
  return rows.map(r => {
    const weak = effect(r.weak, metric), strong = effect(r.strong, metric);
    return { assumption: r.assumption, weak, strong, swing: Math.abs(strong.median - weak.median), flips: weak.finding !== strong.finding };
  }).sort((a, b) => b.swing - a.swing);
}

/** What else changed? The largest clear effects, measured in multiples of what matters. */
export function sideEffects(results: PairResult[], except: Metric, limit = 5): { metric: Metric; effect: Effect }[] {
  const skip = new Set<Metric>([except, 'perHead', 'pop', 'says']);
  return METRICS.filter(m => !skip.has(m)).map(metric => ({ metric, effect: effect(results, metric) }))
    .filter(x => x.effect.finding === 'up' || x.effect.finding === 'down')
    .sort((a, b) => Math.abs(b.effect.median) / b.effect.threshold - Math.abs(a.effect.median) / a.effect.threshold).slice(0, limit);
}
