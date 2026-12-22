import { useDeferredValue, useState } from 'react';
import { Face } from './Face.tsx';
import type { Town } from './api.ts';
import type { Go } from './Live.tsx';
import { WHERE, faithOf } from './Person.tsx';

export function Paper({ town }: { town: Town }) {
  return <section aria-label="Newspapers"><p className="soft">{town.government.form.press === 'free' ? 'There are two newspapers. The town hall prints the Town News. The Free Voice is not yours. People read the one they agree with.' : 'You control the news. Only the Town News is allowed.'}</p>{town.papers.length ? town.papers.map(p => <article className={'edition ' + p.paper} key={p.paper + p.day + p.headline}><p className="soft"><b>{p.paper === 'kettle' ? 'The Free Voice' : 'The Town News'}</b>, day {p.day}. Written by {p.editor}</p><h2>{p.headline}</h2><p>{p.body}</p></article>) : <p className="soft">The first newspaper comes out after your first rule, or tomorrow morning.</p>}</section>;
}

/** What was searched for, kept while other places are open. */
let looked = '';
export function People({ town, go }: { town: Town; go: Go }) {
  const [query, setQuery] = useState(looked), q = useDeferredValue(query.trim().toLowerCase()), list = town.people.filter(x => x.alive && x.here && `${x.name} ${x.trade} ${x.faith} ${x.people} ${x.rank}`.toLowerCase().includes(q)), card = (x: Town['people'][number], line: string) => <li key={x.id}><button className="person-card" onClick={() => go.person(x.id)}><Face p={x} size={48} /><span><b>{x.name}</b><small>{line}</small></span></button></li>;
  return <section aria-label="People"><input className="search" type="search" value={query} onChange={e => { looked = e.target.value; setQuery(looked); }} placeholder="Name, job, religion or group" aria-label="Find people by name, job, religion or group" />
    {!q && town.watch.length > 0 && <><h3>People with problems</h3><ul className="cards folk">{town.watch.map(w => card(town.people[w.id]!, w.why.join('. ')))}</ul></>}<h3>{q ? `${list.length} found` : 'Everyone in Bellmere'}</h3>
    <ul className="cards folk everyone">{list.map(x => card(x, `${x.trade}, ${WHERE[x.where]}. ${faithOf(x)}, ${x.people}, ${x.rank}`))}{!list.length && <li className="soft">Nobody found.</li>}</ul>
    {town.groups.length > 0 && <><h3>Groups {town.all ? 'people have started' : 'you know of'}</h3><ul className="feed">{town.groups.map(g => <li key={g.name}><p><b>{g.name}</b>{g.aim && `: ${g.aim}`}</p><small>{town.all && `${g.members} ${g.members === 1 ? 'member' : 'members'}. `}Started on day {g.day} by {town.people[g.founder]!.name}</small></li>)}</ul></>}</section>;
}
