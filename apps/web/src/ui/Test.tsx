import { ASSUME, METRICS, ORDINARY, SETTINGS, effect, judge, rankSwings, sensitivityJobs, sideEffects, theoryJobs } from '@inthistown/engine';
import type { Assumptions, Effect, Metric, PairResult, Policy, Swing, Verdict } from '@inthistown/engine';
import { useEffect, useRef, useState } from 'react';
import { ASSUMPTIONS, METRIC_LABELS, PRESETS, full, signed, value } from '../content/labels.ts';
import { runPairs } from '../sim/pool.ts';
import { useWidth } from './Chart.tsx';
import { useSession } from './useSession.ts';

const PAIRS = 20, HISTORY = 'inthistown:theories';
interface Question { policyName: string; policy: Policy; metric: Metric; direction: 1 | -1; years: number; assumption: keyof Assumptions }
interface Answer { q: Question; effects: Effect[]; verdict: Verdict; side: ReturnType<typeof sideEffects> }
interface Past { text: string; verdict: Verdict }
const VERDICTS: Record<Verdict, string> = { holds: 'It held', opposite: 'The opposite happened', small: 'Too small to matter', unclear: 'No clear effect', depends: 'It depends' };
const suggested: Record<string, keyof Assumptions> = { rituals: 'bonding', unaccountable: 'voice', nopolice: 'deterrence', dictator: 'resent', planned: 'voice', commune: 'incentive', equalpay: 'incentive', demplanned: 'incentive', coops: 'fairness', lottery: 'voice', socialdem: 'fairness', ubi: 'fairness', printing: 'fairness' };

function past(): Past[] { try { const x: unknown = JSON.parse(localStorage.getItem(HISTORY) ?? '[]'); return Array.isArray(x) ? x.filter((p): p is Past => typeof p?.text === 'string' && Object.hasOwn(VERDICTS, p?.verdict)).slice(0, 20) : []; } catch { return []; } }
const sentence = (q: Question) => `With ${q.policyName}, ${METRIC_LABELS[q.metric].name.toLowerCase()} goes ${q.direction > 0 ? 'up' : 'down'}`;

function headline({ q, effects, verdict }: Answer): string {
  const metric = METRIC_LABELS[q.metric].name.toLowerCase(), guess = ASSUMPTIONS[q.assumption].name.toLowerCase();
  switch (verdict) {
    case 'holds': return `Your theory held at every setting: with ${q.policyName}, ${metric} goes ${q.direction > 0 ? 'up' : 'down'}.`;
    case 'opposite': return `The opposite happened at every setting: with ${q.policyName}, ${metric} goes ${q.direction > 0 ? 'down' : 'up'}.`;
    case 'small': return `Too small to matter: ${q.policyName} barely moves ${metric}, however you set the guess.`;
    case 'unclear': return `No clear effect: the pairs of towns disagree about what ${q.policyName} does to ${metric}.`;
    case 'depends': { const word = { up: 'goes up', down: 'goes down', small: 'barely moves', unclear: 'could go either way' }; return `It depends on ${guess}. ` + effects.map((e, i) => `${SETTINGS[i]!.name[0]!.toUpperCase() + SETTINGS[i]!.name.slice(1)}: ${metric} ${word[e.finding]}`).join('. ') + '.'; }
  }
}

function Dots({ e, scale, metric, label }: { e: Effect; scale: number; metric: Metric; label: string }) {
  const [ref, w] = useWidth<SVGSVGElement>(), x = (v: number) => w / 2 + v / scale * (w / 2 - 8), d = Math.max(METRIC_LABELS[metric].digits, 1);
  return <svg ref={ref} height={54} role="img" aria-label={label}>{w > 0 && <>
    <rect className="tiny" x={x(-e.threshold)} width={Math.max(0, x(e.threshold) - x(-e.threshold))} y={4} height={46} />
    <line className="axis" x1={0} x2={w} y1={27} y2={27} /><line className="zero" x1={w / 2} x2={w / 2} y1={4} y2={50} />
    {e.diffs.map((v, i) => <circle key={i} className="mine-dot" cx={x(v)} cy={17 + i % 3 * 10} r={4.5}><title>{`Pair ${i + 1}: ${signed(v, d)}`}</title></circle>)}</>}</svg>;
}

