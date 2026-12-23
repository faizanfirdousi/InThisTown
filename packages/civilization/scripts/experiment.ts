/* Starts the same towns under different conditions and compares what becomes of them.
   pnpm experiment [towns per condition] [days]
   People follow habits here, as in Fast forward, so this shows how the rules of the town work, not how AI people would choose. */
import { Civilization, DemoMind, HabitMind, Reform } from '../src/index.ts';
import type { Announcement } from '../src/index.ts';

const TOWNS = Number(process.argv[2] ?? 8), DAYS = Number(process.argv[3] ?? 60), rule = (text: string, more: Partial<Announcement>): Announcement => ({ text, paper: true, speech: true, notice: true, ...more, ...(more.form ? { form: Reform.parse(more.form) } : {}) }); // a wrong option stops here
const START: [string, Announcement[]][] = [
  ['As it is', []],
  ['Tax on pay 50%', [rule('Tax on pay is 50%', { settings: { tax: 50 } })]],
  ['No tax, no help', [rule('There is no tax and no help', { settings: { tax: 0, benefit: 0 } })]],
  ['Workers own it', [rule('The people who work there own shops, farms and the factory', { form: { owners: 'shared' } })]],
  ['Town owns it', [rule('The town owns shops, farms and the factory', { form: { owners: 'state' } })]],
  ['Elected council', [rule('The people elect a council', { form: { rule: 'elected' } })]],
];
const ROWS = ['Acts that matter', 'Kinds of acts', 'Groups started', 'Groups that last', 'Goals reached', 'Goals given up', 'New beliefs', 'Richer or poorer', 'Deals', 'Strikes', 'Savings', 'Rich-poor gap', 'Hungry'] as const;
async function live(seed: number, says: Announcement[]): Promise<number[]> {
  const t = new Civilization({ seed, size: 60, families: true, births: true, focus: 12 }), m = new HabitMind(() => t, new DemoMind()); for (const a of says) t.announce(a); for (let i = 0; i < DAYS * 3; i++) await t.step(m);
  const f = t.agency.report(DAYS), n = t.figures(t.day - 1), old = t.history.slice(-20); return [f.real ?? 0, f.ways ?? 0, f.started, f.lasting ?? 0, f.reached, f.dropped, f.changed, f.mobility ?? 0, f.deals, t.events.filter(e => e.kind === 'strike' && / called a strike /.test(e.text)).length, n.wealth, n.gap, old.reduce((a, d) => a + d.hungry, 0) / Math.max(1, old.length)];
}
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length, out: { name: string; mean: number[]; spread: number[] }[] = [];
for (const [name, says] of START) { const all: number[][] = []; for (let s = 1; s <= TOWNS; s++) all.push(await live(s, says)); const col = ROWS.map((_, i) => all.map(x => x[i]!)); out.push({ name, mean: col.map(mean), spread: col.map(c => { const m = mean(c); return Math.sqrt(mean(c.map(x => (x - m) ** 2)) * TOWNS / Math.max(1, TOWNS - 1) / TOWNS); }) }); }
const one = (x: number) => x.toFixed(1), base = out[0]!;
console.log(`${TOWNS} towns for each start, ${DAYS} days each. A star marks a difference from the first column that is probably more than luck.\n`);
console.log(['', ...out.map(o => o.name)].map((x, i) => i ? x.padStart(17) : x.padEnd(18)).join(''));
ROWS.forEach((r, i) => console.log(r.padEnd(18) + out.map((o, k) => (one(o.mean[i]!) + (k && Math.abs(o.mean[i]! - base.mean[i]!) > 2.5 * Math.hypot(o.spread[i]!, base.spread[i]!) ? '*' : ' ')).padStart(17)).join('')));
