import { useState } from 'react';
import { useWidth } from '../ui/Chart.tsx';
import type { Town } from './api.ts';

type Key = Exclude<keyof Town['now'], 'day' | 'people'>;
const whole = (x: number) => Math.round(x).toLocaleString('en'), one = (x: number) => x.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), pc = (x: number) => whole(x) + '%', of10 = (x: number) => one(x) + ' of 10';
/** `daily` figures only exist once a day is over. `top` fixes the scale where it has a natural end. */
const SHOWN: [string, [Key, string, string, (x: number) => string, { daily?: boolean; top?: number }?][]][] = [
  ['Work and money', [['work', 'In work', 'Share of people who could work and do', pc, { top: 100 }], ['output', 'Economy', 'Crowns of work done per person per day', one, { daily: true }], ['wealth', 'Savings', 'Crowns the average person has', whole], ['gap', 'Inequality', '0 is everyone the same, 100 is one person owning everything', whole, { top: 100 }], ['poor', 'Poverty', 'Share who can’t pay for three days of food', pc, { top: 100 }], ['treasury', 'Treasury', 'Crowns the ruler has to spend', whole]]],
  ['Life', [['development', 'Development', 'Health, schooling and savings in one score out of 100', whole, { top: 100 }], ['health', 'Health', 'Average, out of 100', whole, { top: 100 }], ['school', 'Schooling', 'Average, out of 100', whole, { top: 100 }], ['hungry', 'Hunger', 'Share who went to bed hungry', pc, { top: 100 }], ['food', 'Food in store', 'Days it would last', one]]],
  ['Trust and order', [['priv', 'Really like you', 'What people think in private', of10, { top: 10 }], ['pub', 'Say they like you', 'What people tell others', of10, { top: 10 }], ['crimes', 'Crimes', 'Per day', whole, { daily: true }], ['protests', 'Protesters', 'Per day', whole, { daily: true }], ['jailed', 'In jail', 'People', whole]]],
];
const H = 74, FLOOR = H - 4;

function Trend({ k, name, help, show, daily, top, town }: { k: Key; name: string; help: string; show: (x: number) => string; daily?: boolean; top?: number; town: Town }) {
  const [ref, w] = useWidth<SVGSVGElement>(), [hover, setHover] = useState<number | null>(null), first = town.history[0]!.day;
  const line = [...town.history.filter(h => !daily || h.day > 0).map(h => ({ day: h.day, v: h[k] })), ...(daily ? [] : [{ day: town.day, v: town.now[k] }])], n = line.length, at = hover === null ? n - 1 : Math.round(hover * (n - 1)), p = line[at], start = line[0];
  let body = null;
  if (w && n > 1) {
    const vs = line.map(l => l.v), span = Math.max(...vs) - Math.min(...vs), hi = Math.min(top ?? Infinity, Math.max(...vs) + span * 0.15 + 1), lo = Math.max(0, Math.min(...vs) - span * 0.15 - 1), x = (i: number) => 3 + i / (n - 1) * (w - 10), y = (v: number) => FLOOR - 4 - (v - lo) / (hi - lo || 1) * (H - 16);
    const marks = [...new Set(town.laws.map(l => l.day))].map(d => line.findIndex(l => l.day >= d)).filter(i => i >= 0);
    body = <><line className="axis" x1={0} x2={w} y1={FLOOR} y2={FLOOR} />{marks.map(i => <line key={i} className="mark" x1={x(i)} x2={x(i)} y1={2} y2={FLOOR} />)}<path className="mine" d={line.map((l, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(l.v).toFixed(1)).join('')} />{hover !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={2} y2={FLOOR} />}<circle className="mine-dot" cx={x(at)} cy={y(p!.v)} r={4.5} /></>;
  }
  const move = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
  return <figure className="trend"><figcaption><h3>{name}</h3><p className="num"><b>{p ? show(p.v) : 'After day 1'}</b>{p && hover !== null ? ` on day ${p.day}` : p && start && n > 1 && show(p.v) !== show(start.v) ? ` was ${show(start.v)}` : ''}</p><small>{help}</small></figcaption>
    <svg ref={ref} role="img" aria-label={`${name} since day ${first}. The table below has the figures.`} height={H} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>{body}</svg></figure>;
}

export function Numbers({ town }: { town: Town }) {
  const all = SHOWN.flatMap(([, list]) => list), days = town.history.filter(h => h.day > 0).slice(-30).reverse();
  return <section aria-label="Numbers"><p className="soft">Dotted lines are days you made or removed a rule. Point at a line to see a day.</p>
    {SHOWN.map(([title, list]) => <div key={title}><h2>{title}</h2><div className="trends">{list.map(([k, name, help, show, o]) => <Trend key={k} k={k} name={name} help={help} show={show} {...o} town={town} />)}</div></div>)}
    <h2>Who is doing how</h2><p className="soft">A rule can help one group and hurt another.</p>
    {town.society.map(s => <div className="scroll" key={s.title} tabIndex={0} role="group" aria-label={s.title}><table className="groups"><thead><tr><th scope="col">{s.title}</th><th scope="col">People</th><th scope="col">In work</th><th scope="col">Savings</th><th scope="col">Like you</th><th scope="col">In jail</th></tr></thead><tbody>{s.groups.map(g => <tr key={g.name}><th scope="row">{g.name === 'no faith' ? 'No faith' : g.name}{g.hidden > 0 && s.title === 'Religion' && <small>{g.hidden} hiding it</small>}</th><td>{g.people}</td><td>{g.people ? pc(g.work) : ''}</td><td>{g.people ? whole(g.wealth) : ''}</td><td>{g.people ? one(g.priv) : ''}</td><td>{g.jailed}</td></tr>)}</tbody></table></div>)}
    {days.length > 0 && <details><summary>All figures, day by day</summary><div className="scroll" tabIndex={0} role="group" aria-label="Figures by day"><table className="groups"><thead><tr><th scope="col">Day</th>{all.map(([k, name]) => <th scope="col" key={k}>{name}</th>)}</tr></thead><tbody>{days.map(d => <tr key={d.day}><th scope="row">{d.day}</th>{all.map(([k, , , show]) => <td key={k}>{show(d[k])}</td>)}</tr>)}</tbody></table></div></details>}
    <details><summary>Who are these groups?</summary><p className="soft">All of them are invented for this town.</p>{town.society.slice(0, 3).map(s => <div key={s.title}><h3>{s.title}</h3><ul>{s.groups.map(g => <li key={g.name}><b>{g.name === 'no faith' ? 'No faith' : g.name}</b>: {g.about}</li>)}</ul></div>)}</details></section>;
}
