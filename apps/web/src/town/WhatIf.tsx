import type { Compared, TwoLives } from '@inthistown/server/types';
import { useEffect, useState } from 'react';
import { SHOWN } from './Numbers.tsx';
import { seen, send, useSight } from './api.ts';
import type { Town } from './api.ts';

const SLOT = ['morning', 'afternoon', 'evening'], when = (m: { day: number; slot: number }) => `day ${m.day}, ${SLOT[m.slot]}`;
const KEYS = ['work', 'wealth', 'gap', 'poor', 'health', 'priv', 'pub', 'crimes', 'protests', 'jailed'];
/** Which town is being compared, kept while other tabs are open. */
let last = '';

export function WhatIf({ town, ruler }: { town: Town; ruler: boolean }) {
  const [at, setAt] = useState('now'), [name, setName] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState(''), [other, setOther] = useState(last), rules = town.laws.filter(l => !l.repeals).slice(-30).reverse(), pick = (id: string) => { last = id; setOther(id); };
  const act = async (what: string, body: unknown) => { setBusy(what); const bad = await send('api/towns', body); setBusy(''); setError(bad ?? ''); return !bad; }, here = town.towns.find(t => t.id === town.open_town)!, others = town.towns.filter(t => t.id !== here.id);
  const law = at.startsWith('L') ? town.laws.find(l => l.id === at) : undefined, offer = law ? 'Without: ' + law.text.slice(0, 40) : at === 'now' ? `Copy from day ${town.day}` : `Again from day ${at}`;
  return <section aria-label="Try another way"><h2>Try another way</h2><p>Make a copy of the town from any day. Change one thing in the copy. Then see how the two towns are different. This town stays the same.</p>
    {ruler ? <form className="announce" onSubmit={e => { e.preventDefault(); const from = here.id; void act('copy', { do: 'copy', name: name.trim() || offer, to: at === 'now' ? { at: 'now' } : law ? { at: 'law', law: at } : { at: 'day', day: Number(at) } }).then(ok => { if (ok) { setName(''); setAt('now'); pick(from); } }); }}>
      <label htmlFor="when">Go back to</label><select id="when" value={at} onChange={e => setAt(e.target.value)}><option value="now">Now</option>{rules.length > 0 && <optgroup label="Just before a rule">{rules.map(l => <option key={l.id} value={l.id}>Day {l.day}: {l.text.slice(0, 60)}</option>)}</optgroup>}{town.day > 1 && <optgroup label="The morning of a day">{Array.from({ length: Math.min(30, town.day) }, (_, i) => town.day - i).map(d => <option key={d} value={d}>Day {d}</option>)}</optgroup>}</select>
      <label htmlFor="copy">Name of the copy</label><input id="copy" type="text" maxLength={60} value={name} placeholder={offer} onChange={e => setName(e.target.value)} /><div className="row"><button className="go" disabled={!!busy}>{busy === 'copy' ? 'Copying' : 'Make the copy and open it'}</button></div></form> : <p className="soft">Only the ruler can copy the town.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <h2>Your towns</h2><ul className="feed places"><li><p><b>{here.name}</b>, {when(town)}</p><small>Open now</small></li>{others.map(t => <li key={t.id}><p><b>{t.name}</b></p>{t.from && <small>Copied from {town.towns.find(x => x.id === t.from)?.name ?? 'another town'} on {when({ day: Math.floor(t.split / 3) + 1, slot: t.split % 3 })}</small>}<div className="row"><button aria-pressed={other === t.id} onClick={() => pick(other === t.id ? '' : t.id)}>Compare</button>{ruler && <button disabled={!!busy} onClick={() => void act('open', { do: 'open', id: t.id }).then(ok => { if (ok) pick(here.id); })}>Open this town</button>}</div></li>)}</ul>
    {others.some(t => t.id === other) && <Compare key={here.id + other} id={other} town={town} ruler={ruler} catchUp={() => void act('catchup', { do: 'catchup', id: other })} />}</section>;
}

function Compare({ id, town, ruler, catchUp }: { id: string; town: Town; ruler: boolean; catchUp: () => void }) {
  const sight = useSight(), [c, setC] = useState<Compared | null>(null), [error, setError] = useState(''), [who, setWho] = useState(-1), [query, setQuery] = useState(''), moment = town.day * 3 + town.slot, now = town.status === 'paused' ? 'still' : 'moving';
  useEffect(() => { let on = true; fetch(seen('api/compare/' + id)).then(async r => { const j = await r.json() as Compared & { error?: string }; if (!on) return; if (r.ok) { setC(j); setError(''); } else setError(j.error ?? ''); }).catch(() => { if (on) setError('The comparison can’t be loaded right now.'); }); return () => { on = false; }; }, [id, moment, now, sight]);
  if (error) return <p className="notice" role="status">{error}</p>; if (!c) return <p className="soft" role="status">Comparing the two towns.</p>;
  const nothing = c.day === c.split.day && c.slot === c.split.slot, q = query.trim().toLowerCase(), changed = c.people.filter(p => q ? p.name.toLowerCase().includes(q) : p.apart >= 4), figures = SHOWN.flatMap(([, l]) => l).filter(([k]) => KEYS.includes(k) && c.figures.a[k] !== null);
  return <div className="compare"><h2>{c.here} and {c.other}</h2><p>They were one town until {when(c.split)}.{nothing ? '' : ` This is how both were on ${when(c)}.`}</p>
    {c.behind && ruler && <p>{c.other} is already at {when(c.theirs)}. {town.running ? 'Time is passing here.' : <button className="go" onClick={catchUp}>Move this town to the same day</button>}</p>}
    {nothing ? <p className="notice">Nothing to compare yet. {c.behind ? 'Change something here, and press Play.' : 'Let a day or more pass in both towns.'}</p> : <>
      <p className="notice">Some differences are only luck, because people don’t always choose the same thing twice. To see how much is luck, make a copy and change nothing in it.</p>
      <div className="two"><div><h3>Only in {c.here}</h3>{c.rules.a.length ? <ul>{c.rules.a.map(r => <li key={r}>{r}</li>)}</ul> : <p className="soft">No different rules.</p>}</div><div><h3>Only in {c.other}</h3>{c.rules.b.length ? <ul>{c.rules.b.map(r => <li key={r}>{r}</li>)}</ul> : <p className="soft">No different rules.</p>}</div></div>
      <div className="scroll" tabIndex={0} role="group" aria-label="Numbers of both towns"><table className="groups"><thead><tr><th scope="col">Number</th><th scope="col">{c.here}</th><th scope="col">{c.other}</th></tr></thead><tbody>{figures.map(([k, n, , show]) => <tr key={k}><th scope="row">{n}</th><td>{show(c.figures.a[k]!)}</td><td>{show(c.figures.b[k]!)}</td></tr>)}</tbody></table></div>
      <h3>Whose lives are different now</h3><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find someone by name" aria-label="Find someone in both towns" />
      <ul className="feed">{changed.slice(0, 15).map(p => <li key={p.id}><p><button className="quiet" aria-expanded={who === p.id} onClick={() => setWho(who === p.id ? -1 : p.id)}>{p.name}</button></p>{who === p.id ? <Pair id={id} person={p.id} here={c.here} other={c.other} stamp={`${c.day}.${c.slot}`} /> : <small>{p.a.state === p.b.state ? p.a.state : `${p.a.state} here, ${p.b.state} there`}{p.a.priv !== null && `. Trust in you: ${p.a.priv} here, ${p.b.priv} there`}</small>}</li>)}</ul>{!changed.length && <p className="soft">{q ? 'Nobody by that name.' : 'Nobody’s life is very different yet.'}</p>}</>}</div>;
}

/** One person, two lives. */
function Pair({ id, person, here, other, stamp }: { id: string; person: number; here: string; other: string; stamp: string }) {
  const sight = useSight(), [p, setP] = useState<TwoLives | null>(null);
  useEffect(() => { let on = true; fetch(seen(`api/compare/${id}/${person}`)).then(async r => { if (r.ok && on) setP(await r.json() as TwoLives); }).catch(() => { /* the list still shows the outcome */ }); return () => { on = false; }; }, [id, person, stamp, sight]);
  const side = (title: string, x: TwoLives['a']) => <div><h4>{title}</h4><p><b>{x.state}</b>. {x.faith[0]!.toUpperCase() + x.faith.slice(1)}. {x.partner ? `Lives with ${x.partner}. ` : ''}{x.money} coins. {x.priv !== null && `Feels ${x.feeling}. Trusts you ${x.priv} of 10. `}Says {x.pub} of 10 about you.</p>{x.thought && <p className="thinks"><b>Thinks:</b> {x.thought}</p>}{x.life.length ? <ul className="life">{x.life.map(e => <li key={e.id}><small>Day {e.day}</small><span>{e.text}</span></li>)}</ul> : <p className="soft">Nothing special since then.</p>}</div>;
  return p ? <div className="two">{side(here, p.a)}{side(other, p.b)}</div> : <p className="soft">Looking at both lives.</p>;
}
