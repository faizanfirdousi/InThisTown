import type { Day, Town } from '../town.ts';
import type { Person } from '../types.ts';
import { clamp, pow } from '../math.ts';

/** The share of their own work a person gets to keep, from 0 to 1. This is a fact about the
    institution, not a guess. What people do about it is the guess (the `incentive` assumption). */
export function stake(t: Town, p: Person): number {
  const { owners, pay } = t.policy;
  const own = pay === 'skill' ? 0.5 : 0;
  const staff = p.firm >= 0 ? t.firm(p.firm).staff : p.owns >= 0 ? t.firm(p.owns).staff : 0;
  return owners === 'coop' ? own + 0.5 / (staff + 1) : own;
}

/** Selfish, unattached people ease off when effort isn't rewarded. Others work for the group. */
function effort(t: Town, p: Person): number {
  if (!t.on.effort || (p.job === 'owner' && t.policy.owners === 'private')) return 1;
  const gap = (0.5 - stake(t, p)) / 0.5, slack = clamp(1.1 - 0.6 * p.empathy - 0.6 * p.belong);
  return 1 - 0.35 * t.assume.incentive * gap * slack;
}

/** Average worker's full-day pay: what everyone gets under equal pay. */
export function equalWage(t: Town): number {
  let total = 0, n = 0;
  for (const p of t.people) if (p.alive && p.here && p.job === 'worker') { total += t.firm(p.firm).wage * p.skill; n++; }
  return Math.max(t.policy.minWage, n ? total / n : t.price * 2);
}

export function work(t: Town, d: Day): void {
  const { policy: P, assume: A } = t, { hrs, workday, ritualDay, tax } = d;
  const load = pow(hrs / 8, 1.6), equal = P.pay === 'equal' ? equalWage(t) : 0;
  for (const f of t.firms) f.out = 0;
  for (const p of d.live) {
    p.protesting = false; p.where = 'home';
    if (p.jail > 0) {
      p.jail--; p.where = 'jail'; p.fatigue *= 0.93;
      if (p.jail === 0) { p.where = 'home'; if (t.on.lifecycle && p.age > 65 && p.job === 'none') p.job = 'retired'; t.mem(p, 'Released from jail'); }
      continue;
    }
    let worked = false;
    if (workday && (p.job === 'worker' || p.job === 'owner') && t.r(p.id, 1) > 0.01 + 0.12 * Math.max(0, 0.6 - p.health) + 0.06 * p.fatigue * A.fatigue) {
      worked = true; p.where = 'work';
      const able = clamp(1 - 0.66 * A.fatigue * pow(p.fatigue, 1.5), 0.08) * (0.55 + 0.45 * p.health) * (1.08 - 0.25 * p.stress);
      const made = 3.35 * p.skill * hrs / 8 * able * effort(t, p);
      d.hours += hrs;
      const f = t.firm(p.job === 'owner' ? p.owns : p.firm); f.out += made; d.made += made;
      // A private owner lives on profit. A manager of a state firm is on the payroll like anyone else.
      if (p.job === 'worker' || P.owners === 'state') {
        const due = Math.max(P.minWage, equal || f.wage * p.skill) * hrs / 8;
        if (P.owners === 'state' && f.cash < due) { // the state stands behind its own firms
          const aid = Math.min(due - Math.max(0, f.cash), Math.max(0, t.treasury)); t.treasury -= aid; f.cash += aid;
        }
        const pay = Math.min(due, Math.max(0, f.cash));
        f.cash -= pay; p.cash += pay * (1 - tax); t.treasury += pay * tax;
        if (pay < due * 0.5) p.shock = clamp(p.shock + 0.03);
      }
    } else if (workday && (p.job === 'police' || p.job === 'official')) {
      worked = true; p.where = p.job === 'police' ? 'beat' : 'hall'; d.hours += hrs;
    }
    p.fatigue = clamp((p.fatigue + (worked ? 0.062 * load : 0) + 0.004 * ritualDay) * (workday && worked ? 0.92 : 0.78));
  }
}
