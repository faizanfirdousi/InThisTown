import { useEffect, useState } from 'react';
import { send } from './api.ts';
import type { Town } from './api.ts';

type Law = Town['laws'][number];
const WAYS = [['notice', 'Notice board', 'Read at once by whoever is out'], ['speech', 'Speech in the square', 'An official explains it to a crowd'], ['paper', 'Special newspaper', 'The editor writes about it']] as const;
const HOW = [['briefing', 'told by your office'], ['notice', 'read the notice'], ['speech', 'heard the speech'], ['paper', 'read the paper'], ['word of mouth', 'heard it from someone']] as const;
/** What people mean to do about a rule. Order and colours are the same on the map, in the bar and in the feed. */
export const STANCES = [['support', 'For it', 's-for'], ['obey', 'Will go along', 's-ok'], ['break_secretly', 'Will secretly break it', 's-dodge'], ['fight_openly', 'Will fight it', 's-no']] as const;
export const stanceOf = (s: string) => STANCES.find(x => x[0] === s);

/* What was typed stays until it is announced, also after changing tabs or reloading the page. */
const DRAFT = 'inthistown-draft', EXAMPLES = ['Every religion except the Lantern is banned.', 'Birth rank no longer counts. Anyone can do any job.', 'Shops must close at noon.', 'Nobody may criticise the ruler in public.'];
const load = () => { try { return localStorage.getItem(DRAFT) ?? ''; } catch { return ''; } }, keep = (s: string) => { try { if (s) localStorage.setItem(DRAFT, s); else localStorage.removeItem(DRAFT); } catch { /* it still stays while the page is open */ } };

export function Composer({ town, onSent }: { town: Town; onSent: () => void }) {
  const S = town.settings, [text, setText] = useState(load), [ways, setWays] = useState({ paper: true, speech: true, notice: true }), [set, setSet] = useState<Partial<Town['settings']>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { keep(text); }, [text]);
  const now = { ...S, ...set }, silent = !ways.paper && !ways.speech && !ways.notice;
  return <form className="announce" aria-label="Make a rule" onSubmit={async e => {
    e.preventDefault(); setBusy(true); onSent(); // at once: whoever changes tabs while the server answers stays where they went
     const settings = Object.fromEntries(Object.entries(set).filter(([k, v]) => v !== S[k as keyof typeof S]));
    const bad = await send('api/announce', { text, ...ways, ...(Object.keys(settings).length ? { settings } : {}) }); setBusy(false); setError(bad ?? ''); if (!bad) { setText(''); setSet({}); }
  }}>
    <label htmlFor="text">Make a rule</label><textarea id="text" rows={2} maxLength={1000} required minLength={3} value={text} onChange={e => setText(e.target.value)} placeholder="Write anything you want the town to do" />
    {!text && !town.laws.length && <div className="tries"><span className="soft">Try one:</span>{EXAMPLES.map(x => <button type="button" key={x} onClick={() => setText(x)}>{x}</button>)}</div>}
    <div className="row"><button className="go" disabled={busy || text.trim().length < 3}>{busy ? 'Announcing' : 'Announce it'}</button><span className="soft">People hear it straight away.</span></div>{error && <p className="error" role="alert">{error}</p>}
    <details><summary>More choices</summary>
      <fieldset className="ways"><legend>How will people find out?</legend>{WAYS.map(([k, n, d]) => <label key={k}><input type="checkbox" checked={ways[k]} onChange={e => setWays({ ...ways, [k]: e.target.checked })} /><span><b>{n}</b><small>{d}</small></span></label>)}</fieldset>
      {silent && <p className="soft">Only police and officials will be told. The rest find out when it happens to them.</p>}
      <h3>Money and press</h3><p className="soft">These change the town itself when you announce.</p>
      <div className="ctl"><label htmlFor="tax">Tax on pay</label><output htmlFor="tax">{now.tax}%</output><input id="tax" type="range" min={0} max={90} step={5} value={now.tax} onChange={e => setSet({ ...set, tax: +e.target.value })} /></div>
      <div className="ctl"><label htmlFor="benefit">Daily support for people without work</label><output htmlFor="benefit">{now.benefit} crowns</output><input id="benefit" type="range" min={0} max={20} value={now.benefit} onChange={e => setSet({ ...set, benefit: +e.target.value })} /></div>
      <div className="ctl"><label htmlFor="food">Free food for everyone</label><input id="food" type="checkbox" role="switch" checked={now.freeFood} onChange={e => setSet({ ...set, freeFood: e.target.checked })} /></div>
      <div className="ctl"><label htmlFor="press">Free press</label><input id="press" type="checkbox" role="switch" checked={now.freePress} onChange={e => setSet({ ...set, freePress: e.target.checked })} /><small>Without it, your office controls what the Bellmere Post may print.</small></div></details>
  </form>;
}

