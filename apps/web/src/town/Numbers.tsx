import { useState } from 'react';
import { useWidth } from '../ui/Chart.tsx';
import type { Town } from './api.ts';

type Key = Exclude<keyof Town['now'], 'day' | 'people' | 'children'>;
const whole = (x: number) => Math.round(x).toLocaleString('en'), one = (x: number) => x.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), pc = (x: number) => whole(x) + '%', of10 = (x: number) => one(x) + ' of 10';
/** `daily` figures only exist once a day is over. `top` fixes the scale where it has a natural end. */
export const SHOWN: [string, [Key, string, string, (x: number) => string, { daily?: boolean; top?: number }?][]][] = [
  ['Work and money', [['work', 'Employment', 'How many people have a job', pc, { top: 100 }], ['output', 'Economy', 'Coins earned per person each day', one, { daily: true }], ['wealth', 'Savings', 'Coins an average person has', whole], ['gap', 'Gap between rich and poor', '0: all have the same. 100: one person has everything', whole, { top: 100 }], ['poor', 'Poverty', 'People who can’t pay for 3 days of food', pc, { top: 100 }], ['treasury', 'Town money', 'Coins you can spend', whole]]],
  ['Life', [['development', 'Development', 'Health, school and savings together, out of 100', whole, { top: 100 }], ['health', 'Health', 'Average, out of 100', whole, { top: 100 }], ['school', 'School', 'How much people have learned, out of 100', whole, { top: 100 }], ['pupils', 'Children at school', 'Children from 6 to 17 who go to school', pc, { top: 100 }], ['hungry', 'Hunger', 'People who went to bed hungry', pc, { top: 100 }], ['food', 'Food in store', 'How many days it will last', one]]],
  ['Trust and order', [['priv', 'Really like you', 'What people think but don’t say', of10, { top: 10 }], ['pub', 'Say they like you', 'What people tell others', of10, { top: 10 }], ['crimes', 'Crimes', 'Per day', whole, { daily: true }], ['protests', 'Protesters', 'Per day', whole, { daily: true }], ['jailed', 'In jail', 'People', whole]]],
];
const H = 74, FLOOR = H - 4;

