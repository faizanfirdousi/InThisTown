import { hash } from '@inthistown/engine';
import { memo, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Town } from './api.ts';
import { looks } from './look.ts';

export const SPOTS: Record<string, { name: string; about: string }> = {
  hall: { name: 'Town hall', about: 'Where your officials work and the council meets.' }, square: { name: 'Square', about: 'People give speeches and protest here. The notice board is here too.' }, market: { name: 'Market', about: 'The shops. Everyone buys their food here.' },
  work: { name: 'Factory', about: 'Many people work here.' }, farm: { name: 'Farm', about: 'Grows the town’s food.' }, tavern: { name: 'Pub', about: 'People talk here in the evening. Many stories start here.' }, court: { name: 'Court', about: 'Where the judge and the lawyers work.' },
  temple: { name: 'Prayer house', about: 'People of all religions pray here.' }, school: { name: 'School', about: 'Teachers, students and the library.' }, clinic: { name: 'Clinic', about: 'The town’s doctors and nurses.' }, jail: { name: 'Jail', about: 'People the police arrest are kept here.' } };
type XY = readonly [number, number];
const WIDE: Record<string, XY> = { farm: [0.11, 0.27], temple: [0.32, 0.23], hall: [0.53, 0.25], court: [0.73, 0.23], work: [0.9, 0.4], market: [0.18, 0.57], square: [0.5, 0.57], clinic: [0.74, 0.59], tavern: [0.12, 0.87], school: [0.42, 0.89], jail: [0.88, 0.87] };
const TALL: Record<string, XY> = { farm: [0.17, 0.17], hall: [0.5, 0.18], work: [0.83, 0.17], temple: [0.17, 0.41], square: [0.5, 0.46], court: [0.83, 0.41], market: [0.17, 0.65], clinic: [0.83, 0.65], school: [0.5, 0.75], tavern: [0.17, 0.9], jail: [0.83, 0.9] };
const HOMES_WIDE: XY[] = [[0.22, 0.38], [0.42, 0.4], [0.63, 0.42], [0.34, 0.6], [0.62, 0.68], [0.28, 0.77], [0.56, 0.8], [0.72, 0.82], [0.03, 0.55], [0.97, 0.62]], HOMES_TALL: XY[] = [[0.335, 0.29], [0.665, 0.29], [0.335, 0.56], [0.665, 0.56], [0.335, 0.86], [0.665, 0.86]];
const line = (points: XY[]) => points.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join('') + 'z', R = ({ x, y, w, h, f }: { x: number; y: number; w: number; h: number; f: string }) => <rect x={x} y={y} width={w} height={h} fill={f} />, P = ({ d, f }: { d: XY[]; f: string }) => <path d={line(d)} fill={f} />;
const Lit = ({ x, y, w = 8, h = 8 }: { x: number; y: number; w?: number; h?: number }) => <rect className="lit" x={x} y={y} width={w} height={h} rx="1" />;

