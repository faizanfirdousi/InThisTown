import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Case } from './Case.tsx';
import { Decree, Records } from './Decree.tsx';
import { FaceCut } from './Face.tsx';
import { Government } from './Government.tsx';
import { Home } from './Home.tsx';
import { Groups, OneGroup } from './Groups.tsx';
import { Heard, Live, Trace } from './Live.tsx';
import type { Go } from './Live.tsx';
import { Numbers } from './Numbers.tsx';
import { Paper, People } from './Panels.tsx';
import { Person } from './Person.tsx';
import { Rules } from './Rule.tsx';
import { Spot } from './Spot.tsx';
import { WhatIf } from './WhatIf.tsx';
import { savedKey, saveKey, send, setSight, usePerson, useSight, useTown } from './api.ts';
import type { Town } from './api.ts';
import { PLACES, useNav } from './nav.ts';
import type { Moves, Place, Sheet } from './nav.ts';

const SLOT = ['Morning', 'Afternoon', 'Evening'], one = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const ICON: Record<Place, string> = { town: 'M3 11 12 4l9 7M5.5 9.5V20h13V9.5M10 20v-6h4v6', people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.3-4 3-6 6.5-6s6.2 2 6.5 6M16 11a3 3 0 1 0-1-5.8M17.5 14.5c2.5.4 3.8 2.3 4 5.5', authority: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M3.5 20h17M5 17h14', decrees: 'M6 3h10l3 3v15H6zM9 9h7M9 13h7M9 17h4', chronicle: 'M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14' };
const PARTS: Partial<Record<Place, string[]>> = { people: ['Everyone', 'Groups and shops'], authority: ['Who decides', 'How the town is doing'], chronicle: ['What you heard', 'Newspapers', 'Try another way'] };

