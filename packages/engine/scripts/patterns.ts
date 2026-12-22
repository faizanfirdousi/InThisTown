/* A look at whether the ordinary town stays ordinary. Usage: node patterns.ts [years] [seeds] */
import { Town } from '../src/town.ts';
import type { Metric } from '../src/types.ts';
const years = Number(process.argv[2] ?? 10), seeds = Number(process.argv[3] ?? 10);
const keys: Metric[] = ['gdp', 'perHead', 'pop', 'price', 'treasury', 'unemp', 'crime', 'well', 'tired', 'belong', 'approve', 'gini', 'poor', 'stolen', 'shortage'];
const table: Record<string, Record<string, number>> = {};
const towns = Array.from({ length: seeds }, (_, s) => new Town(1000 + s, { policy: JSON.parse(process.argv[4] ?? '{}'), mechanisms: JSON.parse(process.argv[5] ?? '{}'), assume: JSON.parse(process.argv[6] ?? '{}') }));
let leak = 0;
for (let y = 1; y <= years; y++) {
  const row: Record<string, number> = {};
  for (const t of towns) { t.run(360); const h = t.hist.slice(-51); for (const k of keys) row[k] = (row[k] ?? 0) + h.reduce((a, x) => a + x[k], 0) / h.length / seeds; leak = Math.max(leak, Math.abs(t.money() - t.startMoney - t.minted)); }
  const all = towns.map(t => t.residents());
  row.age = all.reduce((a, L) => a + L.reduce((b, p) => b + p.age, 0) / L.length, 0) / seeds;
  row.retired = all.reduce((a, L) => a + L.filter(p => p.job === 'retired').length, 0) / seeds;
  row.left = towns.reduce((a, t) => a + t.count.left, 0) / seeds; row.falls = towns.reduce((a, t) => a + t.count.falls, 0); row.votedOut = towns.reduce((a, t) => a + t.count.votedOut, 0);
  table['year ' + y] = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Math.round(v * 10) / 10]));
}
console.table(table); console.log('largest money leak:', leak.toExponential(2));