/** Each building stands on (0,0) and is about 70 wide. */
const BUILT: Record<string, ReactNode> = {
  hall: <><R x={-37} y={-28} w={74} h={28} f="#f5ead3" /><R x={-41} y={-33} w={82} h={6} f="#cbb58a" /><R x={-10} y={-54} w={20} h={22} f="#f5ead3" /><P d={[[-14, -53], [0, -70], [14, -53]]} f="#2f5d62" /><circle cx="0" cy="-43" r="5.5" fill="#fff" stroke="#3a3128" strokeWidth="1.5" /><path d="M0-46.5V-43l2.5 1.5" stroke="#3a3128" strokeWidth="1.2" fill="none" />{[-31, -20, 13, 24].map(x => <Lit key={x} x={x} y={-21} w={7} h={12} />)}<R x={-5} y={-16} w={10} h={16} f="#6b4a35" /></>,
  square: <><ellipse cx="0" cy="-1" rx="46" ry="15" fill="#e3d0a6" /><ellipse cx="0" cy="-1" rx="34" ry="10.5" fill="none" stroke="#cdb684" strokeWidth="1.5" /><R x={-10} y={-8} w={20} h={6} f="#b9b2a3" /><R x={-3} y={-24} w={6} h={17} f="#cfc8b8" /><ellipse cx="0" cy="-25" rx="8" ry="3" fill="#8fb9c6" /></>,
  market: <>{['#c2452d', '#2f6f8f', '#d29a2a'].map((c, i) => <g key={c} transform={`translate(${-34 + i * 24} 0)`}><R x={0} y={-13} w={21} h={13} f="#a7784c" />{[0, 1, 2, 3, 4].map(j => <P key={j} d={[[-2 + j * 5, -13], [j * 4.2, -25], [4.2 + j * 4.2, -25], [3 + j * 5, -13]]} f={j % 2 ? '#fbf3e1' : c} />)}<Lit x={7} y={-10} w={7} h={5} /></g>)}</>,
  work: <><R x={36} y={-60} w={0} h={0} f="none" /><R x={20} y={-58} w={9} h={34} f="#7d4434" /><R x={-39} y={-25} w={78} h={25} f="#a85f48" />{[0, 1, 2, 3].map(i => <P key={i} d={[[-39 + i * 19.5, -25], [-39 + i * 19.5, -37], [-19.5 + i * 19.5, -25]]} f="#7d4434" />)}{[-33, -21, -9, 3, 15, 27].map(x => <Lit key={x} x={x} y={-18} />)}</>,
  tavern: <><R x={-26} y={-25} w={52} h={25} f="#ecd7ad" /><P d={[[-32, -24], [-18, -46], [18, -46], [32, -24]]} f="#66507f" /><Lit x={-20} y={-18} w={10} h={9} /><Lit x={10} y={-18} w={10} h={9} /><R x={-5} y={-15} w={10} h={15} f="#6b4a35" /><R x={26} y={-31} w={9} h={8} f="#d29a2a" /></>,
  jail: <><R x={-26} y={-29} w={52} h={29} f="#8c9094" /><R x={-29} y={-34} w={58} h={6} f="#6c7075" />{[-19, -5, 9].map(x => <g key={x}><Lit x={x} y={-22} w={10} h={9} /><path d={`M${x + 3}-22v9M${x + 7}-22v9`} stroke="#3c3f44" strokeWidth="1.3" /></g>)}</>,
  farm: <><R x={-22} y={-21} w={44} h={21} f="#a5402c" /><P d={[[-26, -20], [-16, -36], [16, -36], [26, -20]]} f="#6b4a3c" /><R x={-8} y={-15} w={16} h={15} f="#f1e4c9" /><path d="M-8-15 8 0M8-15-8 0" stroke="#a5402c" strokeWidth="1.5" /><Lit x={-3} y={-30} w={6} h={5} /></>,
  court: <><R x={-25} y={-23} w={50} h={23} f="#e6dcc6" /><P d={[[-30, -22], [0, -39], [30, -22]]} f="#b7a988" />{[-21, -11, 7, 17].map(x => <R key={x} x={x} y={-21} w={4} h={21} f="#fdf8ec" />)}<Lit x={-4} y={-16} w={8} h={16} /></>,
  temple: <><R x={-22} y={-19} w={44} h={19} f="#f6ecd8" /><path d="M-16-19a16 16 0 0 1 32 0z" fill="#c8952f" /><R x={-1} y={-43} w={2} h={9} f="#c8952f" /><path d="M-5 0v-8a5 5 0 0 1 10 0v8z" className="lit" /></>,
  school: <><R x={-28} y={-21} w={56} h={21} f="#e8c47c" /><P d={[[-33, -20], [-25, -33], [25, -33], [33, -20]]} f="#41637c" />{[-22, -12, 6, 16].map(x => <Lit key={x} x={x} y={-15} w={6} h={8} />)}<R x={-4} y={-13} w={8} h={13} f="#6b4a35" /><R x={-3} y={-41} w={6} h={9} f="#e8c47c" /></>,
  clinic: <><R x={-22} y={-25} w={44} h={25} f="#f8f4ea" /><R x={-25} y={-29} w={50} h={5} f="#69a096" /><path d="M-2.5-21h5v4h4v5h-4v4h-5v-4h-4v-5h4z" fill="#c2452d" /><Lit x={-18} y={-18} /><Lit x={10} y={-18} /></> };