function AnswerView({ a }: { a: Answer }) {
  const { q, effects } = a, L = METRIC_LABELS[q.metric], d = Math.max(L.digits, 1), scale = Math.max(...effects.flatMap(e => [...e.diffs.map(Math.abs), e.threshold * 1.3]), 1e-6) * 1.08;
  return <div className="answer"><p className="tag">{VERDICTS[a.verdict]}</p><p className="say">{headline(a)}</p>
    <p className="soft">Each dot is one pair of towns. Right of the line means {L.name.toLowerCase()} went up. Dots inside the shaded band moved too little to matter. The ordinary town averages {value(q.metric, effects[1]!.base)}.</p>
    {effects.map((e, i) => { const agree = q.direction > 0 ? e.ups : e.downs; return <div className="level" key={i}><div><h4>{ASSUMPTIONS[q.assumption].name}: {SETTINGS[i]!.name}</h4><b className="num">{signed(e.median, d)}{L.unit}</b></div>
      <Dots e={e} scale={scale} metric={q.metric} label={`${SETTINGS[i]!.name} setting: ${agree} of ${e.pairs} pairs agree with the theory, typical change ${signed(e.median, d)}`} />
      <p className="soft num">{agree} of {e.pairs} pairs agree. Most fall between {signed(e.low, d) || '0'} and {signed(e.high, d) || '0'}</p></div>; })}
    {a.side.length > 0 && <><h3>What you didn’t ask about</h3><ul className="side">{a.side.map(({ metric, effect: e }) => <li key={metric}><b>{METRIC_LABELS[metric].name}</b> {e.median > 0 ? 'rose' : 'fell'} from {value(metric, e.base)} to about {value(metric, Math.max(0, e.base + e.median))}</li>)}</ul></>}
    <p className="soft">This follows from the rules and guesses in the model. It is not a prediction about a real country.</p></div>;
}

function Assumed() {
  const s = useSession(), [draft, setDraft] = useState<Partial<Assumptions>>({});
  const word = (v: number) => v === 0 ? 'Off' : v < 0.7 ? 'Weak' : v <= 1.3 ? 'Normal' : 'Strong';
  return <><h2>Guesses in your live town</h2><p className="soft">These numbers are guesses about human nature, not measurements. Changing one restarts Bellmere with the same people and your current rules.</p>
    {(Object.keys(ASSUME) as (keyof Assumptions)[]).map(k => { const v = draft[k] ?? s.assume[k], commit = () => { if (draft[k] !== undefined && draft[k] !== s.assume[k]) s.restart({ assume: { ...s.assume, [k]: draft[k] } }); setDraft({}); };
      return <div className="ctl" key={k}><label htmlFor={'a-' + k}>{ASSUMPTIONS[k].name}</label><output htmlFor={'a-' + k}>{word(v)}</output><input id={'a-' + k} type="range" min={0} max={2} step={0.2} value={v} aria-valuetext={word(v)} onChange={e => setDraft({ [k]: Math.round(+e.target.value * 10) / 10 })} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /><small>{ASSUMPTIONS[k].help}</small></div>; })}
    <button onClick={() => s.restart({ seed: 1 + Math.floor(Math.random() * 99999) })}>Start again with new people</button></>;
}