/** What a rule changes in the town itself, as the AI clerk understood it. */
export function Changes({ law }: { law: Law }) {
  if (law.repeals) return <p className="changes">Everything that rule changed has been put back.</p>;
  if (!law.does) return <p className="changes soft">{law.ended === null ? 'Working out what this changes in the town.' : ''}</p>;
  return law.does.length ? <div className="changes"><b>What {law.ended === null ? 'it changes' : 'it changed'}</b><ul>{law.does.map(d => <li key={d}>{d}</li>)}</ul></div> : <p className="changes soft">No doors, jobs or money change. It is up to people and the police what comes of it.</p>;
}
export function Remove({ law }: { law: Law }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''); if (law.ended !== null || law.repeals) return null;
  return <><button className="remove" disabled={busy} onClick={async () => { setBusy(true); setError(await send('api/announce', { text: 'This rule is taken back.', paper: true, speech: true, notice: true, repeals: law.id }) ?? ''); setBusy(false); }}>Remove this rule</button>{error && <p className="error" role="alert">{error}</p>}</>;
}

/** How far a rule has got, and what people make of it. */
export function Spread({ law, people }: { law: Law; people: number }) {
  const decided = STANCES.reduce((a, [k]) => a + (law.stances[k] ?? 0), 0), heard = Math.max(0, law.knows - decided);
  const parts = [...STANCES.map(([k, n, c]) => [n, c, law.stances[k] ?? 0] as const), ['Heard, no view yet', 's-heard', heard] as const, ['Hasn’t heard', 's-none', law.unaware] as const];
  return <div className="spread"><p className="num"><b>{law.knows} of {people}</b> have heard. <b>{decided}</b> {decided === 1 ? 'has' : 'have'} made up their mind.</p>
    <div className="split" aria-hidden="true">{parts.map(([n, c, v]) => v > 0 && <i key={n} className={c} style={{ flexGrow: v }} />)}</div>
    <ul className="parts num">{parts.map(([n, c, v]) => <li key={n}><i className={c} />{n} <b>{v}</b></li>)}</ul></div>;
}

export function Rules({ town, ruler, onPick }: { town: Town; ruler: boolean; onPick: (id: number) => void }) {
  const rules = town.laws.filter(l => !l.repeals).reverse(), now = rules.filter(l => l.ended === null), past = rules.filter(l => l.ended !== null);
  const card = (l: Law) => <article className="law" key={l.id}><h3>“{l.text}”</h3><Changes law={l} /><Spread law={l} people={town.stats.people} />
      <p className="soft">Day {l.day}{l.ended !== null && `, removed on day ${l.ended}`}. {HOW.filter(([k]) => l.by[k]).map(([k, n]) => `${l.by[k]} ${n}`).join(', ')}.</p>
      {l.versions.length > 0 && <details><summary>How it changed from mouth to mouth</summary><ul className="feed">{l.versions.map((v, i) => <li key={i}><p>“{v.words}”</p><small>{v.from} to <button className="quiet" onClick={() => onPick(v.id)}>{v.to}</button>, day {v.day}</small></li>)}</ul></details>}{ruler && <Remove law={l} />}</article>;
  return <section aria-labelledby="h-rules"><h2 id="h-rules">Rules in force</h2>{now.length ? now.map(card) : <p className="soft">There are none. The town runs on habit.</p>}
    {past.length > 0 && <><h2>Removed rules</h2><p className="soft">People still remember these.</p>{past.map(card)}</>}
    {ruler && <NewTown />}<p className="foot soft"><a href="./lab.html">The Lab</a> is the earlier version with rules instead of AI. It runs in your browser.</p></section>;
}

function NewTown() {
  const [size, setSize] = useState(60), [sure, setSure] = useState(false), [error, setError] = useState('');
  return <details><summary>Start a new town</summary><div className="ctl"><label htmlFor="size">How many people</label><output htmlFor="size">{size}</output><input id="size" type="range" min={30} max={120} step={10} value={size} onChange={e => setSize(+e.target.value)} /></div>
    <div className="row">{sure ? <><button className="go" onClick={async () => { setSure(false); setError(await send('api/control', { do: 'new', size }) ?? ''); }}>Yes, replace this town</button><button onClick={() => setSure(false)}>Keep it</button></> : <button onClick={() => setSure(true)}>Start with {size} new people</button>}</div><p className="soft">The present town is put away on the server, not deleted.</p>{error && <p className="error" role="alert">{error}</p>}</details>;
}
