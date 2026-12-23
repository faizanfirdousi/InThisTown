import { INSTITUTIONS, formWords } from '@inthistown/civilization/forms';
import type { Form, Institution, Office } from '@inthistown/civilization/forms';
import { useState, useSyncExternalStore } from 'react';
import type { Go } from './Live.tsx';
import { send } from './api.ts';
import type { Town } from './api.ts';

/* What is being chosen lives outside the screen, so changing tabs loses nothing. */
let want: Partial<Form> = {}; const watchers = new Set<() => void>();
const choose = (w: Partial<Form>) => { want = w; for (const f of watchers) f(); }, useWant = () => useSyncExternalStore(f => { watchers.add(f); return () => { watchers.delete(f); }; }, () => want);
const KINDS = Object.keys(INSTITUTIONS) as Institution[], TITLE: Record<Office, string> = { judge: 'Judge', official: 'Official', editor: 'Town News writer', council: 'Council member' };

function useDo(): [boolean, string, (path: string, body: unknown) => Promise<boolean>] {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return [busy, error, async (path, body) => { setBusy(true); const bad = await send(path, body); setBusy(false); setError(bad ?? ''); return !bad; }];
}
const Name = ({ id, town, go }: { id: number; town: Town; go: Go }) => <button className="quiet" onClick={() => go.person(id)}>{town.people[id]!.name}</button>;

/** Someone in office. `may` says whether the ruler can put another person there. */
function Seat({ office, id, town, go, may }: { office: Office; id: number; town: Town; go: Go; may: boolean }) {
  const [open, setOpen] = useState(false), [next, setNext] = useState(''), [busy, error, act] = useDo(), p = town.people[id], field = `next-${office}-${id}`, list = town.people.filter(x => x.alive && x.here && x.age >= 18 && !x.jailed && x.id !== id && (office === 'council' ? !town.government.seats.includes(x.id) : x.job !== office)).sort((a, b) => a.name.localeCompare(b.name));
  return <li><p><b>{TITLE[office]}:</b> {p ? <><Name id={id} town={town} go={go} />{office === 'council' && <span className="soft"> {p.trade}</span>}</> : 'nobody'} {may && !open && <button className="quiet" onClick={() => setOpen(true)}>{p ? 'Replace' : 'Choose someone'}</button>}</p>
    {open && <form className="row" onSubmit={async e => { e.preventDefault(); if (await act('api/ruling', { type: 'appoint', office, id: Number(next), out: id })) { setOpen(false); setNext(''); } }}><label className="hide" htmlFor={field}>New {TITLE[office].toLowerCase()}</label><select id={field} value={next} onChange={e => setNext(e.target.value)}><option value="">Choose a person</option>{list.map(x => <option key={x.id} value={x.id}>{x.name}, {x.trade}, {x.hides ? 'no known religion' : x.faith}</option>)}</select><button className="go" disabled={busy || !next}>Choose</button><button type="button" onClick={() => setOpen(false)}>Cancel</button></form>}{error && <p className="error" role="alert">{error}</p>}</li>;
}

export function Votes({ law, town, go }: { law: Town['laws'][number]; town: Town; go: Go }) {
  return law.votes.length ? <ul className="feed">{law.votes.map(v => <li key={v.id}><p><Name id={v.id} town={town} go={go} /> voted to {v.yes ? 'allow' : 'stop'} it{v.reason && `: “${v.reason}”`}</p></li>)}</ul> : null;
}

