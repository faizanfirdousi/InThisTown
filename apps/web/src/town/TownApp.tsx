import { useEffect, useMemo, useRef, useState } from 'react';
import { TownMap } from '../ui/drawTown.ts';
import type { MapTown } from '../ui/drawTown.ts';
import { savedKey, saveKey, send, useTown } from './api.ts';
import type { Town } from './api.ts';
import { Live, Paper, People } from './Panels.tsx';
import { Numbers } from './Numbers.tsx';
import { Composer, Rules } from './Rule.tsx';

const SLOT = ['Morning', 'Afternoon', 'Evening'], TABS = [['live', 'Live'], ['rules', 'Rules'], ['numbers', 'Numbers'], ['paper', 'Paper'], ['people', 'People']] as const;
type Tab = typeof TABS[number][0];
/* On the map two colours are enough: with the rule, or not. The bar beside it has the detail. */
const COLOUR: Record<string, string> = { support: '#1f5fa8', obey: '#1f5fa8', break_secretly: '#d63216', fight_openly: '#d63216' };
const n1 = (x: number) => x.toLocaleString('en', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

function Map({ town, picked, onPick }: { town: Town; picked: number; onPick: (id: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), map = useRef<TownMap>(null);
  const law = town.laws.at(-1), said = new Set(town.voices.filter(v => v.words).slice(0, 3).map(v => v.id));
  const view = useMemo<MapTown>(() => ({ day: town.day, events: [...town.events].reverse(), people: town.people.map(p => ({ id: p.id, alive: p.alive, here: p.here, jail: p.jailed ? 1 : 0, protesting: p.protesting, where: p.where, job: p.job, stress: /afraid|angry|sad|worried|ashamed/.test(p.feeling) ? 1 : 0, words: said.has(p.id) ? p.words : '', thinking: town.thinking.includes(p.id), colour: law && !p.knows.includes(law.id) ? '#fff' : law && p.stance ? COLOUR[p.stance] ?? '#f5b727' : law ? '#f5b727' : '#fff' })) }), [town]);
  const now = useRef({ view, picked, slot: town.slot }); now.current = { view, picked, slot: town.slot };
  useEffect(() => {
    const el = canvas.current!, m = map.current = new TownMap(el, true), still = matchMedia('(prefers-reduced-motion: reduce)'); let frame = 0;
    const loop = () => { const s = now.current; m.draw(s.view, { clock: s.slot === 2 ? 0.8 : 0.3, speed: 1, playing: true, picked: s.picked, still: still.matches, talk: true }); frame = requestAnimationFrame(loop); };
    const size = new ResizeObserver(() => m.resize()); size.observe(el); void document.fonts.ready.then(() => m.resize()); frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); size.disconnect(); };
  }, []);
  return <div className="town"><canvas ref={canvas} role="img" aria-label="Map of the town with every resident. The People tab lists the same people by name." onClick={e => { const r = e.currentTarget.getBoundingClientRect(), id = map.current!.personAt(e.clientX - r.left, e.clientY - r.top); if (id >= 0) onPick(id); }} />
    <p className="key">{law ? <><span><i className="s-none" />Hasn’t heard</span><span><i className="s-heard" />Heard, no view yet</span><span><i className="s-for" />For it or going along</span><span><i className="s-no" />Breaking or fighting it</span></> : <span>Everyone here is their own AI person.</span>}<span>Tap anyone to read their mind</span></p></div>;
}

function Key({ onDone }: { onDone: () => void }) {
  const [key, setKey] = useState(''), [error, setError] = useState('');
  return <form className="row" onSubmit={async e => { e.preventDefault(); saveKey(key.trim()); const bad = await send('api/control', { do: 'check' }); if (bad) { saveKey(''); setError(bad); } else onDone(); }}>
    <label htmlFor="key">Ruler’s key</label><input id="key" type="password" autoComplete="current-password" value={key} onChange={e => setKey(e.target.value)} /><button className="go" disabled={!key.trim()}>Take office</button>{error && <p className="error" role="alert">{error}</p>}</form>;
}

function Stats({ town }: { town: Town }) {
  const s = town.stats;
  return <dl className="stats num"><div><dt>Say they like you</dt><dd>{n1(s.pub)}<small>out of 10</small></dd></div><div><dt>Really like you</dt><dd>{n1(s.priv)}<small>out of 10</small></dd></div><div><dt>In work</dt><dd>{Math.round(town.now.work)}%</dd></div><div><dt>Protesting</dt><dd>{s.protesting}</dd></div><div><dt>In jail</dt><dd>{s.jailed}</dd></div></dl>;
}

