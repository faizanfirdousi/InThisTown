import type { Day, Town } from '../town.ts';
import type { Person } from '../types.ts';
import { FOOD, YEAR } from '../config.ts';
import { clamp, exp, hash } from '../math.ts';

/** How unfair life looks from where one person stands, from 0 to 1. Two ideas of justice compete:
    "we should all have the same" and "whoever contributes more should get more". */
function unfair(t: Town, p: Person, meanSkill: number): number {
  let gap = 0, n = 0;
  for (const i of p.friends) { // people compare themselves with those they know, not with statistics
    const q = t.person(i);
    if (q.alive && q.here) { gap += Math.max(0, q.cash - p.cash) / (q.cash + p.cash + 1); n++; }
  }
  const less = n ? gap / n : 0;
  const underpaid = t.policy.pay === 'equal' && p.job === 'worker' ? clamp((p.skill - meanSkill) / p.skill * 2) : 0;
  return (1 - p.desert) * less + p.desert * underpaid;
}

/** Body, mind, and opinion of the state. */
export function body(t: Town, d: Day): void {
  const { policy: P, assume: A } = t, { live, ritualDay, free, tax } = d;
  const visible = clamp(t.graft * (P.press ? 1 : 0.3));
  const force = A.resent * (0.09 * (P.crackdown ? 1 : 0) + 0.06 * (P.borders ? 1 : 0)
    + 0.5 * clamp((P.days * P.hours - 42) / 42, 0, 1.5) + Math.max(0, tax - 0.3) * 0.7);
  const rest = 0.004 * Math.sqrt(P.clinic * d.share / 60);
  let meanSkill = 1;
  if (t.on.fairness && P.pay === 'equal') { let s = 0, n = 0; for (const p of live) if (p.job === 'worker') { s += p.skill; n++; } if (n) meanSkill = s / n; }

  for (const p of live) {
    const poor = p.jail ? 0.3 : clamp(1 - p.cash / (t.price * FOOD * 28)); p.poor = poor;
    let attends = false;
    if (P.ritual > 0 && !p.jail) {
      attends = p.conform + 0.25 > 0.15 + 0.5 * t.r(p.id, 30) + p.griev * 0.4;
      if (!attends && t.r(p.id, 31) < 0.15) {
        const fine = Math.min(p.cash, 5); p.cash -= fine; t.treasury += fine;
        p.griev = clamp(p.griev + 0.02 * A.resent);
      }
      if (attends && t.r(p.id, 32) < 0.5) p.where = 'square';
    }
    let near = 0;
    for (const i of p.friends) { const q = t.person(i); if (q.alive && q.here && !q.jail) near++; }
    const tie = 0.1 + 0.058 * free * Math.min(1, near / 5) + (p.partner >= 0 ? 0.1 : 0)
      + (attends ? 0.13 * A.bonding * Math.sqrt(ritualDay) : 0) - (p.jail ? 0.2 : 0);
    p.belong += 0.03 * (clamp(tie) - p.belong);

    const strain = 0.08 + 0.35 * poor + 0.3 * p.fatigue + 0.25 * (1 - p.belong) + 0.15 * clamp(t.unsafe * 6) + 0.6 * p.shock + 0.1 * p.hate;
    p.stress += 0.12 * (clamp(strain) - p.stress); p.shock *= 0.985; p.hate *= 0.994;
    p.health = clamp(p.health + rest + 0.001 - 0.0065 * p.fatigue * p.fatigue * A.fatigue - 0.005 * p.stress
      - (p.hungry > 3 ? 0.012 : 0) - (p.age > 60 ? 0.0006 : 0), 0, 1);

    // `voice` is how much people mind having no say. Off, a competent autocrat is as legitimate as a parliament.
    const hard = 0.5 * poor + 0.3 * p.stress + 0.2 * p.fatigue;
    const trust = 0.78 - 0.75 * visible - 0.25 * clamp(t.unsafe * 6) - (P.rulers === 'appointed' ? 0.12 * A.voice : 0)
      - (P.courts ? 0 : 0.12 * A.voice) - (P.press ? 0 : 0.05 * A.voice) + 0.12 * (p.conform - 0.5)
      - (t.payCut ? 0.12 : 0) + (P.ubi > 0 ? 0.04 : 0);
    p.legit += 0.02 * (clamp(trust) - p.legit);
    let anger = hard * (1 - p.legit) + force * (1.25 - p.conform) + A.resent * 0.055 * ritualDay * clamp(1.3 - p.conform * 1.2);
    if (t.on.fairness) anger += 0.2 * A.fairness * unfair(t, p, meanSkill);
    p.griev += 0.035 * (clamp(anger) - p.griev);

    if (t.on.lifecycle) birthday(t, p);
    const base = 0.000006 * exp(Math.max(0, p.age - 30) * 0.062); // chance of natural death per day
    const frail = 1 - p.health;
    if (t.r(p.id, 33) < base * (1 + 6 * (frail * frail)) + (p.health < 0.06 ? 0.004 : 0)) {
      const e = t.note('death', p.name + ' died, aged ' + p.age, p, p.health < 0.2 ? 'poor health' : '');
      t.die(p, 'Died', e);
    }
  }
}

function birthday(t: Town, p: Person): void {
  if (t.day === 0 || (t.day + Math.floor(hash(t.seed, p.id, 7777, 16) * YEAR)) % YEAR) return;
  p.age++;
  if (p.age === 66 && !p.jail && (p.job === 'worker' || p.job === 'none' || p.job === 'police')) {
    t.quit(p); p.job = 'retired'; t.mem(p, 'Retired');
  }
}

