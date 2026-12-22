import type { PersonDetail } from '@inthistown/server/types';
import { Face } from './Face.tsx';
import { Spark } from './Numbers.tsx';
import { stanceOf } from './Rule.tsx';
import { stop } from './Live.tsx';
import { when } from './Home.tsx';
import type { Go } from './Live.tsx';
import type { Town } from './api.ts';
import type { Moves } from './nav.ts';
import { ask, change, useTalk } from './talk.ts';

export const WHERE: Record<string, string> = { home: 'at home', work: 'at the factory', market: 'at the market', square: 'in the square', tavern: 'in the pub', hall: 'at the town hall', jail: 'in jail', farm: 'on the farm', school: 'at the school', court: 'at the court', temple: 'at the prayer house', clinic: 'at the clinic' };
export const faithOf = (p: { faith: string; hides: boolean }) => p.faith === 'no faith' ? 'no faith' : p.faith + (p.hides ? ' in secret' : '');
const START = ['What do you think of the ruler?', 'What worries you most?', 'What do you want from life?'], up = (s: string) => s ? s[0]!.toUpperCase() + s.slice(1) : s;

/** Talking changes nothing in the town: they forget it, and nobody hears of it. */
export function Ask({ who, name }: { who: number; name: string }) {
  const t = useTalk(who), first = name.split(' ')[0];
  return <section className="ask" aria-label={`Talk with ${name}`}><h3>Talk with {first}</h3>
    <div role="log" aria-live="polite">{t.turns.map((x, i) => <div className="turn" key={i}><p className="soft">{x.question}</p><p className="said">“{x.answer}”</p>{x.unsaid && <p className="thinks"><b>Doesn’t tell you:</b> {x.unsaid}</p>}</div>)}{t.asking && <div className="turn"><p className="soft">{t.asking}</p><p className="working"><i /><i /><i />{first} is thinking about it</p></div>}</div>
    {!t.turns.length && !t.asking && <div className="tries">{START.map(q => <button key={q} onClick={() => void ask(who, q)}>{q}</button>)}</div>}
    <form className="row" onSubmit={e => { e.preventDefault(); void ask(who, t.draft); }}><input type="text" maxLength={400} value={t.draft} onChange={e => change(who, { draft: e.target.value })} placeholder={`Ask ${first} anything`} aria-label={`Ask ${name} a question`} /><button className="go" disabled={!!t.asking || t.draft.trim().length < 2}>Ask</button></form>
    {t.error && <p className="error" role="alert">{t.error}</p>}<p className="soft">They know you are the ruler, and may not tell the truth. They forget this talk, so it changes nothing in the town.</p></section>;
}