export function Government({ town, ruler, go }: { town: Town; ruler: boolean; go: Go }) {
  const w = useWant(), G = town.government, [busy, error, act] = useDo(), change = Object.fromEntries(Object.entries(w).filter(([k, v]) => v !== G.form[k as Institution])) as Partial<Form>, words = formWords(change), here = town.people.filter(p => p.alive && p.here), of = (job: string) => here.filter(p => p.job === job).map(p => p.id);
  const waiting = town.laws.filter(l => l.state === 'voting').reverse(), blocked = town.laws.filter(l => l.state === 'blocked').reverse(), may = { council: G.form.rule === 'council', judge: G.form.court === 'ruler', editor: G.form.press === 'controlled' };
  const seat = (o: Office, ids: number[], ok: boolean) => (ids.length ? ids : [-1]).map(i => <Seat key={o + i} office={o} id={i} town={town} go={go} may={ruler && ok} />);
  return <section aria-label="Government">
    {waiting.map(l => <article className="now" key={l.id}><small>The council is voting</small><h2>“{l.repeals ? `Remove: ${town.laws.find(x => x.id === l.repeals)!.text}` : l.text}”</h2><p>{l.votes.length} of {G.seats.length} have voted. {!town.running && 'Press Play to let them.'}</p><Votes law={l} town={town} go={go} /></article>)}
    {G.election && <article className="now"><small>Election day</small><h2>The town is choosing its council</h2><p>They want to be in it: {G.election.candidates.map((i, n) => <span key={i}>{n > 0 && ', '}<Name id={i} town={town} go={go} /></span>)}. {!town.running && 'Press Play to let people vote.'}</p></article>}
    <h3>How Bellmere is ruled</h3><p className="soft">Tap one to change it. No choice is the right one here. See what people think of it.</p>
    <div className="forms">{KINDS.map(k => { const I = INSTITUTIONS[k], now = I.options.find(o => o.id === G.form[k])!, next = change[k] && I.options.find(o => o.id === change[k]);
      return <details key={k}><summary><span>{I.title}</span><b>{now.name}</b>{next && <small>will be: {next.name}</small>}</summary>{ruler ? <fieldset className="ways"><legend className="hide">{I.title}</legend>{I.options.map(o => <label key={o.id}><input type="radio" name={k} checked={(change[k] ?? G.form[k]) === o.id} onChange={() => choose({ ...w, [k]: o.id })} /><span><b>{o.name}</b><small>{o.about}</small></span></label>)}</fieldset> : <p>{now.about}</p>}</details>; })}</div>
    {words.length > 0 && <div className="reform"><p><b>You will change this:</b> {words.join('. ')}.</p>{G.form.rule !== 'ruler' && G.seats.length > 0 && <p className="soft">The council votes first.</p>}<div className="row"><button className="go" disabled={busy} onClick={async () => { if (await act('api/announce', { text: words.join('. ') + '.', paper: true, speech: true, notice: true, form: change })) choose({}); }}>Make this change</button><button onClick={() => choose({})}>Cancel</button></div></div>}{error && <p className="error" role="alert">{error}</p>}
    <h3>Who has which job</h3><ul className="feed offices">{G.form.rule !== 'ruler' && !G.election && seat('council', G.seats, may.council)}{seat('judge', of('judge'), may.judge)}{seat('official', of('official'), true)}{seat('editor', of('editor'), may.editor)}{G.kettle >= 0 && <li><p><b>Writes The Free Voice:</b> <Name id={G.kettle} town={town} go={go} /></p></li>}</ul>
    <p className="soft">{G.next !== null && !G.election && `The next election is on day ${G.next}. `}{!may.judge && 'You can’t choose the judge while the court is free. '}{!may.editor && 'You can’t choose the newspaper writer while newspapers are free.'}</p>
    <h3>In jail</h3>{G.jailed.length ? <ul className="feed">{G.jailed.map(j => <li key={j.id}><p><Name id={j.id} town={town} go={go} />, {j.days} more {j.days === 1 ? 'day' : 'days'}</p>{ruler && may.judge && <div className="row"><button disabled={busy} onClick={() => void act('api/ruling', { type: 'jail', id: j.id, days: 0 })}>Set free</button><button disabled={busy} onClick={() => void act('api/ruling', { type: 'jail', id: j.id, days: Math.min(60, j.days + 10) })}>Keep 10 days longer</button></div>}</li>)}</ul> : <p className="soft">Nobody.</p>}{G.jailed.length > 0 && !may.judge && <p className="soft">The judge decides about them, not you.</p>}
    {blocked.length > 0 && <><h3>Stopped by the council</h3>{blocked.map(l => <article className="law" key={l.id}><h3>“{l.text}”</h3><p className="soft">Day {l.day}</p><Votes law={l} town={town} go={go} />{ruler && <button className="remove" disabled={busy} onClick={() => void act('api/ruling', { type: 'overrule', law: l.id })}>Do it anyway</button>}</article>)}</>}</section>;
}
