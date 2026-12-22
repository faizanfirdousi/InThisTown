import { useEffect, useRef, useState } from 'react';
import { date, fmt, signed } from '../content/labels.ts';
import { Decide } from './Decide.tsx';
import { Ideas } from './Ideas.tsx';
import { Lives } from './Lives.tsx';
import { Results, recent } from './Results.tsx';
import { Test } from './Test.tsx';
import { TownView } from './TownView.tsx';
import { useSession } from './useSession.ts';

const TABS = [['decide', 'Decide'], ['results', 'Results'], ['lives', 'Lives'], ['test', 'Test'], ['ideas', 'Ideas']] as const;
type Tab = typeof TABS[number][0];
const SPEEDS = [[0.5, 'Slow'], [4, 'Mid'], [30, 'Fast']] as const;

function Header() {
  const s = useSession(), [shared, setShared] = useState(''), A = s.mine.hist, B = s.ordinary.hist, now = A.at(-1);
  async function share() {
    const link = s.link();
    try { await navigator.clipboard.writeText(link); setShared('Link copied. It holds this town’s people, rules and history.'); }
    catch { setShared(link); }
  }
  const gdp = recent(A, 'gdp', 4), gdp0 = recent(B, 'gdp', 4), pct = Math.round((gdp / Math.max(gdp0, 0.01) - 1) * 100), diff = (m: 'well' | 'crime') => { const d = Math.round(recent(A, m, 4) - recent(B, m, 4)); return d ? signed(d) + ' vs ordinary' : 'same as ordinary'; };
  return <header><div className="bar"><h1>The Lab<span className="num">Bellmere. {date(s.mine.day)}</span></h1>
    <button className="go play" onClick={() => s.play(!s.playing)}>{s.playing ? 'Pause' : 'Play'}</button>
    <div className="speeds" role="group" aria-label="Speed">{SPEEDS.map(([v, n]) => <button key={n} aria-pressed={s.speed === v} onClick={() => s.setSpeed(v)}>{n}</button>)}</div>
    <button className="share" onClick={() => void share()}>Share</button></div>
    {now && <dl className="stats num"><div><dt>Output</dt><dd>{fmt(gdp)}<small>{pct ? signed(pct) + '% vs ordinary' : 'same as ordinary'}</small></dd></div><div><dt>Wellbeing</dt><dd>{fmt(recent(A, 'well', 4))}<small>{diff('well')}</small></dd></div><div><dt>Crime</dt><dd>{fmt(recent(A, 'crime', 4), 1)}<small>{diff('crime')}</small></dd></div><div><dt>Approval poll</dt><dd>{fmt(now.says)}%<small>really {fmt(now.approve)}%</small></dd></div></dl>}
    <div role="status">{shared && <p className="notice">{shared} <button className="quiet" onClick={() => setShared('')}>Close</button></p>}{s.notice && <p className="notice">{s.notice} {s.visiting ? <><button className="quiet" onClick={() => s.goBack()}>Back to my own town</button> <button className="quiet" onClick={() => s.keep()}>Keep this town instead</button></> : <button className="quiet" onClick={() => { s.notice = ''; s.changed(); }}>Close</button>}</p>}</div>
  </header>;
}

export function App() {
  const s = useSession(), [tab, setTab] = useState<Tab>('decide'), bar = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => { if (location.hash.startsWith('#town=')) s.open(); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, [s]);
  const go = (t: Tab) => { setTab(t); bar.current?.scrollIntoView({ block: 'nearest' }); };
  const key = (e: React.KeyboardEvent) => { // arrow keys move between tabs
    const i = TABS.findIndex(t => t[0] === tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (n === null) return; e.preventDefault(); const next = TABS[(n + TABS.length) % TABS.length]![0]; setTab(next); document.getElementById('t-' + next)?.focus();
  };
  return <><Header /><main><TownView onPick={id => { s.pick(id); go('lives'); }} />
    <div className="tabs" role="tablist" aria-label="Sections" ref={bar} onKeyDown={key}>{TABS.map(([id, name]) => <button key={id} id={'t-' + id} role="tab" aria-selected={tab === id} aria-controls="panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>{name}</button>)}</div>
    <div role="tabpanel" id="panel" aria-labelledby={'t-' + tab}>
      {tab === 'decide' && <Decide />}{tab === 'results' && <Results />}{tab === 'lives' && <Lives />}{tab === 'ideas' && <Ideas onTry={() => go('results')} />}
      <div hidden={tab !== 'test'}><Test /></div>
    </div><p className="key"><a href="./">Back to the town of AI people</a></p></main></>;
}
