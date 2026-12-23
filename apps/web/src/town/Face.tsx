import { looks } from './look.ts';

const HAIR = [ // over the forehead, drawn on a 64 by 64 face
  'M17 30c-1-15 8-20 16-20 9 0 16 6 14 20-2-6-5-9-8-10-7 3-15 2-19 1-2 3-3 5-3 9z',
  'M16 32c-3-17 7-23 18-22 10 0 16 9 14 21l-3-8c-9 0-14-3-17-6-2 6-7 8-9 9z',
  'M20 21c4-7 20-8 25 0-7-3-18-3-25 0z',
  'M16 34c-3-18 8-24 17-24 10 0 17 8 15 24-1-7-5-11-9-14-6 4-16 5-20 6-2 2-3 5-3 8z',
  'M15 33c-1-16 8-23 17-23 11 0 18 8 17 23-3-9-9-13-16-14-6 1-14 5-18 14z',
  'M17 28c1-12 8-17 15-17 9 0 15 6 15 17-8-6-21-7-30 0z',
  'M16 27c4-6 9-7 16-7s12 1 16 7c1-10-5-18-16-18s-17 8-16 18z',
  'M15 32c0-15 8-22 17-22s17 7 17 22c-3-7-9-11-17-11s-14 4-17 11z',
  'M15 25c1-10 8-15 17-15s16 5 17 15c4 0 6 1 8 3-14-2-28-2-42 0z'];
const BACK = ['', '', '', 'M14 34c-3-20 9-27 18-27s21 7 18 27c0 8 1 13 3 17H11c3-5 3-10 3-17z', 'M13 31C11 13 22 6 32 6s22 8 19 25c-1 7-3 10-6 12H19c-4-3-5-7-6-12z', 'M26 8a7 7 0 1 1 13 0z', 'M32 5c12 0 21 8 21 19 0 8-4 13-8 14H19c-4-1-8-6-8-14C11 13 20 5 32 5z', 'M14 32C12 15 21 7 32 7s20 8 18 25c0 9 3 15 6 20H8c3-5 6-11 6-20z', ''];

const SCARF = ['#7a3b52', '#35586e', '#8a6a2f', '#4d5f3a'];
/** A simple drawn face. It carries no information of its own: the name is always beside it. */
export function Face({ p, size = 44 }: { p: { id: number; age: number; gender: string; root?: number }; size?: number }) {
  const l = looks(p), young = p.age < 13, eye = young ? 2.4 : 1.8, top = l.style > 6 ? SCARF[p.id % SCARF.length]! : l.hair;
  return <svg className="face" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false"><circle className="disc" cx="32" cy="32" r="32" /><g clipPath="url(#facecut)"><g transform={young ? 'translate(5.8 9.5) scale(.82)' : undefined}>
    {BACK[l.style] && <path d={BACK[l.style]} fill={top} />}<path d="M8 66c1-13 11-18 24-18s23 5 24 18z" fill={l.clothes} /><path d="M27 42h10v8c-2 4-8 4-10 0z" fill={l.skin} /><path d="M27 45c3 3 7 3 10 0v2c-3 3-7 3-10 0z" fill="#0003" />
    <ellipse cx="32" cy="31" rx="14" ry="16.5" fill={l.skin} />{l.beard && <path d="M18 33c1 13 7 17 14 17s13-4 14-17c-3 6-6 7-9 6-3-1-7-1-10 0-3 1-6 0-9-6z" fill={l.hair} />}<path d={HAIR[l.style]} fill={top} />
    <circle cx="26.5" cy="32" r={eye} fill="#201a18" /><circle cx="37.5" cy="32" r={eye} fill="#201a18" />{young && <g fill="#c2452d" opacity=".22"><circle cx="23" cy="38" r="3" /><circle cx="41" cy="38" r="3" /></g>}{l.glasses && <g fill="none" stroke="#2c2a2a" strokeWidth="1.4"><circle cx="26.5" cy="32" r="4.6" /><circle cx="37.5" cy="32" r="4.6" /><path d="M31 32h2" /></g>}
    <path d={['M28 41c2 1.6 6 1.6 8 0', 'M28.5 41.4h7', 'M28 41.8c2.5-1 5.5-1 8 0'][l.mouth]} fill="none" stroke="#5a2b22" strokeWidth="1.6" strokeLinecap="round" /></g></g></svg>;
}
/** Needed once on the page. */
export const FaceCut = () => <svg className="hide" aria-hidden="true" focusable="false"><defs><clipPath id="facecut"><circle cx="32" cy="32" r="32" /></clipPath></defs></svg>;
