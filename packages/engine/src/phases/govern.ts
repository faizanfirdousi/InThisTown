import type { Day, Town } from '../town.ts';
import type { Person } from '../types.ts';
import { BASE_PRICE, FIRMS } from '../config.ts';
import { clamp } from '../math.ts';
import { equalWage } from './work.ts';

/** Days of spending a careful council keeps in hand before it spends a surplus. */
const RESERVE_DAYS = 60;

/** Public pay, pensions and the clinic. When the money runs out, everyone's share is cut. */
export function govern(t: Town, d: Day): void {
  const P = t.policy, { live } = d;
  if (P.print && live.length) { for (const p of live) p.cash += P.print / live.length; t.minted += P.print; }
  const index = t.price / BASE_PRICE;
  const flat = P.pay === 'equal' ? equalWage(t) * P.days / 7 * P.hours / 8 : 0;
  const salary = (p: Person) => p.job === 'police' ? (flat || index * 6.4) : p.job === 'official' ? (flat || index * 10.3)
    : p.job === 'retired' ? index * 5 : p.job === 'none' ? index * 3 : 0;
  const due = (p: Person) => p.jail ? 0 : P.ubi + salary(p);
  let need = P.clinic * index;
  for (const p of live) need += due(p);
  d.share = need > 0 ? clamp(t.treasury / need) : 1;
  t.payCut = d.share < 0.7;
  t.treasury -= need * d.share;
  for (const p of live) p.cash += due(p) * d.share;
  for (const f of t.firms) f.cash += P.clinic * index * d.share / FIRMS; // clinic staff are paid through the firms

  // A treasury that only ever fills up drains the town of money. What happens to a surplus is a decision.
  if (P.surplus !== 'hoard' && live.length) {
    const extra = Math.max(0, t.treasury - need * RESERVE_DAYS) * 0.05;
    if (extra > 0) {
      t.treasury -= extra;
      if (P.surplus === 'works') for (const f of t.firms) f.cash += extra / FIRMS;
      else for (const p of live) p.cash += extra / live.length;
    }
  }
}
