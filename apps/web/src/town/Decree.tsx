import type { Preview } from '@inthistown/server/types';
import { useEffect, useState } from 'react';
import { preview, send } from './api.ts';
import type { Town } from './api.ts';
import type { Moves } from './nav.ts';
import { ask, change, useTalk } from './talk.ts';

const WAYS = [['notice', 'Notice board', 'People who pass by can read it'], ['speech', 'Speech in the square', 'An official tells a crowd about it'], ['paper', 'Special newspaper', 'The newspaper writes about it']] as const;
const DRAFT = 'inthistown-draft', EXAMPLES = ['Shops pay a 20% tax.', 'Shops must close at noon.', 'People may follow any religion they like.', 'Anyone can do any job, whatever class they were born into.', 'Nobody may say bad things about the ruler.'];
const load = () => { try { return localStorage.getItem(DRAFT) ?? ''; } catch { return ''; } }, keep = (s: string) => { try { if (s) localStorage.setItem(DRAFT, s); else localStorage.removeItem(DRAFT); } catch { /* it still stays while the page is open */ } };
/** Words that suggest changing who decides, which has its own place. */
const GOVERN = /\b(elect\w*|council|democra\w*|parliament|independent (court|judge)|(state|government|public|worker)s?[- ]own\w*|nationali\w*|official religion|state religion|compulsory school|free press)\b/i;
/** The last check, so closing the panel while the clerk reads loses nothing. */
export const plan = (text: string): void => { const was = unsaved || load(); unsaved = !was || was.includes(text) ? was || text : `${was}\n${text}`; keep(unsaved); }; // adds to what is already being written
let checked: { text: string; is: Preview } | null = null, unsaved = '';

const Seal = () => <svg className="seal" viewBox="0 0 80 80" width="84" height="84" aria-hidden="true"><path className="wax" d="M40 4c7 0 9 5 15 7s11 2 14 8-1 10 1 16 6 9 4 15-8 8-11 13-5 11-12 12-10-3-16-2-11 5-17 1-5-10-9-14-10-7-9-14 5-9 6-15 0-12 6-16 10-1 15-4 7-7 13-7z" /><circle cx="40" cy="40" r="23" className="ring" /><path className="ring" d="M28 50V36l6 4 6-10 6 10 6-4v14z" /></svg>;

