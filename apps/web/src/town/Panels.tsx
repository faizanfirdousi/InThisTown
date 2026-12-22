import type { PersonDetail } from '@inthistown/server/types';
import { useDeferredValue, useEffect, useState } from 'react';
import { usePerson } from './api.ts';
import { Changes, Remove, Spread, stanceOf } from './Rule.tsx';
import type { Town } from './api.ts';

const WHERE: Record<string, string> = { home: 'at home', work: 'at the Works', market: 'at the market', square: 'in the square', tavern: 'in the tavern', hall: 'at the town hall', jail: 'in jail', farm: 'on the farm', school: 'at the school', court: 'at the court', temple: 'at the temple', clinic: 'at the clinic' };
const faithOf = (p: { faith: string; hides: boolean }) => p.faith === 'no faith' ? 'no faith' : p.faith + (p.hides ? ' in secret' : '');
const BIG = /decree|speech|paper|fall|change/;

/** What people say, think and do, newest first. */
export function Live({ town, ruler, onPick }: { town: Town; ruler: boolean; onPick: (id: number) => void }) {
  const law = town.laws.at(-1), items = [...town.voices.map(v => ({ at: v.day * 3 + v.slot, n: v.n, v, e: null })), ...town.events.map(e => ({ at: e.day * 3 + e.slot, n: e.tick, v: null, e }))].sort((a, b) => b.n - a.n).slice(0, 40);
  return <section aria-label="Live">{law && <article className="now"><small>{law.repeals ? 'You removed a rule' : law.ended !== null ? 'Removed' : 'Your newest rule'}</small><h2>“{law.repeals ? town.laws.find(l => l.id === law.repeals)!.text : law.text}”</h2><Changes law={law} /><Spread law={law} people={town.stats.people} />{ruler && <Remove law={law} />}</article>}
    <h2>What people say and think</h2>{!items.length && <p className="soft">Nobody has said anything yet. Announce a rule, or press Play to watch an ordinary day.</p>}
    <ul className="voices">{items.map(({ v, e }) => v ? <Voice key={'v' + v.n} v={v} town={town} onPick={onPick} /> : e && <li key={'e' + e.id} className={BIG.test(e.kind) ? 'news big' : 'news'}>{e.text}</li>)}</ul></section>;
}
function Voice({ v, town, onPick }: { v: Town['voices'][number]; town: Town; onPick: (id: number) => void }) {
  const p = town.people[v.id]!, s = stanceOf(v.stance), to = /^(everyone|all|everybody)/i.test(v.to) ? '' : v.to;
  return <li className="voice"><p className="by"><button className="quiet" onClick={() => onPick(v.id)}>{p.name}</button> <span className="soft">{p.trade}, {faithOf(p)}, {v.feeling}</span>{s && <span className="stance"><i className={s[2]} />{s[1]}</span>}</p>
    {v.words && <p className="said">“{v.words}”{to && <small>to {to}</small>}</p>}{v.thought && <p className="thinks"><b>Thinks:</b> {v.thought}</p>}{v.does.map((d, i) => <p className="does" key={i}>{d}</p>)}</li>;
}

export function Paper({ town }: { town: Town }) {
  return <section aria-label="The Bellmere Post">{town.papers.length ? town.papers.map(p => <article className="edition" key={p.day + p.headline}><p className="soft">The Bellmere Post, day {p.day}. Edited by {p.editor}</p><h2>{p.headline}</h2><p>{p.body}</p></article>) : <p className="soft">The first Bellmere Post comes out after your first rule, or tomorrow morning.</p>}</section>;
}

