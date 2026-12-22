import { useState } from 'react';
import { send } from './api.ts';
import type { Town } from './api.ts';

type Law = Town['laws'][number];
const HOW = [['briefing', 'told by your office'], ['notice', 'read the notice board'], ['speech', 'heard the speech'], ['paper', 'read the paper'], ['word of mouth', 'heard it from someone']] as const;
/** What people mean to do about a rule. Order and colours are the same on the map, in the bar and in the feed. */
export const STANCES = [['support', 'For it', 's-for'], ['obey', 'Will follow it', 's-ok'], ['break_secretly', 'Will secretly break it', 's-dodge'], ['fight_openly', 'Will fight it', 's-no']] as const;
export const stanceOf = (s: string) => STANCES.find(x => x[0] === s);

/** What a rule changes in the town itself, as the AI clerk understood it. */
export function Changes({ law }: { law: Law }) {
  if (law.repeals) return <p className="changes">Everything this rule changed is back to how it was.</p>;
  if (!law.does) return <p className="changes soft">{law.ended === null ? 'The town hall is reading this rule.' : ''}</p>;
  return law.does.length ? <div className="changes"><b>What {law.ended === null ? 'it changes' : 'it changed'}</b><ul>{law.does.map(d => <li key={d}>{d}</li>)}</ul></div> : <p className="changes soft">Nothing changes on its own. People and police decide what happens.</p>;
}
export function Remove({ law }: { law: Law }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''); if (law.ended !== null || law.repeals || law.state !== 'force') return null;
  return <><button className="remove" disabled={busy} onClick={async () => { setBusy(true); setError(await send('api/announce', { text: 'This rule is taken back.', paper: true, speech: true, notice: true, repeals: law.id }) ?? ''); setBusy(false); }}>Remove this rule</button>{error && <p className="error" role="alert">{error}</p>}</>;
}

/** How far a rule has got, and what people make of it. */
export function Spread({ law, people, all }: { law: Law; people: number; all: boolean }) {
  if (!all) return <div className="spread"><p className="num"><b>{law.knows} of {people}</b> have heard. Ask them what they think.</p><meter min={0} max={people} value={law.knows} aria-label="People who have heard of it" /></div>;
  const decided = STANCES.reduce((a, [k]) => a + (law.stances[k] ?? 0), 0), heard = Math.max(0, law.knows - decided);
  const parts = [...STANCES.map(([k, n, c]) => [n, c, law.stances[k] ?? 0] as const), ['Heard, no view yet', 's-heard', heard] as const, ['Hasn’t heard', 's-none', law.unaware] as const];
  return <div className="spread"><p className="num"><b>{law.knows} of {people}</b> have heard. <b>{decided}</b> {decided === 1 ? 'has' : 'have'} made up their mind.</p>
    <div className="split" aria-hidden="true">{parts.map(([n, c, v]) => v > 0 && <i key={n} className={c} style={{ flexGrow: v }} />)}</div>
    <ul className="parts num">{parts.map(([n, c, v]) => <li key={n}><i className={c} />{n} <b>{v}</b></li>)}</ul></div>;
}

export function Rules({ town, ruler, onPick }: { town: Town; ruler: boolean; onPick: (id: number) => void }) {
  const rules = town.laws.filter(l => !l.repeals && l.state === 'force').reverse(), now = rules.filter(l => l.ended === null), past = rules.filter(l => l.ended !== null);
  const card = (l: Law) => <article className="law" key={l.id}><h3>“{l.text}”</h3><Changes law={l} /><Spread law={l} people={town.stats.people} all={town.all} />
      <p className="soft">Day {l.day}{l.ended !== null && `, removed on day ${l.ended}`}. {HOW.filter(([k]) => l.by[k]).map(([k, n]) => `${l.by[k]} ${n}`).join(', ')}.</p>
      {l.versions.length > 0 && <details><summary>How people changed the story</summary><ul className="feed">{l.versions.map((v, i) => <li key={i}><p>“{v.words}”</p><small>{v.from} to <button className="quiet" onClick={() => onPick(v.id)}>{v.to}</button>, day {v.day}</small></li>)}</ul></details>}{ruler && <Remove law={l} />}</article>;
  return <section aria-label="Your rules">{now.length ? now.map(card) : <p className="soft">You have no rules yet.</p>}
    {past.length > 0 && <><h2>Removed rules</h2><p className="soft">People still remember these.</p>{past.map(card)}</>}
    <p className="foot soft"><a href="./lab.html">The Lab</a> is the older version without AI.</p></section>;
}
