import type { Day, Town } from '../town.ts';
import type { Person } from '../types.ts';
import { BASE_PRICE, FIRMS, FOOD } from '../config.ts';
import { clamp, hash } from '../math.ts';

/** Food first, then everything else with the time and money left. */
export function market(t: Town, d: Day): void {
  const { policy: P } = t, { live, workday } = d, price = t.price;
  t.stock = t.stock * 0.97 + d.made;
  let sold = 0, wanted = 0, asked = 0, avail = t.stock, revenue = 0;
  const spendTime = 0.45 + 0.07 * d.free;

  const from = t.on.queue ? Math.floor(hash(t.seed, 0, t.day, 110) * live.length) : 0;
  const queue: Person[] = from ? [...live.slice(from), ...live.slice(0, from)] : live;

  for (const p of queue) {
    if (p.jail) continue;
    const onHand = avail / Math.max(1, live.length) * 3;
    const free = P.freeFood && t.treasury > FOOD * price; // the state pays the bill while it can
    const can = Math.min(FOOD, free ? FOOD : p.cash / price, onHand);
    wanted += FOOD; asked += free ? FOOD : Math.min(FOOD, p.cash / price);
    if (free) t.treasury -= can * price; else p.cash -= can * price;
    revenue += can * price; sold += can; avail -= can;
    if (can < FOOD * 0.7) { p.hungry++; if (p.hungry === 4) t.mem(p, onHand < FOOD * 0.7 ? 'Went hungry. The market was empty' : 'Could not afford enough food'); }
    else p.hungry = Math.max(0, p.hungry - 2);
  }
  for (const p of queue) {
    if (p.jail) continue;
    const spare = Math.max(0, p.cash / price - 9), want = 0.044 * spendTime * spare / (1 + spare / 1200);
    wanted += want; asked += want;
    const got = Math.min(want, Math.max(0, avail) * 0.05 + 0.2, Math.max(0, avail));
    p.cash -= got * price; revenue += got * price; sold += got; avail -= got;
    if (!workday && want > 0.4 && t.r(p.id, 20) < 0.4) p.where = 'market';
  }
  t.stock = Math.max(0, avail);
  for (const f of t.firms) f.cash += revenue / FIRMS;
  if (!P.fixedPrices) {
    const goal = Math.max(120, wanted * 1.8);
    t.price = clamp(price * (1 + 0.008 * clamp((goal - t.stock) / goal, -1, 1)), 0.5, 500);
  }
  t.week.gdp += sold * BASE_PRICE; t.week.wanted += asked; t.week.missed += Math.max(0, asked - sold);
}