function Person({ p, onPick }: { p: PersonDetail; onPick: (id: number) => void }) {
  const gap = p.pub - p.priv, state = !p.alive ? 'Dead' : !p.here ? 'Left town' : p.jailed ? `In jail for ${p.jailed} more days` : p.trade[0]!.toUpperCase() + p.trade.slice(1);
  return <div className="who" id="who"><h2>{p.name}, {p.age}</h2><p>{state}. {p.money} crowns. Feels {p.feeling}{p.body && ` and is ${p.body}`}.{p.partner && <> Lives with <button className="quiet" onClick={() => onPick(p.partner!.id)}>{p.partner.name}</button>.</>}</p>
    {p.thought ? <blockquote><small>Thinks, and tells nobody</small>{p.thought}</blockquote> : <p className="soft">Hasn’t thought anything yet. Let time pass.</p>}{p.words && <p>Last said: “{p.words}”</p>}{p.plan && <p>Means to: {p.plan}</p>}
    <dl className="traits"><div><dt>Says of the ruler</dt><dd><meter min={0} max={10} value={p.pub} aria-label="What they say of the ruler" />{p.pub} of 10</dd></div><div><dt>Really thinks</dt><dd><meter min={0} max={10} value={p.priv} aria-label="What they really think of the ruler" />{p.priv} of 10</dd></div></dl>{Math.abs(gap) >= 3 && <p><b>{gap > 0 ? 'Hides their dislike of you.' : 'Likes you more than they admit.'}</b></p>}
    <dl className="facts">{[['Religion', faithOf(p)], ['People', p.people], ['Birth rank', p.rank], ['Gender', p.gender], ['Schooling', `${p.school} of 100`], ...(p.lost ? [['Lost work as', p.lost]] : [])].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <h3>Every rule they remember</h3><ul>{p.heard.map(h => <li key={h.law}>“{h.words}”<small>{h.over && 'Since removed. '}{stanceOf(h.stance ?? '') && <b>{stanceOf(h.stance ?? '')![1]}. </b>}Day {h.day}, {h.how === 'word of mouth' ? `from ${h.from}` : `by ${h.how}`}</small></li>)}{!p.heard.length && <li className="soft">Nothing. {p.readsPaper ? 'They read the paper.' : 'They don’t read the paper.'}</li>}</ul>
    <h3>Remembers</h3><ul>{p.memories.map((m, i) => <li key={i}>{m.text}<small>Day {m.day}</small></li>)}{!p.memories.length && <li className="soft">Nothing worth keeping yet.</li>}</ul>
    <h3>People in their life</h3><div className="row">{p.ties.map(t => <button key={t.id} onClick={() => onPick(t.id)}>{t.name}<small>{t.warmth >= 7 ? 'very close' : t.warmth >= 4 ? 'good friend' : t.warmth >= 1 ? 'friendly' : t.warmth > -1 ? 'neutral' : t.warmth > -4 ? 'doesn’t get on' : 'can’t stand'}</small></button>)}</div>
    {p.groups.length > 0 && <p>Belongs to {p.groups.join(', ')}.</p>}<details><summary>Character</summary><ul>{p.character.map(c => <li key={c}>{c}</li>)}</ul></details></div>;
}

export function People({ town, picked, onPick }: { town: Town; picked: number; onPick: (id: number) => void }) {
  const [query, setQuery] = useState(''), q = useDeferredValue(query.trim().toLowerCase()), p = usePerson(picked, town.version), list = town.people.filter(x => x.alive && x.here && `${x.name} ${x.trade} ${x.faith} ${x.people} ${x.rank}`.toLowerCase().includes(q));
  useEffect(() => { if (picked >= 0) document.getElementById('who')?.scrollIntoView({ block: 'nearest' }); }, [picked, !p]);
  return <section aria-label="People">{p && <Person p={p} onPick={onPick} />}<h2>Everyone in Bellmere</h2><div className="row"><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, job, religion, people or rank" aria-label="Find people by name, job, religion, people or birth rank" /></div>
    <ul className="folk">{list.map(x => <li key={x.id}><button aria-pressed={x.id === picked} onClick={() => onPick(x.id)}><b>{x.name}</b><small>{x.trade}, {WHERE[x.where]}</small><small>{faithOf(x)}, {x.people}, {x.rank}</small></button></li>)}{!list.length && <li className="soft">Nobody here fits that.</li>}</ul>
    {town.groups.length > 0 && <><h2>Groups people have formed</h2><ul className="feed">{town.groups.map(g => <li key={g.name}><p><b>{g.name}</b>{g.aim && `: ${g.aim}`}</p><small>{g.members} {g.members === 1 ? 'member' : 'members'}. Founded on day {g.day} by {town.people[g.founder]!.name}</small></li>)}</ul></>}</section>;
}
