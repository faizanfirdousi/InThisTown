import type { Resident } from '@inthistown/civilization';
export { tradeOf } from '@inthistown/civilization';
export const condition = (p: Resident): string => [p.hungry > 1 ? 'hasn’t eaten for days' : p.hungry ? 'hungry' : '', p.energy < 0.35 ? 'exhausted' : p.energy < 0.6 ? 'tired' : '', p.health < 0.4 ? 'ill' : ''].filter(Boolean).join(', ');