const House = ({ k }: { k: number }) => <><R x={-11} y={-13} w={22} h={13} f={['#f5ead3', '#f0d3ad', '#e9e1cf', '#eec7a2'][k % 4]!} /><P d={[[-14, -12.5], [0, -25], [14, -12.5]]} f={['#b34a32', '#8b3c2d', '#6f5a44', '#c06a3f'][(k * 7 + 1) % 4]!} /><Lit x={-7} y={-9} w={5} h={5} /><R x={2} y={-9} w={5} h={9} f="#6b4a35" /></>;
const Tree = ({ x, y, s }: { x: number; y: number; s: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><ellipse cx="2" cy="0" rx="8" ry="2.5" className="shadow" /><R x={-1.5} y={-9} w={3} h={9} f="#6b4a30" /><circle cx="0" cy="-15" r="8.5" className="leaf" /><circle cx="-2.5" cy="-17.5" r="4.5" className="leaf2" /></g>;

/** The ground, roads, trees and houses. Only drawn again when the size changes. */
const Land = memo(function Land({ w, h, u, tall }: { w: number; h: number; u: number; tall: boolean }) {
  const at = tall ? TALL : WIDE, xy = (p: XY) => [p[0] * w, p[1] * h + 5] as const, [sx, sy] = xy(at.square!), trees: ReactNode[] = [], taken = [...Object.values(at), ...(tall ? HOMES_TALL : HOMES_WIDE)];
  for (let i = 0; i < 90; i++) { const x = hash(5, i, 1, 0), y = hash(5, i, 2, 0); if (taken.every(([a, b]) => Math.abs(a - x) * w > 62 * u || y - b > 0.13 || b - y > 0.13) && Math.abs(x - 0.5) + Math.abs(y - 0.5) > 0.12) trees.push(<Tree key={i} x={x * w} y={y * h} s={u * (0.8 + hash(5, i, 3, 0) * 0.6)} />); }
  return <><rect className="ground" width={w} height={h} /><path className="meadow" d={`M0 ${h * 0.62}C${w * 0.3} ${h * 0.5} ${w * 0.6} ${h * 0.78} ${w} ${h * 0.6}V${h}H0z`} />
    <path className="river" strokeWidth={13 * u} d={`M${w * 0.63} ${-10}C${w * 0.6} ${h * 0.2} ${w * 0.7} ${h * 0.35} ${w * 0.6} ${h * 0.52}S${w * 0.72} ${h * 0.8} ${w * 0.62} ${h + 10}`} />
    <g className="road" strokeWidth={9 * u}>{Object.entries(at).filter(([k]) => k !== 'square').map(([k, p]) => { const [x, y] = xy(p); return <path key={k} d={`M${sx} ${sy}Q${(sx + x) / 2 + (y - sy) * 0.12} ${(sy + y) / 2 + 8} ${x} ${y + 4}`} />; })}</g>
    {trees}{(tall ? HOMES_TALL : HOMES_WIDE).map((p, k) => { const [x, y] = xy(p); return <g key={k} transform={`translate(${x} ${y}) scale(${u * 1.1})`}><ellipse cx="3" cy="0" rx="17" ry="4" className="shadow" /><House k={k} /></g>; })}
    {Object.entries(BUILT).map(([k, b]) => { const [x, y] = xy(at[k]!); return <g key={k} transform={`translate(${x} ${y}) scale(${u})`}><ellipse cx="6" cy="0" rx="42" ry="7" className="shadow" />{b}</g>; })}</>;
});
const CLASS: Record<string, string> = { support: 'for', obey: 'for', break_secretly: 'against', fight_openly: 'against' };

/** The living map. Buildings are buttons; the people walking about are a picture of what the lists also say. */
export function TownMap({ town, chosen, person, onSpot, onPerson }: { town: Town; chosen: string; person: number; onSpot: (id: string) => void; onPerson: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null), [[w, h], setSize] = useState<[number, number]>([0, 0]), started = useRef({ law: '', knew: new Set<number>() });
  useEffect(() => { const el = box.current!, o = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight])); o.observe(el); return () => o.disconnect(); }, []);
  const tall = w < h * 1.25, u = Math.max(0.56, Math.min(1.5, tall ? Math.min(w / 400, h / 480) : Math.min(w / 860, h / 560))), at = tall ? TALL : WIDE, homes = tall ? HOMES_TALL : HOMES_WIDE;
  const law = town.laws.findLast(l => l.state === 'force' && town.day - l.day <= 3 && (town.all || l.knows < town.stats.people)), count: Record<string, number> = {}, here = town.people.filter(p => p.alive && p.here);
  if (law && started.current.law !== law.id) started.current = { law: law.id, knew: new Set(here.filter(p => p.knows.includes(law.id)).length > 12 ? here.filter(p => p.knows.includes(law.id)).map(p => p.id) : []) };
  const place = (p: Town['people'][number]): XY => {
    const home = p.where === 'home', house = p.home < 0 ? p.id : p.home, key = home ? 'home' + house % homes.length : p.where, n = count[key] = (count[key] ?? 0) + 1, spot = home ? homes[house % homes.length]! : at[p.where] ?? at.square!, wide = home ? 4 : p.where === 'square' ? 9 : 7, row = Math.floor((n - 1) / wide), i = (n - 1) % wide;
    return [spot[0] * w + (i - (wide - 1) / 2 + (row % 2) * 0.5) * 10 * u + (hash(6, p.id, 1, 0) - 0.5) * 4 * u, spot[1] * h + 5 + (12 + row * 11 + (hash(6, p.id, 2, 0) - 0.5) * 4) * u];
  };
  const crowd = here.map(p => ({ p, xy: place(p), l: looks(p) })), voice = town.voices.find(v => v.words && town.people[v.id]?.here), speaker = voice && crowd.find(c => c.p.id === voice.id), busy = new Set<string | undefined>(town.developments.slice(0, 3).flatMap(d => d.faces.slice(0, 1).map(i => town.people[i]?.where)));
  return <div className={'map t' + town.slot} ref={box}>{w > 0 && <>
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`Map of the town with its ${here.length} people. The buildings are buttons, and People lists everyone by name.`}><Land w={w} h={h} u={u} tall={tall} />
      {crowd.map(({ p, xy, l }) => { const heard = !!law && p.knows.includes(law.id); return <g key={p.id} className={'walker' + (p.id === person ? ' picked' : '')} style={{ transform: `translate(${xy[0].toFixed(1)}px,${xy[1].toFixed(1)}px)`, transitionDelay: (hash(6, p.id, 3, 0) * 0.9).toFixed(2) + 's' }} onClick={() => onPerson(p.id)}><g transform={`scale(${u * (p.age < 2 ? 0.46 : p.age < 6 ? 0.58 : p.age < 13 ? 0.72 : p.age < 18 ? 0.88 : 1)})`}>
        {p.id === person && <circle className="halo" r="12" cy="-7" />}<ellipse className="shadow" cx="1" cy="0" rx="5" ry="1.8" /><path d="M-4.5 0v-6a4.5 4.5 0 0 1 9 0v6z" fill={p.job === 'police' ? '#26345e' : l.clothes} /><circle cy="-13" r="4" fill={l.skin} /><path d={l.style > 2 ? 'M-4.5-10v-4a4.5 4.5 0 0 1 9 0v4l-1.5-3.5h-6z' : 'M-4.2-13.5a4.2 4.2 0 0 1 8.4 0c-3-1.5-5.4-1.5-8.4 0z'} fill={p.job === 'police' ? '#26345e' : l.hair} />
        {p.protesting && <g className="sign"><path d="M6-2V-20" stroke="#6b4a30" strokeWidth="1.5" /><rect x="0" y="-27" width="13" height="8" rx="1" fill="#fff" stroke="#b3341e" /></g>}{heard && <circle className={'told ' + (CLASS[p.stance] ?? '')} cx="0" cy="-20.5" r="2.3" />}{heard && !started.current.knew.has(p.id) && <circle key={law.id} className="ripple" cy="-8" r="8" />}</g></g>; })}
      <rect className="dusk" width={w} height={h} /></svg>
    {Object.entries(SPOTS).map(([k, s]) => { const [x, y] = at[k]!, n = crowd.filter(c => c.p.where === k).length; return <button key={k} className="spot" aria-pressed={chosen === k} style={{ left: x * w, top: y * h + 5, width: 84 * u, height: Math.max(48, 74 * u) }} onClick={() => onSpot(k)}><span>{s.name}<i>{n > 0 ? n : <b className="hide">nobody</b>}<b className="hide"> here</b></i>{busy.has(k) && <em><b className="hide">something is going on</b></em>}</span></button>; })}
    {speaker && voice && <p key={voice.n} className="bubble" aria-hidden="true" style={{ left: Math.max(100, Math.min(w - 100, speaker.xy[0])), top: Math.max(74, speaker.xy[1] - 24 * u) }}><b>{speaker.p.name.split(' ')[0]}</b> {voice.words.length > (tall ? 58 : 84) ? voice.words.slice(0, tall ? 56 : 82).replace(/\s\S*$/, '') + '…' : voice.words}</p>}
    {law && <p className="map-key"><i className="told" />{town.all ? 'For, against or undecided about your newest rule' : 'Has heard your newest rule'}</p>}</>}</div>;
}