/** Write it, check how it was understood, announce it. */
export function Decree({ town, nav }: { town: Town; nav: Moves }) {
  const S = town.settings, [text, setText] = useState(() => unsaved || load()), [step, setStep] = useState<'write' | 'check' | 'done'>('write'), [is, setIs] = useState(checked), [said, setSaid] = useState(''), [ways, setWays] = useState({ paper: true, speech: true, notice: true }), [set, setSet] = useState<Partial<Town['settings']>>({}), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { unsaved = text; keep(text); }, [text]);
  const now = { ...S, ...set }, ready = is?.text === text.trim() ? is.is : null, silent = !ways.paper && !ways.speech && !ways.notice, changes = Object.fromEntries(Object.entries(set).filter(([k, v]) => v !== S[k as keyof typeof S]));
  const check = async () => { const t = text.trim(); setStep('check'); setError(''); if (ready) return; setBusy(true); const p = await preview(t); setBusy(false); if (typeof p === 'string') setError(p); else { checked = { text: t, is: p }; setIs(checked); } };
  const announce = async () => {
    setBusy(true); const t = text.trim(), bad = await send('api/announce', { text: t, ...ways, ...(ready ? { reading: ready.reading } : {}), ...(Object.keys(changes).length ? { settings: changes } : {}) }); setBusy(false); setError(bad ?? ''); if (bad) return;
    checked = null; unsaved = ''; keep(''); setSaid(t); setText(''); setSet({}); setStep('done'); if (!town.running) void send('api/control', { do: 'play' });
  };
  const steps = <ol className="steps" aria-label="Steps">{(['Write', 'Check', 'Tell the town'] as const).map((n, i) => { const at = { write: 0, check: 1, done: 2 }[step]; return <li key={n} className={i < at ? 'past' : ''} aria-current={i === at ? 'step' : undefined}>{n}</li>; })}</ol>;
  if (step === 'done') return <div className="decree">{steps}<h2 tabIndex={-1}>The town is being told</h2><div className="scroll-paper sealed"><p>“{said}”</p><Seal /></div><p>{town.government.form.rule !== 'ruler' && town.government.seats.length ? 'The council votes first. If they say yes, the town is told.' : silent ? 'Only police and officials know. Everyone else finds out when it happens to them.' : 'People will hear it and tell each other. Some will get it wrong.'}</p><div className="foot-bar"><button className="go" onClick={() => nav.visit('town')}>Watch the town</button></div></div>;
  if (step === 'check') return <div className="decree">{steps}<h2 tabIndex={-1}>Is this what you mean?</h2><div className="scroll-paper"><p>“{text.trim()}”</p></div>
    {busy && !ready && <p className="working" role="status"><i /><i /><i />The town hall is reading it</p>}
    {ready && <div className="understood"><h3>What will change</h3>{ready.does.length ? <ul className="changes">{ready.does.map(d => <li key={d}>{d}</li>)}</ul> : <p>Nothing changes on its own. People decide if they follow it.</p>}{Object.keys(changes).length > 0 && <p>Your choices about money and newspapers count too.</p>}
      {ready.who.length > 0 && <><h3>Who does the work</h3>{ready.who.map(w => <p key={w}>{w}</p>)}</>}<h3>Who must say yes</h3><p>{ready.approve}</p>{ready.unsure.length > 0 && <><h3>What could go wrong</h3>{ready.unsure.map(w => <p key={w}>{w}</p>)}</>}</div>}
    {error && <p className="error" role="alert">{error}</p>}<div className="foot-bar"><button className="go" disabled={busy} onClick={() => void announce()}>{ready || !error ? 'Tell the town' : 'Tell the town anyway'}</button><button onClick={() => { setStep('write'); setError(''); }}>Change it</button></div></div>;
  return <form className="decree" onSubmit={e => { e.preventDefault(); void check(); }}>{steps}<h2 tabIndex={-1}>What is your new rule?</h2><label className="hide" htmlFor="text">Your rule, in your own words</label>
    <textarea id="text" rows={4} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Say it in your own words" />
    {!text && <div className="tries">{EXAMPLES.map(x => <button type="button" key={x} onClick={() => setText(x)}>{x}</button>)}</div>}
    {/\?\s*$/.test(text) && <p className="soft">That looks like a question. <button type="button" className="quiet" onClick={() => { change(null, { draft: text }); nav.open({ to: 'records' }); }}>Ask about the town instead</button></p>}
    {GOVERN.test(text) && <p className="soft">To change who really decides, <button type="button" className="quiet" onClick={() => nav.visit('authority')}>go to Government</button>.</p>}
    <details><summary>More choices: news, taxes, newspapers</summary>
      <fieldset className="ways"><legend>How will people find out?</legend>{WAYS.map(([k, n, d]) => <label key={k}><input type="checkbox" checked={ways[k]} onChange={e => setWays({ ...ways, [k]: e.target.checked })} /><span><b>{n}</b><small>{d}</small></span></label>)}</fieldset>
      {silent && <p className="soft">Only police and officials will know. Everyone else finds out when it happens to them.</p>}<h3>Money and newspapers</h3><p className="soft">These change together with your rule.</p>
      <div className="ctl"><label htmlFor="tax">Tax on pay</label><output htmlFor="tax">{now.tax}%</output><input id="tax" type="range" min={0} max={90} step={5} value={now.tax} onChange={e => setSet({ ...set, tax: +e.target.value })} /></div>
      <div className="ctl"><label htmlFor="benefit">Money each day for people without work</label><output htmlFor="benefit">{now.benefit} coins</output><input id="benefit" type="range" min={0} max={20} value={now.benefit} onChange={e => setSet({ ...set, benefit: +e.target.value })} /></div>
      <div className="ctl"><label htmlFor="food">Free food for everyone</label><input id="food" type="checkbox" role="switch" checked={now.freeFood} onChange={e => setSet({ ...set, freeFood: e.target.checked })} /></div>
      <div className="ctl"><label htmlFor="press">Newspapers are free</label><input id="press" type="checkbox" role="switch" checked={now.freePress} onChange={e => setSet({ ...set, freePress: e.target.checked })} /><small>If this is off, you control what the Town News may print.</small></div></details>
    <div className="foot-bar"><button className="go" disabled={text.trim().length < 3}>Next: check it</button></div></form>;
}

const ASK = ['How are people doing?', 'Who is out of work?', 'What happened today?'];
/** The town's own books. They hold only what the ruler's office knows. */
export function Records() {
  const t = useTalk(null);
  return <section className="ask" aria-label="Ask about the town"><h2 tabIndex={-1}>Ask about the town</h2><p className="soft">The town hall tells you what it knows. Asking changes nothing.</p>
    <div role="log" aria-live="polite">{t.turns.map((x, i) => <div className="turn" key={i}><p className="soft">{x.question}</p><p className="said">{x.answer}</p></div>)}{t.asking && <div className="turn"><p className="soft">{t.asking}</p><p className="working"><i /><i /><i />Looking it up</p></div>}</div>
    {!t.turns.length && !t.asking && <div className="tries">{ASK.map(q => <button key={q} onClick={() => void ask(null, q)}>{q}</button>)}</div>}
    <form className="row" onSubmit={e => { e.preventDefault(); void ask(null, t.draft); }}><input type="text" maxLength={400} value={t.draft} onChange={e => change(null, { draft: e.target.value })} placeholder="Ask about the town" aria-label="Ask a question about the town" /><button className="go" disabled={!!t.asking || t.draft.trim().length < 2}>Ask</button></form>{t.error && <p className="error" role="alert">{t.error}</p>}</section>;
}
