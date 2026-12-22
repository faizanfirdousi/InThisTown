import type { Metric, Week } from '@inthistown/engine';
import { useEffect, useRef, useState } from 'react';
import { METRIC_LABELS, date, value } from '../content/labels.ts';

export function useWidth<T extends Element>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null), [w, setW] = useState(0);
  useEffect(() => { const o = new ResizeObserver(e => setW(Math.round(e[0]!.contentRect.width))); o.observe(ref.current!); return () => o.disconnect(); }, []);
  return [ref, w];
}

const H = 120, FLOOR = H - 18;
export function Chart({ metric, mine, ordinary, marks }: { metric: Metric; mine: Week[]; ordinary: Week[]; marks: number[] }) {
  const [ref, w] = useWidth<SVGSVGElement>(), [hover, setHover] = useState<number | null>(null), n = Math.min(mine.length, ordinary.length), { name, help } = METRIC_LABELS[metric];
  const at = hover === null ? n - 1 : Math.max(0, Math.min(n - 1, Math.round(hover * (n - 1)))), a = mine[at], b = ordinary[at];
  let body = null;
  if (w && a && b) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const p = mine[i]![metric], q = ordinary[i]![metric]; lo = Math.min(lo, p, q); hi = Math.max(hi, p, q); }
    const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.03, 0.5); hi += pad; lo = metric === 'gdp' || metric === 'crime' ? 0 : Math.max(0, lo - pad);
    if (metric === 'approve' || metric === 'says') { lo = 0; hi = 100; } // the same scale, because the gap between them is the point

    const x = (i: number) => n < 2 ? w - 8 : 2 + i / (n - 1) * (w - 10), y = (v: number) => FLOOR - (v - lo) / (hi - lo) * (H - 26), every = Math.max(1, Math.floor(n / w));
    const line = (s: Week[]) => { let d = ''; for (let i = 0; i < n; i++) if (i % every === 0 || i === n - 1) d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(s[i]![metric]).toFixed(1); return d; };
    body = <>
      <line className="axis" x1={0} x2={w} y1={FLOOR} y2={FLOOR} /><text x={0} y={H - 3}>Start</text><text x={w} y={H - 3} textAnchor="end">Now</text>
      {marks.map(d => d / 7 - 1).filter(i => i > 0 && i < n - 1).map(i => <line key={i} className="mark" x1={x(i)} x2={x(i)} y1={4} y2={FLOOR} />)}
      <path className="ordinary" d={line(ordinary)} /><path className="mine" d={line(mine)} />
      {hover !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={4} y2={FLOOR} />}
      <circle className="ordinary-dot" cx={x(at)} cy={y(b[metric])} r={4} /><circle className="mine-dot" cx={x(at)} cy={y(a[metric])} r={4.5} />
    </>;
  }
  const move = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); setHover((e.clientX - r.left) / r.width); };
  return <figure className="chart"><figcaption><h3>{name}</h3>{help && <small>{help}</small>}
    {a && b ? <p className="num"><b>{value(metric, a[metric])}</b> vs {value(metric, b[metric])}{hover !== null && ', ' + date(a.day - 1).toLowerCase()}</p> : <p>First figures arrive after a week.</p>}</figcaption>
    <svg ref={ref} role="img" aria-label={`${name} over time, your town and the ordinary town. The table below has the figures.`} height={H} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>{body}</svg></figure>;
}
