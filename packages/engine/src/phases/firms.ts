import type { Day, Town } from '../town.ts';
import { FIRMS } from '../config.ts';
import { clamp, hash } from '../math.ts';

/** Once a week: hiring, firing, wages, and who gets the profit. */
export function firms(t: Town, d: Day): void {
  const P = t.policy, { live, tax } = d;
  const seekers = live.filter(p => p.job === 'none' && !p.jail && p.age <= 65);
  const force = live.filter(p => p.job === 'worker').length + seekers.length;
  const idle = force ? seekers.length / force : 0; t.unemp = idle;
  for (const f of t.firms) {
    const payroll = Math.max(1, f.staff * f.wage * P.days * P.hours / 8);
    const backing = P.owners === 'state' ? Math.max(0, t.treasury) / FIRMS : 0;
    if (idle < 0.05) f.wage *= 1.01; else if (idle > 0.1) f.wage *= 0.99;
    if (f.cash < payroll * 1.6) f.wage *= 0.985;
    f.wage += 0.3 * (0.6 * t.price * 3.2 - f.wage);
    f.wage = Math.max(1, f.wage);
    if (f.cash + backing < payroll * 1.0 && f.staff > 3) {
      const staff = live.filter(p => p.firm === f.id).sort((a, b) => a.skill - b.skill);
      for (let k = 0; k < Math.ceil(f.staff * 0.08); k++) { // about one in twelve, checked again after each
        const p = staff[k]; if (!p) break;
        t.quit(p); p.shock = clamp(p.shock + 0.2);
        const e = t.note('laidoff', p.name + ' was laid off', p, 'the firm could not cover its wages');
        t.mem(p, 'Laid off', e); if (e >= 0) p.marks.money = e;
      }
    } else if (f.cash + backing > payroll * 1.8 && seekers.length) {
      for (let k = 0; k < 2 && seekers.length; k++) {
        const i = Math.floor(hash(t.seed, f.id, t.day, 40 + k) * seekers.length), p = seekers.splice(i, 1)[0]!;
        if (p.crimes && t.r(p.id, 41) < 0.5) continue;
        p.job = 'worker'; p.firm = f.id; f.staff++; t.mem(p, 'Found a job');
      }
    }
    const spare = f.cash - payroll * 2.5;
    if (spare > 0) shareProfit(t, d, f.id, spare * 0.35);
  }
  for (const p of live) if (p.job === 'worker' && t.r(p.id, 42) < 0.006) { t.quit(p); t.mem(p, 'Left their job'); }

  function shareProfit(t: Town, d: Day, id: number, profit: number): void {
    const f = t.firm(id), owner = t.person(f.owner);
    f.cash -= profit;
    if (P.owners === 'state') { t.treasury += profit; return; }
    if (P.owners === 'coop') {
      const members = d.live.filter(p => p.firm === id || p.owns === id);
      if (members.length) { for (const p of members) p.cash += profit * (1 - tax) / members.length; t.treasury += profit * tax; return; }
    }
    if (P.owners === 'private' && owner.alive && owner.here) { owner.cash += profit * (1 - tax); t.treasury += profit * tax; return; }
    t.treasury += profit;
  }
}