/** One line over time, with the value now. */
export function Spark({ name, help, points: line, show, top, laws = [] }: { name: string; help: string; points: { day: number; v: number }[]; show: (x: number) => string; top?: number; laws?: number[] }) {
  const [ref, w] = useWidth<SVGSVGElement>(), [hover, setHover] = useState<number | null>(null), n = line.length, at = hover === null ? n - 1 : Math.round(hover * (n - 1)), p = line[at], start = line[0];
  let body = null;
  if (w && n > 1) {
    const vs = line.map(l => l.v), span = Math.max(...vs) - Math.min(...vs), hi = Math.min(top ?? Infinity, Math.max(...vs) + span * 0.15 + 1), lo = Math.max(0, Math.min(...vs) - span * 0.15 - 1), x = (i: number) => 3 + i / (n - 1) * (w - 10), y = (v: number) => FLOOR - 4 - (v - lo) / (hi - lo || 1) * (H - 16);
    const marks = [...new Set(laws)].map(d => line.findIndex(l => l.day >= d)).filter(i => i >= 0);
    body = <><line className="axis" x1={0} x2={w} y1={FLOOR} y2={FLOOR} />{marks.map(i => <line key={i} className="mark" x1={x(i)} x2={x(i)} y1={2} y2={FLOOR} />)}<path className="mine" d={line.map((l, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(l.v).toFixed(1)).join('')} />{hover !== null && <line className="cross" x1={x(at)} x2={x(at)} y1={2} y2={FLOOR} />}<circle className="mine-dot" cx={x(at)} cy={y(p!.v)} r={4.5} /></>;
  }
  const move = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
  return <figure className="trend"><figcaption><h3>{name}</h3><p className="num"><b>{p ? show(p.v) : 'After day 1'}</b>{p && hover !== null ? ` on day ${p.day}` : p && start && n > 1 && show(p.v) !== show(start.v) ? ` was ${show(start.v)}` : ''}</p><small>{help}</small></figcaption>
    <svg ref={ref} role="img" aria-label={`${name} since day ${start?.day ?? 0}${p ? `, now ${show(p.v)}` : ''}`} height={H} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>{body}</svg></figure>;
}

function Trend({ k, daily, town, ...o }: { k: Key; name: string; help: string; show: (x: number) => string; daily?: boolean; top?: number; town: Town }) {
  return <Spark {...o} laws={town.laws.map(l => l.day)} points={[...town.history.filter(h => !daily || h.day > 0).map(h => ({ day: h.day, v: h[k]! })), ...(daily ? [] : [{ day: town.day, v: town.now[k]! }])]} />;
}

/** Not how much people do, but how much of it changes something. */
function Free({ town }: { town: Town }) {
  const f = town.freedom, n = (x: number | null, show: (x: number) => string) => x === null ? '?' : show(x);
  const list: [string, string, string][] = [['Things that matter', n(f.real, x => `${whole(x)} of 100`), 'Times someone got to choose, and changed something real'], ['Their own idea', n(f.own, pc), 'Of those, how many came from them and not from a sudden urge'], ['Different things', n(f.ways, one), 'How many kinds of things people really do. Higher is more varied'], ['Groups started', whole(f.started), f.lasting === null ? 'By people in this town' : `${pc(f.lasting)} of the older ones are still there`], ['Goals reached', whole(f.reached), `${f.dropped} given up, ${f.active} people have a goal now`], ['New beliefs', whole(f.changed), 'People who now believe something else, because of what happened to them'], ['Richer or poorer', n(f.mobility, pc), 'Adults who moved up or down by money in 20 days'], ['Deals made', whole(f.deals), f.kept === null ? 'Between two people' : `${pc(f.kept)} were kept`]];
  return <><h2>How free people are</h2><p className="soft">Counted by the town over the last {f.days === 1 ? 'day' : `${f.days} days`}, not told by people. {!town.aware && 'People here will start to plan and build things when they next think.'}</p><dl className="stats free num">{list.map(([k, v, help]) => <div key={k}><dt>{k}</dt><dd>{v}<small>{help}</small></dd></div>)}</dl></>;
}

export function Numbers({ town }: { town: Town }) {
  const all = SHOWN.flatMap(([, list]) => list).filter(([k]) => k !== 'pupils' || town.stats.families), days = town.history.filter(h => h.day > 0).slice(-30).reverse();
  return <section aria-label="Numbers"><p className="soft">A dotted line is a day when you made or removed a rule. Touch a line to see that day.</p>
    {town.stats.born && <p>Since day 1, {town.stats.born.babies} {town.stats.born.babies === 1 ? 'baby was' : 'babies were'} born and {town.stats.born.died} {town.stats.born.died === 1 ? 'person has' : 'people have'} died.</p>}
    {SHOWN.map(([title, list]) => <div key={title}><h2>{title}</h2><div className="trends">{list.filter(([k]) => town.now[k] !== null && (k !== 'pupils' || town.stats.families)).map(([k, name, help, show, o]) => <Trend key={k} k={k} name={name} help={help} show={show} {...o} town={town} />)}</div></div>)}
    <Free town={town} />
    <h2>How each group is doing</h2><p className="soft">A rule can help one group and hurt another.</p>
    {town.society.map(s => <div className="scroll" key={s.title} tabIndex={0} role="group" aria-label={s.title}><table className="groups"><thead><tr><th scope="col">{s.title}</th><th scope="col">People</th><th scope="col">Have a job</th><th scope="col">Savings</th><th scope="col">Like you</th><th scope="col">In jail</th></tr></thead><tbody>{s.groups.map(g => <tr key={g.name}><th scope="row">{g.name === 'no faith' ? 'No faith' : g.name}{g.hidden > 0 && s.title === 'Religion' && <small>{g.hidden} hiding it</small>}</th><td>{g.people}</td><td>{g.people ? pc(g.work) : ''}</td><td>{g.people ? whole(g.wealth) : ''}</td><td>{g.people ? g.priv === null ? '?' : one(g.priv) : ''}</td><td>{g.jailed}</td></tr>)}</tbody></table></div>)}
    {days.length > 0 && <details><summary>All numbers, day by day</summary><div className="scroll" tabIndex={0} role="group" aria-label="Numbers by day"><table className="groups"><thead><tr><th scope="col">Day</th>{all.map(([k, name]) => <th scope="col" key={k}>{name}</th>)}</tr></thead><tbody>{days.map(d => <tr key={d.day}><th scope="row">{d.day}</th>{all.map(([k, , , show]) => <td key={k}>{d[k] === null ? '?' : show(d[k]!)}</td>)}</tr>)}</tbody></table></div></details>}
    <details><summary>Who are these groups?</summary><p className="soft">The religions are real. How many people follow each one is made up for this town. The other groups are made up too.</p>{town.society.slice(0, 3).map(s => <div key={s.title}><h3>{s.title}</h3><ul>{s.groups.map(g => <li key={g.name}><b>{g.name === 'no faith' ? 'No faith' : g.name}</b>: {g.about}</li>)}</ul></div>)}</details></section>;
}
