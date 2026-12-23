import { Face } from './Face.tsx';
import { Matter } from './Home.tsx';
import { SPOTS } from './TownMap.tsx';
import type { Go } from './Live.tsx';
import type { Town } from './api.ts';
import type { Moves } from './nav.ts';

/** A building: who is there, and what is going on. */
export function Spot({ id, town, nav, go }: { id: string; town: Town; nav: Moves; go: Go }) {
  const s = SPOTS[id]; if (!s) return <h2 tabIndex={-1}>There is nothing here</h2>;
  const there = town.people.filter(p => p.alive && p.here && p.where === id), ids = new Set(there.map(p => p.id)), going = town.developments.filter(d => d.faces.some(f => ids.has(f))).slice(0, 3), shops = id === 'market' ? town.shops : [], firms = id === 'market' ? town.groups.filter(g => g.firm && g.ended === null) : [];
  return <article className="place"><h2 tabIndex={-1}>{s.name}</h2><p className="soft">{s.about}</p>
    {going.length > 0 && <><h3>What is going on here</h3><ul className="matters-in">{going.map((d, i) => <Matter key={d.id} d={d} town={town} nav={nav} i={i} />)}</ul></>}
    <h3>{there.length ? `${there.length} ${there.length === 1 ? 'person' : 'people'} here now` : 'Nobody is here right now'}</h3><ul className="cards">{there.map(p => <li key={p.id}><button className="person-card" onClick={() => nav.open({ to: 'person', id: p.id })}><Face p={p} size={44} /><span><b>{p.name}</b><small>{p.protesting ? 'Protesting against you' : p.trade}</small>{p.words && <q>{p.words.replace(/["“”]+$/, '')}</q>}</span></button></li>)}</ul>
    {shops.length > 0 && <><h3>Shops</h3><p>{shops.map(x => `${town.people[x.owner]!.name} owns the ${x.what}`).join('. ')}.</p></>}
    {firms.length > 0 && <><h3>Businesses people started</h3><ul className="feed">{firms.map(g => <li key={g.name}><p><button className="quiet" onClick={() => go.group(g.name)}>{g.name}</button></p><small>Sells {g.firm!.sells}</small></li>)}</ul></>}</article>;
}