function doing(town: Town): string {
  const names = town.thinking.map(i => town.people[i]!.name);
  if (town.status === 'thinking') return `${names.length ? names.slice(0, 2).join(' and ') + (names.length > 2 ? ` and ${names.length - 2} more are` : names.length > 1 ? ' are' : ' is') + ' thinking' : town.laws.some(l => !l.does && l.ended === null) ? 'Your rule is being worked out' : 'Someone is writing the news'}. ${Math.min(town.thoughts, town.focus)} of ${town.focus} this ${SLOT[town.slot]!.toLowerCase()}`;
  return town.status === 'waiting' ? 'Time is passing' : town.status === 'resting' ? 'Resting until tomorrow' : town.status === 'stopped' ? 'Stopped' : 'Paused. Press Play to let time pass';
}

function Header({ town, lost, ruler, setRuler }: { town: Town; lost: boolean; ruler: boolean; setRuler: () => void }) {
  const [error, setError] = useState(''), [asking, setAsking] = useState(false), act = async (what: string) => setError(await send('api/control', { do: what }) ?? '');
  return <header><div className="bar"><h1>InThisTown<span className="num"><b>Day {town.day}, {SLOT[town.slot]!.toLowerCase()}.</b> {doing(town)}</span></h1>
    {ruler ? <button className="go play" onClick={() => void act(town.running ? 'pause' : 'play')}>{town.running ? 'Pause' : 'Play'}</button> : <button aria-expanded={asking} onClick={() => setAsking(!asking)}>I’m the ruler</button>}</div>
    {asking && !ruler && <Key onDone={() => { setAsking(false); setRuler(); }} />}
    <div role="status">{lost && <p className="notice">The connection to the town was lost. Trying again.</p>}{error && <p className="notice">{error}</p>}{town.message && <p className="notice">{town.message}</p>}{town.ai === 'demo' && <p className="notice"><b>Demo.</b> These people follow a script and aren’t AI.</p>}</div>
  </header>;
}

export function TownApp() {
  const { town, lost } = useTown(), [tab, setTab] = useState<Tab>('live'), [picked, setPicked] = useState(-1), [ruler, setRuler] = useState(() => savedKey() !== ''), bar = useRef<HTMLDivElement>(null);
  if (!town) return <main><p className="notice" role="status">{lost ? 'The town’s server can’t be reached. Trying again.' : 'Opening the town.'}</p></main>;
  const go = (t: Tab) => { setTab(t); bar.current?.scrollIntoView({ block: 'nearest' }); }, pick = (id: number) => { setPicked(id); go('people'); };
  const key = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex(t => t[0] === tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (n === null) return; e.preventDefault(); const next = TABS[(n + TABS.length) % TABS.length]![0]; setTab(next); document.getElementById('t-' + next)?.focus();
  };
  const rules = town.open || ruler;
  return <><Header town={town} lost={lost} ruler={rules} setRuler={() => setRuler(true)} /><main className="board"><div className="side-map"><Map town={town} picked={picked} onPick={pick} /><Stats town={town} />
    {town.budget && <p className="soft cost num">${town.budget.used.toFixed(2)} of ${town.budget.limit} for AI today</p>}</div>
    <div className="side-rule">{rules ? <Composer town={town} onSent={() => setTab('live')} /> : <p className="soft watch">You are watching. Only the ruler can make rules.</p>}</div>
    <div className="side-talk">    <div className="tabs" role="tablist" aria-label="Sections" ref={bar} onKeyDown={key}>{TABS.map(([id, name]) => <button key={id} id={'t-' + id} role="tab" aria-selected={tab === id} aria-controls="panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{name}</button>)}</div>
    <div role="tabpanel" id="panel" aria-labelledby={'t-' + tab}>{tab === 'live' && <Live town={town} ruler={rules} onPick={pick} />}{tab === 'numbers' && <Numbers town={town} />}{tab === 'rules' && <Rules town={town} ruler={rules} onPick={pick} />}{tab === 'paper' && <Paper town={town} />}{tab === 'people' && <People town={town} picked={picked} onPick={setPicked} />}</div></div>
  </main></>;
}
