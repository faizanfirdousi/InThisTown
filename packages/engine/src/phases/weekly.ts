import type { Town } from '../town.ts';
import { hash } from '../math.ts';
import { fillCouncil } from './council.ts';

/** Measure the town, then let newcomers arrive and empty council seats fill. */
export function weekly(t: Town): void {
  const L = t.residents(), n = L.length || 1, sum = { well: 0, tired: 0, belong: 0, health: 0, approve: 0, says: 0, poor: 0 };
  let officials = 0;
  for (const p of L) {
    sum.well += 1 - (0.38 * p.stress + 0.2 * p.fatigue + 0.17 * (1 - p.belong) + 0.13 * p.poor + 0.12 * (1 - p.health));
    sum.tired += p.fatigue; sum.belong += p.belong; sum.health += p.health;
    if (t.approves(p)) sum.approve++;
    if (t.says(p)) sum.says++;
    if (p.poor > 0.6) sum.poor++;
    if (p.job === 'official') officials++;
  }
  const cash = L.map(p => p.cash).sort((a, b) => a - b), total = cash.reduce((a, b) => a + b, 0) || 1;
  let acc = 0; cash.forEach((x, i) => { acc += (2 * (i + 1) - n - 1) * x; });
  const w = t.week, pct = (x: number) => x / n * 100;
  const now = {
    day: t.day, gdp: w.gdp / 7, perHour: w.hours ? w.gdp / w.hours : 0, perHead: w.gdp / 7 / n, crime: w.crime / n * 1000,
    well: pct(sum.well), tired: pct(sum.tired), belong: pct(sum.belong), health: pct(sum.health), approve: pct(sum.approve), says: pct(sum.says),
    gini: acc / (n * total) * 100, unemp: t.unemp * 100, pop: L.length, price: t.price, treasury: t.treasury, poor: pct(sum.poor),
    stolen: t.count.stolen, shortage: w.wanted ? w.missed / w.wanted * 100 : 0,
  };
  t.hist.push(now);
  t.week = { gdp: 0, hours: 0, crime: 0, violent: 0, wanted: 0, missed: 0 };

  if (!t.policy.borders && L.length < 262 && now.well > 52 && now.unemp < 14) {
    const arrivals = L.length < 225 ? 2 : 1;
    for (let i = 0; i < arrivals; i++) if (hash(t.seed, i, t.day, 80) < 0.45) { const p = t.add(false); t.count.came++; t.mem(p, 'Arrived in town'); }
  }
  if (t.on.council) fillCouncil(t, L);
  else if (officials < 5) {
    const p = L.find(q => q.job === 'worker' && q.crimes === 0 && t.r(q.id, 81) < 0.1);
    if (p) { t.quit(p); p.job = 'official'; t.mem(p, 'Joined the town council'); }
  }
}

/** Average of one measure from a given day onward. */
export function average(hist: Town['hist'], key: Exclude<keyof Town['hist'][number], 'day'>, from: number): number {
  let sum = 0, n = 0;
  for (const h of hist) if (h.day > from) { sum += h[key]; n++; }
  return sum / (n || 1);
}
