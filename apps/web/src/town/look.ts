import { hash } from '@inthistown/engine';

/** How someone looks. Worked out from who they are, so they look the same on the map, in lists and in their own panel. */
export interface Looks { skin: string; hair: string; clothes: string; style: number; beard: boolean; glasses: boolean; mouth: number }
const SKIN = ['#f3d0b0', '#e6b58d', '#d29a6c', '#b0764a', '#8a5636', '#643c27'], HAIR = ['#2b211c', '#4a3324', '#7a4a2a', '#b0793c', '#8c2f1c', '#1d1d22', '#3a2a22', '#5b3a26', '#c89a4f', '#241c1a'], GREY = ['#c9c5bd', '#a9a59d', '#e4e0d8'], CLOTHES = ['#3f6c8f', '#a8503a', '#5c7a4a', '#8a5a86', '#c08a2e', '#4a4f73', '#2f7a72', '#9c3f52', '#6d6457', '#d0a37a'];
const pick = <T>(list: T[], x: number) => list[Math.floor(x * list.length)]!;
export function looks(p: { id: number; age: number; gender: string; root?: number }): Looks {
  const h = (n: number) => hash(4711, p.id, n, 3), man = p.gender === 'man';
  return { skin: pick(SKIN, hash(4711, p.root ?? p.id, 1, 3)), hair: p.age > 58 + h(9) * 14 ? pick(GREY, h(2)) : pick(HAIR, h(2)), clothes: pick(CLOTHES, h(3)), style: man ? pick([0, 1, 2, 6, 8, 0, 1], h(4)) : p.gender === 'woman' ? pick([3, 4, 5, 6, 7, 3, 4], h(4)) : pick([0, 1, 3, 6, 7, 8], h(4)), beard: man && p.age > 24 && h(5) < 0.42, glasses: h(6) < (p.age > 50 ? 0.42 : p.age < 18 ? 0.08 : 0.16), mouth: Math.floor(h(7) * 3) };
}
