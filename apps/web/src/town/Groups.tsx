import type { GroupView } from '@inthistown/server/types';
import { useState } from 'react';
import { Face } from './Face.tsx';
import { stop } from './Live.tsx';
import type { Go } from './Live.tsx';
import { plan } from './Decree.tsx';
import { send } from './api.ts';
import type { Town } from './api.ts';

const up = (s: string) => s ? s[0]!.toUpperCase() + s.slice(1) : s, coins = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'coin' : 'coins'}`;
const trust = (n: number) => n >= 65 ? 'Most people trust it' : n >= 40 ? 'Some people trust it' : 'Few people trust it';
const line = (g: GroupView) => g.ended !== null ? `Over since day ${g.ended}` : g.strike ? `On strike, ${g.strike.out} ${g.strike.out === 1 ? 'person has' : 'people have'} stopped work` : g.firm ? `Sells ${g.firm.sells} for ${coins(g.firm.price)}` : `${up(g.title)}, ${g.members} ${g.members === 1 ? 'member' : 'members'}`;

/** Everything people built together: businesses, unions, parties, circles and gangs. */
export function Groups({ town, go }: { town: Town; go: Go }) {
  const now = town.groups.filter(g => g.ended === null), firms = now.filter(g => g.firm), rest = now.filter(g => !g.firm), over = town.groups.filter(g => g.ended !== null).slice(-10).reverse(), asks = town.petitions;
  const list = (all: GroupView[]) => <ul className="cards folk">{all.map(g => <li key={g.name + g.day}><button className={'person-card' + (g.strike ? ' strike' : '')} onClick={() => go.group(g.name)}><Face p={town.people[g.leader]!} size={48} /><span><b>{g.name}</b><small>{line(g)}</small></span></button></li>)}</ul>;
  return <section aria-label="Groups and shops"><p className="soft">People here can start a business or a group. They choose who leads it, what it costs and what it does. {!town.all && 'You only see what people talk about.'}</p>
    {asks.length > 0 && <><h3>What groups asked you for</h3><ul className="feed">{asks.map(p => <li key={p.id}><p><button className="quiet" onClick={() => go.event(p.event)}>{p.group}</button>: “{p.text}”</p><small>Day {p.day}. {answer(p)}</small></li>)}</ul></>}
    <h3>Businesses</h3>{firms.length ? list(firms) : <p className="soft">Nobody has opened a new business yet.</p>}
    <h3>Groups</h3>{rest.length ? list(rest) : <p className="soft">{town.all ? 'Nobody has started a group yet.' : 'You don’t know of any groups.'}</p>}
    {town.made.length > 0 && <><h3>New things people made</h3><ul className="feed">{town.made.map(m => <li key={m.name + m.day}><p><b>{m.name}</b>: {m.what}</p><small>By <button className="quiet" onClick={() => go.person(m.by)}>{town.people[m.by]!.name}</button> on day {m.day}</small></li>)}</ul></>}
    {over.length > 0 && <details><summary>Groups that are over</summary><ul className="feed">{over.map(g => <li key={g.name + g.day}><p><button className="quiet" onClick={() => go.group(g.name)}>{g.name}</button></p><small>{stop(g.why)} Day {g.day} to {g.ended}</small></li>)}</ul></details>}</section>;
}
const answer = (p: Town['petitions'][number]) => p.state === 'open' ? 'Waiting for your answer' : p.state === 'no' ? p.kept === false ? 'You never answered' : 'You said no' : p.kept === undefined ? 'You said yes. Now they wait for the rule' : p.kept ? 'You said yes and made a rule' : 'You said yes, but made no rule';

/** One group: who runs it, what it does, and how it is going. */
export function OneGroup({ name, town, go }: { name: string; town: Town; go: Go }) {
  const g = town.groups.findLast(g => g.name === name); if (!g) return <><h2 tabIndex={-1}>{name}</h2><p>You don’t know anything about this group.</p></>;
  const f = g.firm, who = (id: number) => <button className="quiet" onClick={() => go.person(id)}>{town.people[id]!.name}</button>;
  const facts: [string, string][] = [['Started', `Day ${g.day}`], ...(f ? [['Price', coins(f.price)], ['Customers', `${f.sales} a day`], ...(f.staff.length ? [['Pays workers', `${coins(f.wage)} a day`]] : [])] as [string, string][] : [['Members', String(g.members)]] as [string, string][]), ...(g.till !== null ? [['Has', coins(g.till)]] as [string, string][] : []), ...(g.dues ? [['Each member pays', `${coins(g.dues)} a day`]] as [string, string][] : []), ...(f && f.profit !== null ? [[f.profit < 0 ? 'Loses' : 'Makes', `${coins(Math.abs(f.profit))} a day`]] as [string, string][] : []), ...(f?.loan ? [['Owes the bank', coins(f.loan)]] as [string, string][] : [])];
  return <article className="group"><h2 tabIndex={-1}>{g.name}</h2><p>{up(g.title)}{g.aim && (f ? `. Sells ${f.sells}` : `. It is for: ${g.aim}`)}</p>
    {g.ended !== null ? <p className="notice">{stop(g.why)} That was on day {g.ended}.</p> : <p>{f ? 'Owned' : 'Led'} by {who(g.leader)}{g.founder !== g.leader && <>. Started by {who(g.founder)}</>}.</p>}
    {g.strike && <div className="notice"><b>On strike since day {g.strike.since}.</b> {g.strike.out} {g.strike.out === 1 ? 'person has' : 'people have'} stopped work: {g.strike.jobs.join(', ')}. They want more pay.{g.strike.boss >= 0 && <> {who(g.strike.boss)} decides if they get it.</>}</div>}
    {g.ended === null && f && f.short > 0 && <p className="notice">It can’t pay its bills right now. It may have to close.</p>}
    {g.ended === null && <><dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p><meter min={0} max={100} value={g.trust} aria-label="How much people trust it" /> {trust(g.trust)}</p></>}
    {g.till === null && g.ended === null && <p className="soft">You don’t know how much money it has.</p>}
    {f && f.staff.length > 0 && g.ended === null && <><h3>Who works there</h3><ul className="cards">{f.staff.map(i => <li key={i}><button className="person-card" onClick={() => go.person(i)}><Face p={town.people[i]!} size={44} /><span><b>{town.people[i]!.name}</b><small>{coins(f.wage)} a day</small></span></button></li>)}</ul></>}</article>;
}

/** Something a group wants from the ruler. A yes is a promise, and people will wait for the rule. */
export function Wish({ p, ruler, go }: { p: Town['petitions'][number]; ruler: boolean; go: Go }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), say = async (yes: boolean) => { setBusy(true); setError(await send('api/ruling', { type: 'reply', petition: p.id, yes }) ?? ''); setBusy(false); }, write = <button className="go" onClick={() => { plan(p.text); go.write(); }}>Write the rule</button>;
  return <section className="wish" aria-label="Their request"><p className="said">“{p.text}”</p><p className="soft">{p.backers} {p.backers === 1 ? 'person asks' : 'people ask'} for this.</p>
    {p.state !== 'open' ? <><p><b>{answer(p)}.</b></p>{p.state === 'yes' && p.kept === undefined && ruler && write}</> : ruler ? <><div className="row"><button className="go" disabled={busy} onClick={() => void say(true)}>Say yes</button><button disabled={busy} onClick={() => void say(false)}>Say no</button></div><p className="soft">Yes is a promise. If no rule comes in 5 days, they will say you lied. If you don’t answer in 10 days, they take it as a no.</p></> : <p className="soft">The ruler hasn’t answered yet.</p>}{error && <p className="error" role="alert">{error}</p>}</section>;
}
