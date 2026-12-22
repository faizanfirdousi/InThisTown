import { IDEAS, NOT_YET } from '../content/ideas.ts';
import { PRESETS, full } from '../content/labels.ts';
import { useSession } from './useSession.ts';

const Source = ({ s }: { s: [string, string] }) => <a href={s[1]} target="_blank" rel="noreferrer">{s[0]}</a>;
export function Ideas({ onTry }: { onTry: () => void }) {
  const s = useSession();
  return <section aria-labelledby="h-ideas"><h2 id="h-ideas">Ideas behind the rules</h2><p className="soft">People have argued about these questions for a long time, and some have tried the answers. Read one, disagree with it, then test it.</p>
    <div className="ideas">{IDEAS.map(i => <article key={i.id}><p className="field">{i.field}</p><h3>{i.title}</h3>{i.text.map(t => <p key={t}>{t}</p>)}<p><b>But:</b> {i.against}</p><p><b>In this town:</b> {i.town}</p>
      <div className="row">{i.tries.map(id => { const p = PRESETS.find(x => x.id === id)!; return <button key={id} onClick={() => { s.decide(full(p.set)); onTry(); }}>Try {p.name.toLowerCase()}</button>; })}</div>
      <p className="sources">{i.sources.map(x => <Source key={x[1]} s={x} />)}</p></article>)}</div>
    <h2>What this town can’t fairly test yet</h2><div className="ideas">{NOT_YET.map(n => <article key={n.title}><h3>{n.title}</h3><p>{n.why}</p><p className="sources"><Source s={n.source} /></p></article>)}</div></section>;
}
