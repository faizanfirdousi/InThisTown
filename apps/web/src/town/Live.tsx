import type { EventDetail } from '@inthistown/server/types';
import { useEffect, useState } from 'react';
import { stanceOf } from './Rule.tsx';
import { seen, useSight } from './api.ts';
import type { Town } from './api.ts';

export interface Go { person: (id: number) => void; event: (id: number) => void; rules: () => void; government: () => void }
/** A full stop, unless the person already ended their sentence. */
export const stop = (s: string) => /[.!?…”]$/.test(s) ? s : s + '.';
const SLOT = ['morning', 'afternoon', 'evening'], when = (e: { day: number; slot: number }) => `Day ${e.day}, ${SLOT[e.slot]}`;
const Name = ({ id, town, go }: { id: number; town: Town; go: Go }) => <button className="quiet" onClick={() => go.person(id)}>{town.people[id]!.name}</button>;

/** What reached the ruler, day by day. */
export function Heard({ town, go }: { town: Town; go: Go }) {
  const days = [...new Set(town.events.map(e => e.day))];
  return <section aria-label="What you heard"><p className="soft">This is what everyone knows and what your officials told you. More happens than you hear.</p>{!days.length && <p>You haven’t heard anything yet.</p>}{days.map(d => <div key={d} className="day"><h3>Day {d}</h3><ul className="feed">{town.events.filter(e => e.day === d).map(e => <li key={e.id}><button className="quiet line" onClick={() => go.event(e.id)}>{e.text.replace(/^(The Free Voice: |The Town News: )\1/, '$1')}</button><small>{when(e)}{e.told >= 0 && !e.text.startsWith(town.people[e.told]!.name) && `. ${town.people[e.told]!.name} told you`}</small></li>)}</ul></div>)}</section>;
}

/** What is going on, told as stories about people. Only for a ruler who sees everything. */
export function Live({ town, go }: { town: Town; go: Go }) {
  return <section aria-label="Stories">{town.stories.length ? town.stories.map(s => <Story key={s.id} s={s} town={town} go={go} />) : <p className="soft">Nothing special has happened yet. Let time pass.</p>}</section>;
}

function Story({ s, town, go }: { s: Town['stories'][number]; town: Town; go: Go }) {
  const law = town.laws.find(l => l.id === s.law), last = s.moments.at(-1)!;
  return <article className="story"><h3>{s.title}</h3><p className="soft">{when(last)}{law && !law.repeals && <>. It is about your rule “{law.text}”</>}</p>
    {s.earlier > 0 && <p className="soft">{s.earlier} earlier {s.earlier === 1 ? 'moment' : 'moments'} not shown.</p>}
    <ul>{s.moments.map(m => { const st = stanceOf(m.stance), to = /^(everyone|all|everybody)?$/i.test(m.to) ? '' : ` to ${m.to}`; return <li key={m.n + '-' + m.who}><p className="by"><Name id={m.who} town={town} go={go} /><span className="soft">{town.people[m.who]!.trade}, {m.feeling}</span>{st && <span className="stance"><i className={st[2]} />{st[1]}</span>}</p>
      {m.words && <p className="said">“{m.words}”{to && <small>{to}</small>}</p>}{m.thought && <p className="thinks"><b>Thinks:</b> {m.thought}</p>}
      {m.does.map(d => <p className="does" key={d.id}>{stop(d.text)} <button className="quiet" onClick={() => go.event(d.id)}>Why?</button></p>)}</li>; })}</ul></article>;
}

/** One event: what led to it, who had a part in it, and what came after. */
export function Trace({ id, town, go }: { id: number; town: Town; go: Go }) {
  const sight = useSight(), [t, setT] = useState<EventDetail | null>(null), [error, setError] = useState(false);
  useEffect(() => { let on = true; fetch(seen('api/event/' + id)).then(async r => { if (!r.ok) throw new Error(); const j = await r.json() as EventDetail; if (on) { setT(j); setError(false); } }).catch(() => { if (on) setError(true); }); return () => { on = false; }; }, [id, town.version, sight]);
  const e = t?.event.id === id ? t.event : null, who = e && e.who >= 0 ? town.people[e.who]! : null;
  const cast = (title: string, ids: number[]) => ids.length > 0 && <div><dt>{title}</dt><dd>{ids.slice(0, 12).map((i, k) => <span key={i}>{k > 0 && ', '}<Name id={i} town={town} go={go} /></span>)}{ids.length > 12 && ` and ${ids.length - 12} more`}</dd></div>;
  const list = (events: EventDetail['after']) => <ul className="feed">{events.map(x => <li key={x.id}><button className="quiet line" onClick={() => go.event(x.id)}>{x.text}</button><small>{when(x)}</small></li>)}</ul>;
  return <section aria-label="What happened">{!e && <h2 tabIndex={-1}>{error ? 'Nobody has told you about this' : 'Loading'}</h2>}{error && !e && <p>Something happened, but you don’t know what. Ask people in town.</p>}
    {e && t && <><h2 id="trace" tabIndex={-1}>{e.text}</h2><p className="soft">{when(e)}</p>
      {t.thought && who && <blockquote><small>What {who.name} thought</small>{t.thought}</blockquote>}
      {(e.why || t.before.length > 0) && <h3>What happened before</h3>}{e.why && who && <p>{who.name} had just heard: {e.why}</p>}{list(t.before)}
      <h3>Who was part of it</h3><dl className="cast">{t.law ? <div><dt>Your rule</dt><dd>“{t.law.text}”{t.law.ended !== null && ', since removed'}</dd></div> : who && <div><dt>Decided by</dt><dd><Name id={e.who} town={town} go={go} /></dd></div>}
        {cast(e.kind === 'decree' ? 'Who told people or made them follow it' : 'Who did it', t.carried)}{cast('Who was hurt by it', t.hurt)}{cast('Who was helped by it', t.gained)}{cast('Who likes it', t.favour)}{cast('Who wants to break or fight it', t.against)}</dl>
      <h3>What happened next</h3>{t.after.length ? list(t.after) : <p className="soft">Nothing yet.</p>}{t.more > 0 && <p className="soft">And {t.more} more.</p>}
      <p className="soft foot">This shows what happened first and what happened next. It doesn’t prove that one thing caused the other.</p></>}</section>;
}
