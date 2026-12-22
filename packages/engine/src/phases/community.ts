import type { Day, Town } from '../town.ts';
import { reasons } from '../town.ts';
import { clamp } from '../math.ts';

/** Every ten days: pairing up, splitting up, making friends, leaving town. */
export function community(t: Town, d: Day): void {
  const { free } = d;
  for (const p of d.live) {
    if (!p.alive || p.jail) continue;
    if (p.partner < 0 && p.friends.length && t.r(p.id, 60) < 0.05 * free / 8) {
      const q = t.person(p.friends[Math.floor(t.r(p.id, 61) * p.friends.length)]!);
      if (q.alive && q.here && !q.jail && q.partner < 0 && Math.abs(q.age - p.age) < 16) {
        p.partner = q.id; q.partner = p.id;
        if (!q.friends.includes(p.id)) q.friends.push(p.id);
        const e = t.note('pair', p.name + ' and ' + q.name + ' moved in together', p, '', q);
        t.mem(p, 'Moved in with ' + q.name, e); t.mem(q, 'Moved in with ' + p.name, e);
      }
    } else if (p.partner >= 0 && p.stress > 0.55 && t.r(p.id, 62) < 0.03) {
      const q = t.person(p.partner);
      q.partner = -1; p.partner = -1; p.shock = clamp(p.shock + 0.25); q.shock = clamp(q.shock + 0.25);
      const e = t.note('split', p.name + ' and ' + q.name + ' split up', p, 'stress', q, [p.marks.blow, p.poor > 0.12 ? p.marks.money : -1]);
      t.mem(p, 'Split up with ' + q.name, e); t.mem(q, 'Split up with ' + p.name, e);
      if (e >= 0) { p.marks.blow = e; q.marks.blow = e; }
    }
    if (p.friends.length < 5 && t.r(p.id, 63) < 0.04 * free) t.befriend(p, p.friends.length + 1);
    if (!t.policy.borders && p.griev > 0.2 + 0.25 * p.belong && p.cash > t.price * 6 && t.r(p.id, 64) < 0.1) {
      p.here = false; t.count.left++; t.minted -= p.cash;
      const e = t.note('left', p.name + ' left town for good', p, reasons([[p.poor, 'poverty'], [p.griev, 'anger at the government'], [p.fatigue - 0.3, 'exhaustion'], [0.4 - p.belong, 'loneliness']]), null, [p.marks.blow, p.poor > 0.12 ? p.marks.money : -1]);
      t.mem(p, 'Left town', e); t.gone(p);
      if (p.partner >= 0) { const q = t.person(p.partner); q.partner = -1; q.shock = 0.4; if (e >= 0) q.marks.blow = e; p.partner = -1; }
    }
  }
}
