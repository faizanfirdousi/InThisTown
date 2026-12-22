import type { Day, Town } from '../town.ts';
import { clamp, exp } from '../math.ts';
import { newCouncil } from './council.ts';

/** After Epstein (2002): people join when their anger outweighs the risk of arrest, and that risk
    falls as the crowd grows. */
export function protest(t: Town, d: Day): void {
  const { policy: P, assume: A } = t, { live } = d, N = live.length;
  t.unsafe += 0.05 * ((d.crime + d.violent * 2) / Math.max(1, N) * 7 - t.unsafe); t.graft *= 0.985;
  const crowd = t.protest + 1, risk = 1 - exp(-2.3 * t.cops * (P.crackdown ? 2.2 : 0.8) / crowd / 3);
  let out = 0;
  for (const p of live) {
    if (!p.alive || p.jail || p.job === 'police') continue;
    if (p.griev - 0.3 * risk * (1.1 - p.courage) * (P.crackdown ? 1.3 : 0.6) * A.deterrence <= 0.27) continue;
    out++; p.protesting = true; p.where = 'square';
    if (P.crackdown && t.r(p.id, 50) < 0.03 * t.cops / 8) {
      t.arrest(p, P.jail * 0.5, 'protesting');
      for (const i of p.friends) { const q = t.person(i); q.griev = clamp(q.griev + 0.03 * A.resent); }
    }
  }
  if (out > 12 && t.protest <= 12) t.note('protest', out + ' people are protesting in the square', null);
  t.protest = out;
  t.protestRun = out > N * 0.3 ? t.protestRun + 1 : Math.max(0, t.protestRun - 1);
  if (t.protestRun <= 40) return;

  t.count.falls++; t.protestRun = 0;
  t.note('fall', 'The town hall was stormed and the government fell', null, 'a third of the town protested for weeks');
  newCouncil(t, live);
  const loot = t.treasury * 0.4; t.treasury -= loot;
  for (const p of live) if (p.protesting && out) p.cash += loot / out;
  if (!out) t.treasury += loot;
  for (const p of live) { p.griev *= 0.35; p.legit = clamp(p.legit + 0.25); }
}