function Key({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState(''), [error, setError] = useState('');
  return <form className="row" onSubmit={async e => { e.preventDefault(); saveKey(key.trim()); const bad = await send('api/control', { do: 'check' }); if (bad) { saveKey(''); setError(bad); } else onDone(); }}>
    <label htmlFor="key">Ruler’s password</label><input id="key" type="password" autoComplete="current-password" value={key} onChange={e => setKey(e.target.value)} /><button className="go" disabled={!key.trim()}>Start ruling</button>{error && <p className="error" role="alert">{error}</p>}</form>;
}

/** Start again. The old town is kept, so nothing is lost by it. */
function Reset({ onDone }: { onDone: () => void }) {
  const [size, setSize] = useState(60), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  return <section className="drawer" aria-label="Reset"><p><b>Start again from day 1?</b> You get new people and no rules. Your town now is saved. You can open it again in News, under Try another way.</p>
    <div className="ctl"><label htmlFor="size">How many people</label><output htmlFor="size">{size}</output><input id="size" type="range" min={30} max={120} step={10} value={size} onChange={e => setSize(+e.target.value)} /></div>
    <p className="soft">People live in families, and about one in four is a child. Babies are born and old people die. Ten days in the town are one year of life.</p>
    <div className="row"><button className="go" disabled={busy} onClick={async () => { setBusy(true); const bad = await send('api/control', { do: 'new', size }); setBusy(false); if (bad) setError(bad); else onDone(); }}>{busy ? 'Starting' : 'Yes, start again'}</button><button onClick={onDone}>No, keep my town</button></div>{error && <p className="error" role="alert">{error}</p>}</section>;
}
function Forward({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('');
  return <section className="drawer" aria-label="Fast forward"><p><b>How many days?</b> This takes seconds, because the AI rests. People follow simple habits: they work, eat, pay and protest, but they don’t really think or talk.</p>
    <div className="row">{[1, 5, 10, 30].map(d => <button key={d} onClick={async () => { const bad = await send('api/control', { do: 'fast', days: d }); if (bad) setError(bad); else onDone(); }}>{d} {d === 1 ? 'day' : 'days'}</button>)}<button className="quiet" onClick={onDone}>Cancel</button></div>{error && <p className="error" role="alert">{error}</p>}</section>;
}

function doing(town: Town): string {
  if (town.fast) return `Fast forward to day ${town.fast}`;
  const names = town.thinking.map(i => town.people[i]!.name.split(' ')[0]!);
  if (town.status === 'thinking') return names.length ? `${names.slice(0, 2).join(' and ')}${names.length > 2 ? ` and ${names.length - 2} more are` : names.length > 1 ? ' are' : ' is'} thinking` : town.laws.some(l => l.state === 'voting' && l.does) ? 'The council is voting' : town.government.election ? 'The town is voting' : town.laws.some(l => !l.does && l.ended === null) ? 'The town hall is reading your rule' : town.cases.some(c => !c.ready) ? 'Someone is collecting your tax' : 'Someone is writing';
  return town.status === 'waiting' ? 'Time is passing' : town.status === 'resting' ? 'Resting until tomorrow' : town.status === 'stopped' ? 'Stopped' : 'Paused';
}
const Sky = ({ slot }: { slot: number }) => <svg className="sky" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">{slot === 2 ? <path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5z" fill="currentColor" /> : <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy={slot ? 12 : 15} r="4.2" fill="currentColor" />{slot ? <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /> : <path d="M2 20.5h20M12 5v3M4 9.5l2 1.5M20 9.5 18 11" />}</g>}</svg>;

function Top({ town, lost, ruler, setRuler }: { town: Town; lost: boolean; ruler: boolean; setRuler: () => void }) {
  const [error, setError] = useState(''), [asking, setAsking] = useState(false), [open, setOpen] = useState<'' | 'reset' | 'forward'>(''), going = town.running || town.fast > 0, sight = useSight();
  return <header className="top"><div className="bar"><Sky slot={town.slot} /><div className="time"><h1>Bellmere{town.towns.length > 1 && <small className="which">{town.towns.find(t => t.id === town.open_town)!.name}</small>}</h1><p className="num"><b>Day {town.day}, {SLOT[town.slot]!.toLowerCase()}</b><span> {doing(town)}</span></p></div>
    {ruler && <><button className="tool" aria-expanded={open === 'reset'} onClick={() => setOpen(open === 'reset' ? '' : 'reset')}>Reset</button><button className="tool" aria-expanded={open === 'forward'} disabled={town.fast > 0} onClick={() => setOpen(open === 'forward' ? '' : 'forward')}>Fast forward</button></>}
    <button className="sight" aria-pressed={sight} aria-label="See everything" title="Show what people think and hide" onClick={() => setSight(!sight)}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M2 12c3-5 6-7.5 10-7.5S19 7 22 12c-3 5-6 7.5-10 7.5S5 17 2 12z" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="3.2" fill="currentColor" />{!sight && <path d="M4 20 20 4" stroke="currentColor" strokeWidth="1.8" />}</svg><span>See everything</span></button>
    {ruler ? <button className="go play" onClick={async () => setError(await send('api/control', { do: going ? 'pause' : 'play' }) ?? '')}>{going ? 'Pause' : 'Play'}</button> : <button aria-expanded={asking} onClick={() => setAsking(!asking)}>I’m the ruler</button>}</div>
    {open === 'reset' && ruler && <Reset onDone={() => setOpen('')} />}{open === 'forward' && ruler && <Forward onDone={() => setOpen('')} />}
    {asking && !ruler && <Key onDone={() => { setAsking(false); setRuler(); }} />}
    <div role="status">{lost && <p className="notice">The connection to the town was lost. Trying again.</p>}{error && <p className="notice">{error}</p>}{town.message && <p className="notice">{town.message}</p>}{town.ai === 'demo' && <p className="notice demo"><b>Demo.</b> These people follow a script and aren’t AI.</p>}</div></header>;
}

function Position({ town }: { town: Town }) {
  const s = town.stats;
  return <><dl className="stats num"><div><dt>Say they like you</dt><dd>{one(s.pub)}<small>out of 10</small></dd></div><div><dt>Really like you</dt><dd>{s.priv === null ? '?' : one(s.priv)}<small>{s.priv === null ? 'you can’t know this' : 'out of 10'}</small></dd></div><div><dt>Town money</dt><dd>{Math.round(s.treasury).toLocaleString('en')}<small>coins</small></dd></div><div><dt>Protesting now</dt><dd>{s.protesting}<small>{s.protesting === 1 ? 'person' : 'people'}</small></dd></div></dl>{town.budget && <p className="soft num">${town.budget.used.toFixed(2)} of ${town.budget.limit} for AI today</p>}<Numbers town={town} /></>;
}

function OnePerson({ id, town, ruler, go, nav }: { id: number; town: Town; ruler: boolean; go: Go; nav: Moves }) { const p = usePerson(id, town.version); return p ? <Person p={p} ruler={ruler} go={go} nav={nav} town={town} /> : <h2 tabIndex={-1}>{town.people[id]?.name ?? 'Nobody by that name'}</h2>; }

/** Everything that opens, opens here: beside the map on a computer, up from the bottom on a phone. */
function Panel({ sheet, nav, children }: { sheet: Sheet; nav: Moves; children: ReactNode }) {
  const box = useRef<HTMLElement>(null), key = JSON.stringify(sheet), { close } = nav;
  useEffect(() => { box.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }); box.current?.querySelector('.panel-body')?.scrollTo({ top: 0 }); }, [key]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [close]);
  return <aside className="panel" ref={box} aria-label="Details"><div className="panel-top"><button onClick={nav.back}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" /></svg>Back</button>{nav.stack.length > 1 && <button className="quiet" onClick={close}>Close all</button>}</div><div className="panel-body" key={key} tabIndex={0} role="group" aria-label="What you opened">{children}</div></aside>;
}