/** Five things first: face, name, work, what is going on, and a way to talk. The rest opens when it is wanted. */
export function Person({ p, ruler, go, nav, town }: { p: PersonDetail; ruler: boolean; go: Go; nav: Moves; town: Town }) {
  const first = p.name.split(' ')[0]!, there = p.alive && p.here, state = !p.alive ? 'Has died' : !p.here ? 'Has left Bellmere' : p.jailed ? `In jail for ${p.jailed} more ${p.jailed === 1 ? 'day' : 'days'}` : up(p.trade) + (p.shop && !p.trade.includes(p.shop) ? `, owns the ${p.shop}` : ''), inner = (k: string) => p.inner[k] && up(p.inner[k]), gap = p.priv === null ? 0 : p.pub - p.priv;
  const facts = [['Religion', up(faithOf(p))], ['Family from', p.people], ['Born into', p.rank], ['Gender', up(p.gender)], ['School', `${p.school} of 100`], ...(p.lost ? [['Lost job as', p.lost]] : [])], home = inner('Your life')?.replace(/ You: (.)/, (_, c: string) => ' ' + c.toUpperCase());
  const mind = [['Wants', inner('What you want')], ['Believes', p.inner['What you believe']?.replace('. Also: ', '. ')], ['Bad side', inner('Your weakness')], ['What they are like', inner('What you are like')], ['Their past', inner('Your past')]].filter(x => x[1]), last = p.life[0];
  return <article className="who" id="who"><div className="who-top"><Face p={p} size={84} /><div><h2 tabIndex={-1}>{p.name}, {p.age}</h2><p>{state}{there && !p.jailed && `. Now ${WHERE[p.where]}`}</p></div></div>
    <div className="going">{home && <p>{home}</p>}{last && <p>{stop(last.text.length > 170 ? last.text.slice(0, 168).replace(/\s\S*$/, '') + '…' : last.text)} <small>Day {last.day}</small></p>}{p.body && <p>{up(p.body)}.</p>}{p.words && <p className="said">“{p.words}”<small>{p.all ? 'Last said' : 'Overheard'}</small></p>}{p.restless && <p><b>May leave Bellmere soon.</b></p>}</div>
    {p.all && (p.thought || p.plan) && <div className="truth"><small>Secret thoughts</small><p>{p.thought}</p>{p.plan && <p>Plan: {p.plan}</p>}</div>}
    {p.cases.length > 0 && <ul className="linked">{p.cases.map(id => town.cases.find(c => c.id === id)).filter(c => !!c).map(c => <li key={c.id}><button onClick={() => nav.open({ to: 'case', id: c.id })}>The shop tax at {town.people[c.owner]!.name}’s {c.what}<small>{when(c)}</small></button></li>)}</ul>}
    {ruler && there && <Ask key={p.id} who={p.id} name={p.name} />}
    <details><summary>What happened to them</summary>{p.life.length ? <ul className="life">{p.life.slice(0, 30).map(e => <li key={e.id}><small>Day {e.day}</small><span>{stop(e.text)} <button className="quiet" onClick={() => go.event(e.id)}>Why?</button></span></li>)}</ul> : <p className="soft">{p.all ? 'Nothing special since day 1.' : 'You haven’t heard anything.'}</p>}</details>
    <details><summary>About {first}</summary><dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p>{p.partner ? <>Lives with <button className="quiet" onClick={() => go.person(p.partner!.id)}>{p.partner.name}</button>.</> : 'Lives without a partner.'} Has {p.money} coins.{p.groups.length > 0 && ` Is in ${p.groups.join(', ')}.`}</p>
      <dl className="traits"><div><dt>Says about you</dt><dd><meter min={0} max={10} value={p.pub} aria-label="What they say of the ruler" />{p.pub} of 10</dd></div>{p.priv !== null && <div><dt>Really thinks</dt><dd><meter min={0} max={10} value={p.priv} aria-label="What they really think of the ruler" />{p.priv} of 10</dd></div>}</dl>{Math.abs(gap) >= 3 && <p><b>{gap > 0 ? 'Hides that they don’t like you.' : 'Likes you more than they say.'}</b></p>}</details>
    <details><summary>{p.all ? 'People in their life' : 'Friends'}</summary>{p.ties.length ? <div className="row">{p.ties.map(t => <button key={t.id} onClick={() => go.person(t.id)}>{t.name}<small>{t.warmth >= 7 ? 'very close' : t.warmth >= 4 ? 'good friend' : t.warmth >= 1 ? 'friendly' : t.warmth > -1 ? 'just know each other' : t.warmth > -4 ? 'don’t like each other' : 'hate each other'}</small></button>)}</div> : <p className="soft">None that you know of.</p>}</details>
    <details><summary>Rules they know</summary><ul>{p.heard.map(h => <li key={h.law}>“{h.words}”<small>{h.over && 'Now removed. '}{stanceOf(h.stance ?? '') && <b>{stanceOf(h.stance ?? '')![1]}. </b>}Day {h.day}, {h.how === 'word of mouth' ? `from ${h.from}` : `by ${h.how}`}</small></li>)}{!p.heard.length && <li className="soft">None. {p.readsPaper ? 'They read the paper.' : 'They don’t read the paper.'}</li>}</ul></details>
    {p.all && <><details><summary>What they are really like</summary><dl className="cast">{mind.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{p.mistaken.length > 0 && <><h3>What {first} gets wrong or doesn’t know</h3><ul>{p.mistaken.map(m => <li key={m}>{m}</li>)}</ul></>}</details>
      <details><summary>Memories</summary><ul>{p.memories.map((m, i) => <li key={i}>{m.text}<small>Day {m.day}</small></li>)}{!p.memories.length && <li className="soft">Nothing yet.</li>}</ul>{p.track.length > 1 && <div className="trends"><Spark name="Money" help="Coins each evening" points={p.track.map(t => ({ day: t.day, v: t.money }))} show={x => String(Math.round(x))} /><Spark name="Trust in you" help="What they really think" points={p.track.map(t => ({ day: t.day, v: t.priv }))} show={x => `${x} of 10`} top={10} /></div>}</details></>}</article>;
}
