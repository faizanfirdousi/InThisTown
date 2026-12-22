import type { Development } from '@inthistown/server/types';
import { useEffect, useState } from 'react';
import { Face } from './Face.tsx';
import { TownMap } from './TownMap.tsx';
import type { Town } from './api.ts';
import type { Moves, Sheet } from './nav.ts';

const SLOT = ['morning', 'afternoon', 'evening'], stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* it will simply be shown again */ } };
export const when = (e: { day: number; slot: number }) => `Day ${e.day}, ${SLOT[e.slot]}`;
export function follow(d: Development, nav: Moves): void { const o = d.opens; if (o.to === 'decrees' || o.to === 'authority') nav.visit(o.to); else if (o.to === 'chronicle') nav.visit(o.to, 1); else nav.open(o as Sheet); }

export function Matter({ d, town, nav, i = 0 }: { d: Development; town: Town; nav: Moves; i?: number }) {
  return <li className={'matter' + (d.urgent ? ' urgent' : '')} style={{ animationDelay: i * 70 + 'ms' }}>{d.faces.length > 0 && <div className="faces">{d.faces.slice(0, 2).map(f => <Face key={f} p={town.people[f]!} size={46} />)}</div>}
    <div><h3>{d.title}</h3>{d.text && <p>{d.text}</p>}<button onClick={() => follow(d, nav)} aria-label={`${d.about === 'news' ? 'Read the news' : 'Look into it'}: ${d.title}`}>{d.about === 'news' ? 'Read the news' : 'Look into it'}</button></div></li>;
}

/** What happened since this browser last had the town open. */
function useAway(town: Town): [{ since: number; matters: Development[] } | null, () => void] {
  const key = 'inthistown-seen-' + town.open_town, now = town.day * 3 + town.slot, [away, setAway] = useState(() => { const was = Number(stored(key)), matters = town.developments.filter(d => d.day * 3 + d.slot > was).slice(0, 4); return was && now - was >= 3 && now > was && matters.length ? { since: was, matters } : null; });
  useEffect(() => { store(key, String(now)); }, [key, now]);
  return [away, () => setAway(null)];
}

const HINTS = [['map', 'This is Bellmere', 'Everyone here makes their own choices. Tap a building to see who is there. Tap a person to meet them.'], ['matters', 'Problems show up here', 'You only know what people tell you. They may be wrong, or lying. If something looks strange, look into it.'], ['order', 'Make your own rules', 'Write a rule, then press Play. People may like it, hate it or break it.']] as const;
/** Three short hints on the real screen, once. */
export function Hints() {
  const [at, setAt] = useState(() => stored('inthistown-hints') ? 3 : 0), hint = HINTS[at], done = () => { setAt(3); store('inthistown-hints', '1'); };
  useEffect(() => { if (!hint) return; const el = document.querySelector('.home .' + hint[0]); el?.classList.add('lit-up'); el?.scrollIntoView({ block: 'nearest' }); return () => el?.classList.remove('lit-up'); }, [hint]);
  return hint ? <aside className="hint" key={at} aria-label="A short introduction"><small>{at + 1} of 3</small><h2>{hint[1]}</h2><p>{hint[2]}</p><div className="row"><button className="go" onClick={() => at === 2 ? done() : setAt(at + 1)}>{at === 2 ? 'Start' : 'Next'}</button>{at < 2 && <button className="quiet" onClick={done}>Skip</button>}</div></aside> : null;
}

/** The first screen answers one question: what needs me now? */
export function Home({ town, ruler, nav }: { town: Town; ruler: boolean; nav: Moves }) {
  const [more, setMore] = useState(false), [away, forget] = useAway(town), top = nav.stack.at(-1), law = town.laws.findLast(l => l.state === 'force' && l.ended === null), list = town.developments, shown = away?.matters ?? list.slice(0, more ? 12 : 3);
  return <div className="home"><TownMap town={town} chosen={top?.to === 'spot' ? top.id : ''} person={top?.to === 'person' ? top.id : -1} onSpot={id => nav.open({ to: 'spot', id })} onPerson={id => nav.open({ to: 'person', id })} />
    <section className="needs" aria-label="What needs you"><div className="matters">{away ? <><h2>While you were away</h2><p className="soft">{Math.floor((town.day * 3 + town.slot - away.since) / 3)} {town.day * 3 + town.slot - away.since < 6 ? 'day' : 'days'} went by in Bellmere.</p></> : <h2>{list.length ? 'Look at this' : 'All is quiet in Bellmere'}</h2>}
      {shown.length ? <ul>{shown.map((d, i) => <Matter key={d.id} d={d} town={town} nav={nav} i={i} />)}</ul> : <p className="soft">{town.laws.length ? 'Nothing needs you right now.' : `${town.stats.people} people live here, each with their own past, religion, job and secrets.`} {town.running ? 'Time is passing.' : 'Press Play to let time pass.'}</p>}
      {away ? <button onClick={forget}>See what is happening now</button> : list.length > 3 && <button className="quiet" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show less' : `${list.length - 3} more`}</button>}</div>
      {law && !law.repeals && <button className="latest" onClick={() => nav.visit('decrees')}><small>Your newest rule</small><b>“{law.text.length > 90 ? law.text.slice(0, 88) + '…' : law.text}”</b><meter min={0} max={town.stats.people} value={law.knows} aria-label="People who have heard of it" /><small className="num">{law.knows} of {town.stats.people} have heard</small></button>}
      {ruler ? <div className="order"><button className="go" onClick={() => nav.open({ to: 'decree' })}>Write a rule</button><button onClick={() => nav.open({ to: 'records' })}>Ask about the town</button></div> : <p className="soft order">You are only watching. Only the ruler can write rules.</p>}</section><Hints /></div>;
}
