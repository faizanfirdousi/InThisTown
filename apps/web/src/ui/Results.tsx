import { MATTERS } from '@inthistown/engine';
import type { Metric, Week } from '@inthistown/engine';
import { METRIC_LABELS, value } from '../content/labels.ts';
import { Chart } from './Chart.tsx';
import { useSession } from './useSession.ts';

const CHARTS: Metric[] = ['gdp', 'well', 'crime', 'approve', 'says', 'gini', 'belong', 'tired', 'price', 'shortage', 'poor', 'stolen'];
const TABLE: Metric[] = [...CHARTS, 'perHour', 'health', 'unemp', 'treasury', 'pop'];
export const recent = (h: Week[], m: Metric, weeks = 8): number => { const s = h.slice(-weeks); return s.reduce((a, x) => a + x[m], 0) / (s.length || 1); };

export function Results() {
  const s = useSession(), A = s.mine.hist, B = s.ordinary.hist;
  const biggest = TABLE.map(m => { const a = recent(A, m), b = recent(B, m), t = Math.max(MATTERS[m].abs, MATTERS[m].rel * Math.abs(b)) || 1; return { m, a, b, size: Math.abs(a - b) / t }; })
    .filter(x => x.size >= 1 && x.m !== 'says').sort((x, y) => y.size - x.size).slice(0, 3);
  const say = !s.changes.length ? 'You haven’t changed anything, so the two towns are living identical lives.'
    : biggest.length ? 'Compared with the ordinary town over the last 8 weeks: ' + biggest.map(x => `${METRIC_LABELS[x.m].name.toLowerCase()} ${x.a > x.b ? 'up' : 'down'} from ${value(x.m, x.b)} to ${value(x.m, x.a)}`).join('; ') + '.'
      : 'No difference worth mentioning from the ordinary town in the last 8 weeks.';
  return <section aria-labelledby="h-results"><h2 id="h-results">What your rule is doing</h2><p className="say">{say}</p>
    <p className="soft">This is one town, so it is a story and not yet evidence. The Test tab repeats it with many towns.</p>
    <p className="legend"><span><i className="l-mine" />Your town</span><span><i className="l-ordinary" />Ordinary town</span><span><i className="l-mark" />A decision</span></p>
    <div className="charts">{CHARTS.map(m => <Chart key={m} metric={m} mine={A} ordinary={B} marks={s.changes.map(c => c.day)} />)}</div>
    <details><summary>All figures as a table</summary><div className="scroll"><table><thead><tr><th scope="col">Last 8 weeks</th><th scope="col">Yours</th><th scope="col">Ordinary</th></tr></thead>
      <tbody>{TABLE.map(m => <tr key={m}><th scope="row">{METRIC_LABELS[m].name}</th><td>{value(m, recent(A, m))}</td><td>{value(m, recent(B, m))}</td></tr>)}</tbody></table></div></details>
  </section>;
}
