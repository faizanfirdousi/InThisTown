import { causes } from '@inthistown/engine';
import type { EventKind, Person, Town, TownEvent } from '@inthistown/engine';
import { useState } from 'react';
import { date, fmt } from '../content/labels.ts';
import { useSession } from './useSession.ts';

const JOBS: Record<Person['job'], string> = { none: 'out of work', owner: 'runs a business', official: 'town official', police: 'police officer', worker: 'worker', retired: 'retired' };

function Resident({ town, id }: { town: Town; id: number }) {
  const s = useSession(), [query, setQuery] = useState(''), p = town.people[id]; if (!p) return null;
  const present = p.alive && p.here, status = !p.alive ? 'dead' : !p.here ? 'left town' : p.jail ? `in jail for ${p.jail} more days` : JOBS[p.job];
  const view = town.approves(p) ? 'Supports the government.' : town.says(p) ? 'Says they support you. Privately, they don’t.' : 'Opposes the government.';
  const traits: [string, number][] = [['Empathy', p.empathy], ['Impulsiveness', p.impulse], ['Greed', p.greed], ['Conformity', p.conform], ['Courage', p.courage], ['Stress', p.stress], ['Tiredness', p.fatigue], ['Belonging', p.belong], ['Anger at you', Math.min(1, p.griev * 2)]];
  const q = query.trim().toLowerCase(), found = q ? town.residents().filter(x => x.name.toLowerCase().includes(q)).slice(0, 8) : [];
  const someone = () => { const L = town.residents().filter(x => x.id !== id).sort((a, b) => b.life.length - a.life.length).slice(0, 25); const x = L[Math.floor(Math.random() * L.length)]; if (x) s.pick(x.id); };
  return <div className="who" id="who"><h2>{p.name}, {p.age}</h2>
    <p>{status[0]!.toUpperCase() + status.slice(1)}{present && p.partner >= 0 && `, lives with ${town.person(p.partner).name}`}. {present && `${fmt(p.cash)} crowns. ${view}`}</p>
    <p className="soft">{p.desert < 0.35 ? 'Thinks everyone should have about the same.' : p.desert > 0.65 ? 'Thinks those who contribute more should get more.' : 'Torn between equal shares and just rewards.'}</p>
    <dl className="traits">{traits.map(([n, v]) => <div key={n}><dt>{n}</dt><dd><meter min={0} max={1} value={v} aria-label={n}>{Math.round(v * 100)} of 100</meter></dd></div>)}</dl>
    <h3>Life so far</h3><ol>{p.life.slice(-12).reverse().map((l, i) => <li key={p.life.length - i}>{l.text}<small>{date(l.day)}</small></li>)}{!p.life.length && <li>Nothing out of the ordinary yet.</li>}</ol>
    <div className="row"><button onClick={someone}>Someone with a story</button><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find a resident by name" aria-label="Find a resident by name" /></div>
    {q && <div className="row" aria-live="polite">{found.map(x => <button key={x.id} onClick={() => { s.pick(x.id); setQuery(''); }}>{x.name}, {x.age}</button>)}{!found.length && <p className="soft">Nobody living here has that name.</p>}</div>}
  </div>;
}

function Story({ town, e }: { town: Town; e: TownEvent }) {
  const s = useSession(), [open, setOpen] = useState(false), chain = open ? causes(town, e.id) : [];
  const show = (id: number) => { s.pick(id); document.getElementById('who')?.scrollIntoView({ block: 'nearest' }); };
  return <li><p className={/murder|fall|vote|protest|council/.test(e.kind) ? 'big' : ''}>{e.text}</p><small>{date(e.day)}{e.why && `. Why: ${e.why}`}</small>
    <div className="row">{e.who >= 0 && <button className="quiet" onClick={() => show(e.who)}>{town.person(e.who).name}</button>}{e.whom >= 0 && <button className="quiet" onClick={() => show(e.whom)}>{town.person(e.whom).name}</button>}
      {e.because.length > 0 && <button className="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide what led here' : 'What led here?'}</button>}</div>
    {open && <ol className="chain">{chain.map(({ event }) => <li key={event.id}>{event.text}<small>{date(event.day)}{event.why && `. Why: ${event.why}`}</small></li>)}</ol>}</li>;
}

const FILTERS: [string, EventKind[] | null][] = [['Everything', null], ['Crime', ['theft', 'fraud', 'assault', 'murder']], ['Power', ['graft', 'protest', 'fall', 'vote', 'council']], ['Lives', ['pair', 'split', 'left', 'death', 'laidoff']]];
export function Lives() {
  const s = useSession(), [filter, setFilter] = useState(0), kinds = FILTERS[filter]![1], c = s.mine.count, o = s.ordinary.count, news: TownEvent[] = [];
  for (let i = s.mine.events.length - 1; i >= 0 && news.length < 40; i--) { const e = s.mine.events[i]!; if (!kinds || kinds.includes(e.kind)) news.push(e); }
  const rows: [string, number, number][] = [['Killings', c.murder, o.murder], ['Assaults', c.assault, o.assault], ['Thefts and frauds', c.theft + c.fraud, o.theft + o.fraud], ['Sexual assaults', c.sexual, o.sexual], ['of them reported', c.sexualReported, o.sexualReported], ['Crowns taken by officials', c.stolen, o.stolen], ['People who left', c.left, o.left], ['Governments overthrown', c.falls, o.falls]];
  return <section aria-labelledby="h-news"><Resident town={s.mine} id={s.picked} /><h2 id="h-news">Town news</h2>
    <div className="row" role="group" aria-label="Filter news">{FILTERS.map(([n], i) => <button key={n} aria-pressed={i === filter} onClick={() => setFilter(i)}>{n}</button>)}</div>
    <ul className="feed">{news.map(e => <Story key={e.id} town={s.mine} e={e} />)}{!news.length && <li className="soft">Nothing yet.</li>}</ul>
    <h3>So far</h3><div className="scroll"><table><thead><tr><th scope="col">Since the start</th><th scope="col">Yours</th><th scope="col">Ordinary</th></tr></thead><tbody>{rows.map(([n, a, b]) => <tr key={n}><th scope="row">{n}</th><td>{fmt(a)}</td><td>{fmt(b)}</td></tr>)}</tbody></table></div></section>;
}
