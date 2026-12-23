import { useState } from 'react';
import { Face } from './Face.tsx';
import { when } from './Home.tsx';
import { Remove } from './Rule.tsx';
import { send } from './api.ts';
import type { Town } from './api.ts';
import type { Moves } from './nav.ts';

const crowns = (n: number) => `${n} ${n === 1 ? 'coin' : 'coins'}`;
/** One visit by a tax collector, told as a short story: what you were told, who is involved, what doesn't add up, what you can do. */
export function Case({ id, town, ruler, nav }: { id: number; town: Town; ruler: boolean; nav: Moves }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [doing, setDoing] = useState<'' | 'check' | 'fine' | 'replace'>(''), [who, setWho] = useState(''), [amount, setAmount] = useState(10), c = town.cases.find(c => c.id === id);
  if (!c) return <><h2 tabIndex={-1}>An old problem</h2><p>The town hall no longer keeps the papers for this.</p></>;
  const owner = town.people[c.owner]!, by = town.people[c.by]!, law = town.laws.find(l => l.id === c.law), first = (p: { name: string }) => p.name.split(' ')[0]!, there = (p: typeof owner) => p.alive && p.here && !p.jailed, waiting = c.looks.some(l => !l.done) || !!(c.again && !c.again.done);
  const act = async (body: unknown) => { setBusy(true); const bad = await send('api/ruling', body); setBusy(false); setError(bad ?? ''); if (!bad) { setDoing(''); setWho(''); } }, start = (d: typeof doing, w = '') => { setDoing(doing === d ? '' : d); setWho(w); };
  const free = town.people.filter(p => there(p) && p.age >= 18 && p.id !== c.owner && p.id !== c.by).sort((a, b) => a.name.localeCompare(b.name)), choose = (label: string, list = free) => <><label htmlFor="case-who">{label}</label><select id="case-who" value={who} onChange={e => setWho(e.target.value)}><option value="">Choose a person</option>{list.map(p => <option key={p.id} value={p.id}>{p.name}, {p.trade}</option>)}</select></>;
  const card = (p: typeof owner, role: string) => <li><button className="person-card" onClick={() => nav.open({ to: 'person', id: p.id })}><Face p={p} size={52} /><span><b>{p.name}</b><small>{role}</small><em>{there(p) ? `Talk with ${first(p)}` : p.jailed ? 'In jail' : 'No longer here'}</em></span></button></li>;
  const found = [...c.looks.filter(l => l.done).map(l => ({ id: l.by, line: `${town.people[l.by]!.name} was sent by you and says`, words: l.words })), ...(c.again?.done ? [{ id: c.by, line: `${by.name} was asked again and says`, words: c.again.words }] : []), ...c.fines.filter(f => f.state === 'cancelled').map(f => ({ id: -1, line: `The judge cancelled the fine for ${town.people[f.id]!.name}`, words: f.words }))];
  return <article className="case"><h2 tabIndex={-1}>The shop tax at {owner.name}’s {c.what}</h2><p className="soft">{when(c)}{law && <>. From your rule “{law.text}”</>}</p>
    {!c.ready ? <p className="notice">{by.name} is there now. You will get a report soon.{!town.running && ' Press Play to let time pass.'}</p> : <>
      <section><h3>What you were told</h3><div className="told-you"><Face p={by} size={44} /><div><blockquote>“{c.report}”</blockquote><small>{by.name}, official</small></div></div><p>{c.claim}</p></section></>}
    <section><h3>Who was there</h3><ul className="cards">{card(owner, `Owns the ${c.what}`)}{card(by, 'Went to collect the tax')}</ul></section>
    {c.ready && <section><h3>What looks strange</h3><dl className="sum num"><div><dt>They had to pay</dt><dd>{crowns(c.owed)}</dd></div><div><dt>The town got</dt><dd>{crowns(c.got)}</dd></div></dl>{c.doubts.length ? <ul className="doubts">{c.doubts.map(d => <li key={d}>{d}</li>)}</ul> : <p className="soft">Nothing looks wrong in the report.</p>}
      {found.map((f, i) => <div className="told-you" key={i}>{f.id >= 0 && <Face p={town.people[f.id]!} size={36} />}<div><small>{f.line}</small>{f.words && <blockquote>“{f.words}”</blockquote>}</div></div>)}{c.fines.filter(f => f.state !== 'cancelled').map(f => <p key={f.id}>{f.state === 'court' ? `The judge is deciding whether ${town.people[f.id]!.name} must pay a fine of ${crowns(f.amount)}.` : `${town.people[f.id]!.name} paid a fine of ${crowns(f.amount)}.`}</p>)}</section>}
    {c.truth && <section className="truth"><h3>What really happened</h3><p>{c.truth}</p><small>You see this because “See everything” is on.</small></section>}
    {c.ready && ruler && (c.end === 'pardoned' ? <p className="notice">You let {owner.name} off. This is finished.</p> : c.end ? <p className="notice">This is finished.</p> : <section><h3>What you can do</h3>
      {waiting && <p className="notice">{c.looks.some(l => !l.done) ? `${town.people[c.looks.at(-1)!.by]!.name} is asking around. That takes a while.` : `${by.name} is thinking about an answer.`}{!town.running && ' Press Play to let time pass.'}</p>}
      <div className="choices"><button aria-expanded={doing === 'check'} disabled={busy || c.looks.some(l => !l.done)} onClick={() => start('check')}><b>Send someone to check</b><small>Takes time. They may find nothing, or not tell you</small></button>
        {!c.again && there(by) && <button disabled={busy} onClick={() => void act({ type: 'again', case: c.id })}><b>Ask {first(by)} to explain</b><small>They may tell the same story again</small></button>}
        <button disabled={busy} onClick={() => void act({ type: 'pardon', case: c.id })}><b>Let {first(owner)} off</b><small>They don’t have to pay now. Other shops will hear about it</small></button>
        <button aria-expanded={doing === 'fine'} disabled={busy} onClick={() => start('fine', String(c.owner))}><b>Fine someone</b><small>{town.government.form.court === 'ruler' ? 'You control the court, so nobody can stop you' : 'The judge must say yes'}</small></button>
        {by.job === 'official' && there(by) && <button aria-expanded={doing === 'replace'} disabled={busy} onClick={() => start('replace')}><b>Fire {first(by)}</b><small>You choose someone else for the job</small></button>}
        <button disabled={busy} onClick={() => void act({ type: 'leave', case: c.id })}><b>Do nothing</b><small>This will be finished</small></button></div>
      {doing === 'check' && <form className="step" onSubmit={e => { e.preventDefault(); void act({ type: 'check', case: c.id, id: Number(who) }); }}>{choose('Who do you send?')}<button className="go" disabled={busy || !who}>Send them</button></form>}
      {doing === 'fine' && <form className="step" onSubmit={e => { e.preventDefault(); void act({ type: 'fine', case: c.id, id: Number(who), amount }); }}>{choose('Who pays?', [owner, by])}<label htmlFor="case-sum">How many coins?</label><input id="case-sum" type="number" min={1} max={200} value={amount} onChange={e => setAmount(Math.max(1, Math.min(200, Math.round(+e.target.value) || 1)))} /><button className="go" disabled={busy || !who}>Give the fine</button></form>}
      {doing === 'replace' && <form className="step" onSubmit={e => { e.preventDefault(); void act({ type: 'appoint', office: 'official', id: Number(who), out: c.by }); }}>{choose(`Who gets the job of ${first(by)}?`, free.filter(p => p.job !== 'official'))}<button className="go" disabled={busy || !who}>Fire and replace</button></form>}
      {law && law.ended === null && !law.repeals && <Remove law={law} />}</section>)}{error && <p className="error" role="alert">{error}</p>}</article>;
}