export function Test() {
  const s = useSession(), [policyId, setPolicy] = useState('noweekend'), [metric, setMetric] = useState<Metric>('gdp'), [direction, setDirection] = useState<1 | -1>(1), [years, setYears] = useState(1), [assumption, setAssumption] = useState<keyof Assumptions>('fatigue');
  const [progress, setProgress] = useState<number | null>(null), [answer, setAnswer] = useState<Answer | null>(null), [swings, setSwings] = useState<Swing[] | null>(null), [error, setError] = useState(''), [history, setHistory] = useState(past);
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);

  async function work(jobs: Parameters<typeof runPairs>[0], then: (r: PairResult[]) => void) {
    const c = control.current = new AbortController(); setProgress(0); setError('');
    try { const r = await runPairs(jobs, (done, all) => setProgress(done / all), c.signal); then(r); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setError('The test stopped: ' + (e instanceof Error ? e.message : 'unknown problem')); }
    finally { setProgress(null); }
  }
  const chunk = (r: PairResult[], i: number) => r.slice(i * PAIRS, (i + 1) * PAIRS);
  function ask() {
    const preset = PRESETS.find(p => p.id === policyId);
    const q: Question = { policyName: preset ? preset.name.toLowerCase() : 'your current rules', policy: preset ? full(preset.set) : { ...s.policy }, metric, direction, years, assumption };
    setAnswer(null); setSwings(null);
    void work(theoryJobs({ policy: q.policy, assumption, years, pairs: PAIRS }, { ...ORDINARY }).flat(), r => {
      const effects = SETTINGS.map((_, i) => effect(chunk(r, i), metric)), verdict = judge(effects, direction);
      setAnswer({ q, effects, verdict, side: sideEffects(chunk(r, 1), metric) });
      const next = [{ text: sentence(q), verdict }, ...past().filter(p => p.text !== sentence(q))].slice(0, 20);
      setHistory(next); try { localStorage.setItem(HISTORY, JSON.stringify(next)); } catch { /* not saved */ }
    });
  }
  function stress({ q }: Answer) {
    const plan = sensitivityJobs({ policy: q.policy, years: q.years, pairs: PAIRS }, { ...ORDINARY });
    void work(plan.flatMap(p => p.jobs.flat()), r => setSwings(rankSwings(plan.map((p, i) => ({ assumption: p.assumption, weak: chunk(r, i * 2), strong: chunk(r, i * 2 + 1) })), q.metric)));
  }
  const busy = progress !== null, unit = METRIC_LABELS[answer?.q.metric ?? 'gdp'], digits = Math.max(unit.digits, 1);
  const word = { up: 'up', down: 'down', small: 'barely moves', unclear: 'unclear' } as const;
  return <section aria-labelledby="h-test"><h2 id="h-test">Test a theory</h2><p className="soft">Say what you expect before you look. This runs 20 pairs of towns. Each pair has the same people and the same luck, with one difference in rules. It then repeats everything with one guess about human nature set weaker and stronger.</p>
    <div className="question">
      <label>If the town has<select value={policyId} onChange={e => { setPolicy(e.target.value); setAssumption(suggested[e.target.value] ?? 'fatigue'); }}>{PRESETS.filter(p => p.id !== 'ordinary').map(p => <option key={p.id} value={p.id}>{p.name.toLowerCase()}</option>)}<option value="mine">my current rules</option></select></label>
      <label>then this<select value={metric} onChange={e => setMetric(e.target.value as Metric)}>{METRICS.map(m => <option key={m} value={m}>{METRIC_LABELS[m].name.toLowerCase()}</option>)}</select></label>
      <label>will<select value={direction} onChange={e => setDirection(+e.target.value as 1 | -1)}><option value={1}>go up</option><option value={-1}>go down</option></select></label>
      <label>within<select value={years} onChange={e => setYears(+e.target.value)}><option value={1}>1 year</option><option value={2}>2 years</option><option value={5}>5 years</option></select></label>
      <label>Guess to push on<select value={assumption} onChange={e => setAssumption(e.target.value as keyof Assumptions)}>{(Object.keys(ASSUME) as (keyof Assumptions)[]).map(k => <option key={k} value={k}>{ASSUMPTIONS[k].name.toLowerCase()}</option>)}</select></label>
    </div>
    <div className="row"><button className="go" disabled={busy} onClick={ask}>Run 120 towns</button>{busy && <><progress max={1} value={progress} aria-label="Test progress" /><button onClick={() => control.current?.abort()}>Cancel</button></>}</div>
    <div aria-live="polite">{error && <p className="error">{error}</p>}{answer && <AnswerView a={answer} />}</div>
    {answer && !swings && <div><h3>Which guess decides this?</h3><p className="soft">Push all {Object.keys(ASSUME).length} guesses, one at a time, and rank them by how far they move the answer. This runs {Object.keys(ASSUME).length * 2 * PAIRS * 2} towns.</p><button disabled={busy} onClick={() => stress(answer)}>Push every guess</button></div>}
    {answer && swings && <div><h3>Which guess decides this?</h3><div className="scroll"><table><thead><tr><th scope="col">Guess</th><th scope="col">When weak</th><th scope="col">When strong</th></tr></thead><tbody>{swings.map(x => <tr key={x.assumption} className={x.flips ? 'flips' : ''}><th scope="row">{ASSUMPTIONS[x.assumption].name}{x.flips && <small>Changes the answer</small>}</th>{[x.weak, x.strong].map((e, i) => <td key={i}>{signed(e.median, digits)}{unit.unit}<small>{word[e.finding]}</small></td>)}</tr>)}</tbody></table></div></div>}
    {history.length > 0 && <div><h3>Your theories so far</h3><ul className="side">{history.map(h => <li key={h.text}>{h.text}. <b>{VERDICTS[h.verdict]}</b></li>)}</ul></div>}
    <Assumed />
    <h2>What this can’t tell you</h2><ul className="side"><li>Results show what follows from the rules in the model. They don’t predict a real country.</li><li>Most numbers behind behaviour were set by hand and haven’t been checked against real data.</li><li>Everyone is an adult. There are no children, and new people only arrive by moving in.</li><li>Harm is modelled in more detail than kindness, which counts against systems that rely on people helping each other.</li><li>No AI model writes anyone’s thoughts. Each person weighs need, greed, anger and conscience against the risk of being caught.</li><li>Crime is set higher than in real towns, so patterns show up among 240 people.</li><li>Sexual violence is counted, because silence and impunity are part of how power fails, but it never appears in anyone’s story.</li></ul>
  </section>;
}
