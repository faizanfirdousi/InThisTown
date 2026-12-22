import { ORDINARY, POLICY_RULES } from '@inthistown/engine';
import type { Policy } from '@inthistown/engine';
import { useState } from 'react';
import { CONTROLS, GOVERNMENTS, STRANGE, full } from '../content/labels.ts';
import type { Control, Preset } from '../content/labels.ts';
import { useSession } from './useSession.ts';

function Slider({ c, value, min, max, step, set }: { c: Control; value: number; min: number; max: number; step: number; set: (v: number) => void }) {
  // Only the released value becomes a decision, so dragging doesn't fill the record with steps along the way.
  const [draft, setDraft] = useState<number | null>(null), shown = draft ?? value, text = c.show ? c.show(shown as never) : String(shown);
  const commit = () => { if (draft !== null) { set(draft); setDraft(null); } };
  return <><label htmlFor={'c-' + c.key}>{c.name}</label><output htmlFor={'c-' + c.key}>{text}</output>
    <input id={'c-' + c.key} type="range" min={min} max={max} step={step} value={shown} aria-valuetext={text} onChange={e => setDraft(+e.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /></>;
}

function Row({ c }: { c: Control }) {
  const s = useSession(), rule = POLICY_RULES[c.key], value = s.policy[c.key], set = (v: unknown) => s.decide({ [c.key]: v } as Partial<Policy>);
  return <div className={'ctl' + (value !== ORDINARY[c.key] ? ' changed' : '')}>
    {rule.kind === 'number' && <Slider c={c} value={value as number} min={rule.min} max={rule.max} step={rule.step} set={set} />}
    {rule.kind === 'switch' && <><label htmlFor={'c-' + c.key}>{c.name}</label><input id={'c-' + c.key} type="checkbox" role="switch" checked={value as boolean} onChange={e => set(e.target.checked)} /></>}
    {rule.kind === 'choice' && <fieldset className="choice"><legend>{c.name}</legend>{rule.options.map(o => <label key={o}><input type="radio" name={'c-' + c.key} checked={value === o} onChange={() => set(o)} /><span>{c.options![o]}</span></label>)}</fieldset>}
    {c.help && <small>{c.help}</small>}
  </div>;
}

function Presets({ list }: { list: Preset[] }) {
  const s = useSession();
  return <div className="presets">{list.map(p => {
    const rules = full(p.set), on = (Object.keys(rules) as (keyof Policy)[]).every(k => rules[k] === s.policy[k]);
    return <button key={p.id} aria-pressed={on} onClick={() => s.decide(rules)}><b>{p.name}</b><span>{p.what}</span></button>;
  })}</div>;
}

export function Decide() {
  return <section aria-labelledby="h-decide"><h2 id="h-decide">Your decisions</h2>
    <p className="soft">Changes start the next day. An identical town next door keeps the ordinary rules, so you can see what you caused.</p>
    <h3>Start from a government</h3><p className="soft">Each is only a bundle of the rules below. Mix them: history rarely offered equal pay with a dictator, but you can.</p><Presets list={GOVERNMENTS} />
    <h3>Or make one strange change</h3><Presets list={STRANGE} />
    {CONTROLS.map(g => <div className="group" key={g.title}><h3>{g.title}</h3>{g.list.map(c => <Row key={c.key} c={c} />)}</div>)}
  </section>;
}