export function TownApp() {
  const { town, lost } = useTown(), nav = useNav(town?.open_town), [ruler, setRuler] = useState(() => savedKey() !== '');
  useEffect(() => { if (nav.place !== 'town') document.getElementById('place')?.scrollTo?.({ top: 0 }); scrollTo({ top: 0 }); }, [nav.place, nav.part]);
  if (!town) return <main className="opening"><p role="status">{lost ? 'The town’s server can’t be reached. Trying again.' : 'Opening the town'}</p></main>;
  const rules = town.open || ruler, top = nav.stack.at(-1), parts = PARTS[nav.place], part = parts?.[nav.part] ? nav.part : 0, name = PLACES.find(p => p[0] === nav.place)![1], urgent = town.developments.filter(d => d.urgent).length;
  const go: Go = { person: id => nav.open({ to: 'person', id }), event: id => nav.open({ to: 'event', id }), rules: () => nav.visit('decrees'), government: () => nav.visit('authority'), group: id => nav.open({ to: 'group', id }), write: () => nav.open({ to: 'decree' }) };
  const write = rules && <button className="go write" onClick={() => nav.open({ to: 'decree' })}>Write a rule</button>;
  return <div className={'shell at-' + nav.place + (top ? ' opened' : '')}><FaceCut /><Top town={town} lost={lost} ruler={rules} setRuler={() => setRuler(true)} />
    <nav className="places" aria-label="Places">{PLACES.map(([id, n]) => <button key={id} aria-current={nav.place === id ? 'page' : undefined} onClick={() => nav.visit(id)}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d={ICON[id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" /></svg>{n}{id === 'town' && urgent > 0 && nav.place !== 'town' && <i className="num" aria-label={`, ${urgent} waiting for you`}>{urgent}</i>}</button>)}</nav>
    <main id="place">{nav.place === 'town' ? <Home key={town.open_town} town={town} ruler={rules} nav={nav} /> : <div className="page" key={nav.place + part}><div className="page-top"><h2>{name}</h2>{nav.place === 'decrees' && write}</div>
      {parts && <div className="parts-nav" role="group" aria-label={name}>{parts.map((n, i) => <button key={n} aria-pressed={i === part} onClick={() => nav.visit(nav.place, i)}>{n}</button>)}</div>}
      {nav.place === 'people' && (part === 0 ? <People town={town} go={go} /> : <Groups town={town} go={go} />)}{nav.place === 'authority' && (part === 0 ? <Government town={town} ruler={rules} go={go} /> : <Position town={town} />)}{nav.place === 'decrees' && <Rules town={town} ruler={rules} onPick={go.person} />}{nav.place === 'chronicle' && (part === 0 ? town.all ? <Live town={town} go={go} /> : <Heard town={town} go={go} /> : part === 1 ? <Paper town={town} /> : <WhatIf town={town} ruler={rules} />)}</div>}</main>
    {top && <Panel sheet={top} nav={nav}>{top.to === 'person' ? <OnePerson id={top.id} town={town} ruler={rules} go={go} nav={nav} /> : top.to === 'event' ? <Trace id={top.id} town={town} ruler={rules} go={go} /> : top.to === 'group' ? <OneGroup name={top.id} town={town} go={go} /> : top.to === 'case' ? <Case id={top.id} town={town} ruler={rules} nav={nav} /> : top.to === 'spot' ? <Spot id={top.id} town={town} nav={nav} go={go} /> : top.to === 'decree' ? rules && <Decree town={town} nav={nav} /> : <Records />}</Panel>}</div>;
}
