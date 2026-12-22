/* The map. It only reads the town: switching it off would change no result (PRD U4). */
import { hash } from '@inthistown/engine';

/** What the map needs to know about a person. Both the AI town and the Lab can provide it. */
export interface MapPerson { id: number; alive: boolean; here: boolean; jail: number; protesting: boolean; where: string; job: string; stress: number; words?: string; /** Body colour, if the map should show something other than mood. */ colour?: string; thinking?: boolean }
export interface MapTown { people: readonly MapPerson[]; day: number; events: readonly { who: number; kind: string }[] }
type Ctx = CanvasRenderingContext2D;
type Point = [number, number];
const PLACES = { hall: [0.5, 0.2], square: [0.5, 0.47], market: [0.2, 0.5], work: [0.84, 0.27], jail: [0.87, 0.8], tavern: [0.2, 0.8] } as const satisfies Record<string, Point>;
const ROADS: readonly Readonly<Point>[] = [PLACES.hall, PLACES.market, PLACES.work, PLACES.jail, [0.5, 1.1], [-0.05, 0.5], [1.05, 0.5], [0.3, -0.1]];
/** Places only the AI town has. */
const MORE = { farm: [0.15, 0.2], court: [0.31, 0.29], temple: [0.37, 0.73], school: [0.66, 0.78], clinic: [0.73, 0.5] } as const satisfies Record<string, Point>;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const rect = (c: Ctx, x: number, y: number, w: number, h: number, fill: string) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
const poly = (c: Ctx, points: Point[], fill: string) => { c.fillStyle = fill; c.beginPath(); points.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
const blob = (c: Ctx, x: number, y: number, rx: number, ry: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill(); };
const shade = (c: Ctx, x: number, y: number, w: number) => blob(c, x + w * 0.22, y, w * 0.62, w * 0.16, 'rgba(20,45,20,.22)');

function house(c: Ctx, x: number, y: number, s: number, k: number): void {
  const wall = ['#f7efe0', '#f3d9b8', '#e9e6de', '#f2c9a7'][k % 4]!, roof = ['#b8472e', '#8f3a2b', '#c8643b', '#6e4a3c'][(k >> 2) % 4]!;
  shade(c, x, y, s * 1.3); rect(c, x - s * 0.5, y - s * 0.6, s, s * 0.6, wall); rect(c, x + s * 0.2, y - s * 0.6, s * 0.3, s * 0.6, 'rgba(60,30,10,.13)');
  poly(c, [[x - s * 0.62, y - s * 0.58], [x, y - s * 1.12], [x + s * 0.62, y - s * 0.58]], roof);
  poly(c, [[x, y - s * 1.12], [x + s * 0.62, y - s * 0.58], [x + s * 0.2, y - s * 0.58]], 'rgba(0,0,0,.16)');
  rect(c, x - s * 0.1, y - s * 0.32, s * 0.2, s * 0.32, '#5a4031');
}
function tree(c: Ctx, x: number, y: number, s: number): void {
  shade(c, x, y, s); rect(c, x - s * 0.07, y - s * 0.4, s * 0.14, s * 0.4, '#6b4a30');
  blob(c, x, y - s * 0.75, s * 0.46, s * 0.46, '#3f7a45'); blob(c, x - s * 0.12, y - s * 0.85, s * 0.28, s * 0.28, '#5b9a56');
}
function hall(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 80 * u); rect(c, x - 36 * u, y - 26 * u, 72 * u, 26 * u, '#f3ecdd'); rect(c, x - 40 * u, y - 31 * u, 80 * u, 6 * u, '#cdbf9f'); rect(c, x - 9 * u, y - 52 * u, 18 * u, 22 * u, '#f3ecdd');
  poly(c, [[x - 12 * u, y - 52 * u], [x, y - 68 * u], [x + 12 * u, y - 52 * u]], '#3d6e66'); blob(c, x, y - 43 * u, 5.5 * u, 5.5 * u, '#17211b'); blob(c, x, y - 43 * u, 4.2 * u, 4.2 * u, '#fff');
  for (let i = -3; i <= 3; i++) if (i) rect(c, x + i * 9.5 * u - 2 * u, y - 24 * u, 4 * u, 22 * u, '#d9cdb0');
  rect(c, x - 4 * u, y - 15 * u, 8 * u, 15 * u, '#5a4031');
}
function marketStalls(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 70 * u);
  for (let i = 0; i < 3; i++) {
    const X = x - 33 * u + i * 23 * u; rect(c, X, y - 11 * u, 20 * u, 11 * u, '#a9794c');
    for (let j = 0; j < 5; j++) poly(c, [[X - 2 * u + j * 4.8 * u, y - 11 * u], [X + j * 4 * u, y - 21 * u], [X + 4 * u + j * 4 * u, y - 21 * u], [X + 2.8 * u + j * 4.8 * u, y - 11 * u]], j % 2 ? '#fff' : ['#cf3518', '#2b6ea3', '#e0a21b'][i]!);
  }
}
function works(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 84 * u); rect(c, x - 38 * u, y - 24 * u, 76 * u, 24 * u, '#a65a43');
  for (let i = 0; i < 4; i++) poly(c, [[x - 38 * u + i * 19 * u, y - 24 * u], [x - 38 * u + i * 19 * u, y - 36 * u], [x - 19 * u + i * 19 * u, y - 24 * u]], '#7c4131');
  for (let i = 0; i < 6; i++) rect(c, x - 33 * u + i * 12 * u, y - 17 * u, 7 * u, 8 * u, '#f0d48a');
  rect(c, x + 24 * u, y - 56 * u, 8 * u, 32 * u, '#7c4131');
}
function tavern(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 56 * u); rect(c, x - 26 * u, y - 24 * u, 52 * u, 24 * u, '#ecd9b4'); poly(c, [[x - 31 * u, y - 23 * u], [x - 18 * u, y - 44 * u], [x + 18 * u, y - 44 * u], [x + 31 * u, y - 23 * u]], '#5d4a7a');
  for (const i of [-17, 7]) rect(c, x + i * u, y - 17 * u, 10 * u, 9 * u, '#f0c35a'); rect(c, x - 5 * u, y - 14 * u, 9 * u, 14 * u, '#5a4031');
}
function jail(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 50 * u); rect(c, x - 25 * u, y - 28 * u, 50 * u, 28 * u, '#8d9296'); rect(c, x - 28 * u, y - 32 * u, 56 * u, 6 * u, '#6d7276');
  for (let i = 0; i < 3; i++) { rect(c, x - 19 * u + i * 14 * u, y - 21 * u, 10 * u, 9 * u, '#23282b'); for (let j = 1; j < 4; j++) rect(c, x - 19 * u + i * 14 * u + j * 2.4 * u, y - 21 * u, 1.1, 9 * u, '#c3c8cb'); }
}
function farm(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 46 * u); rect(c, x - 21 * u, y - 20 * u, 42 * u, 20 * u, '#a8432f'); poly(c, [[x - 25 * u, y - 19 * u], [x - 15 * u, y - 34 * u], [x + 15 * u, y - 34 * u], [x + 25 * u, y - 19 * u]], '#6e4a3c');
  rect(c, x - 7 * u, y - 14 * u, 14 * u, 14 * u, '#f3ecdd'); c.strokeStyle = '#a8432f'; c.lineWidth = 1.5 * u; c.beginPath(); c.moveTo(x - 7 * u, y - 14 * u); c.lineTo(x + 7 * u, y); c.moveTo(x + 7 * u, y - 14 * u); c.lineTo(x - 7 * u, y); c.stroke();
}
function court(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 50 * u); rect(c, x - 24 * u, y - 22 * u, 48 * u, 22 * u, '#e4e0d4'); poly(c, [[x - 28 * u, y - 21 * u], [x, y - 36 * u], [x + 28 * u, y - 21 * u]], '#b9b29c');
  for (let i = 0; i < 5; i++) rect(c, x - 21 * u + i * 9.6 * u, y - 20 * u, 3.6 * u, 20 * u, '#fff'); rect(c, x - 27 * u, y - 2.5 * u, 54 * u, 3 * u, '#b9b29c');
}
function temple(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 46 * u); rect(c, x - 21 * u, y - 18 * u, 42 * u, 18 * u, '#f7efe0'); c.fillStyle = '#c9952b'; c.beginPath(); c.arc(x, y - 18 * u, 15 * u, Math.PI, 0); c.fill(); rect(c, x - 1 * u, y - 41 * u, 2 * u, 9 * u, '#c9952b');
  c.fillStyle = '#5a4031'; c.beginPath(); c.arc(x, y - 8 * u, 5 * u, Math.PI, 0); c.fill(); rect(c, x - 5 * u, y - 8 * u, 10 * u, 8 * u, '#5a4031');
}
function school(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 54 * u); rect(c, x - 27 * u, y - 20 * u, 54 * u, 20 * u, '#e8c37a'); poly(c, [[x - 31 * u, y - 19 * u], [x - 24 * u, y - 30 * u], [x + 24 * u, y - 30 * u], [x + 31 * u, y - 19 * u]], '#3d5f7a');
  for (const i of [-22, -12, 6, 16]) rect(c, x + i * u, y - 15 * u, 6 * u, 7 * u, '#fff'); rect(c, x - 4 * u, y - 13 * u, 8 * u, 13 * u, '#5a4031'); rect(c, x - 4 * u, y - 38 * u, 8 * u, 9 * u, '#e8c37a');
}
function clinic(c: Ctx, x: number, y: number, u: number): void {
  shade(c, x, y, 42 * u); rect(c, x - 20 * u, y - 25 * u, 40 * u, 25 * u, '#fbfbf8'); rect(c, x - 22 * u, y - 28 * u, 44 * u, 4 * u, '#7aa79b'); rect(c, x - 2.5 * u, y - 21 * u, 5 * u, 13 * u, '#2f7f6b'); rect(c, x - 6.5 * u, y - 17 * u, 13 * u, 5 * u, '#2f7f6b');
}
function label(c: Ctx, text: string, x: number, y: number, u: number): void {
  c.font = `800 ${Math.max(13, u * 13)}px "Overpass Variable", sans-serif`; c.textAlign = 'center'; c.lineWidth = 4; c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(text, x, y); c.fillStyle = '#17211b'; c.fillText(text, x, y);
}

export class TownMap {
  private ctx: Ctx; private ground = document.createElement('canvas');
  private w = 0; private h = 0; private u = 1; private houses: Point[] = [];
  private at = new Map<number, Point>();
  private rings: { id: number; t: number }[] = []; private seen = -1;
  private canvas: HTMLCanvasElement; private hasTavern: boolean;
  constructor(canvas: HTMLCanvasElement, hasTavern = false) { this.hasTavern = hasTavern; this.canvas = canvas; this.ctx = canvas.getContext('2d')!; }

  /** Paint everything that doesn't move, once per size. */
  resize(): void {
    const box = this.canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    if (!box.width || !box.height) return;
    const W = this.w = box.width, H = this.h = box.height, U = this.u = clamp(Math.sqrt(W * H) / 560, 0.62, 1.5);
    this.canvas.width = this.ground.width = Math.round(W * d); this.canvas.height = this.ground.height = Math.round(H * d);
    this.ctx.setTransform(d, 0, 0, d, 0, 0);
    const c = this.ground.getContext('2d', { willReadFrequently: true })!; c.setTransform(d, 0, 0, d, 0, 0);
    rect(c, 0, 0, W, H, '#93bd78'); blob(c, W * 0.2, H * 0.05, W * 0.5, H * 0.32, '#86b26d'); blob(c, W * 0.7, H, W * 0.5, H * 0.3, '#9fc684');
    for (let i = 0; i < 9; i++) poly(c, [[W * i * 0.022, 0], [W * (0.012 + i * 0.022), 0], [W * i * 0.017, H * 0.2], [W * (-0.012 + i * 0.017), H * 0.2]], i % 2 ? '#d9b95a' : '#c9a647');
    c.lineCap = 'round'; c.strokeStyle = '#4f9fc4'; c.lineWidth = 26 * U; c.beginPath(); c.moveTo(-20, H * 0.74);
    c.bezierCurveTo(W * 0.2, H * 0.68, W * 0.25, H, W * 0.52, H * 0.93); c.bezierCurveTo(W * 0.7, H * 0.88, W * 0.68, H * 1.02, W * 0.74, H * 1.1); c.stroke();
    c.strokeStyle = '#86c4dd'; c.lineWidth = 4 * U; c.stroke();
    const [sx, sy] = PLACES.square;
    c.strokeStyle = '#e6dcc4'; c.lineWidth = 11 * U;
    for (const p of ROADS) { c.beginPath(); c.moveTo(W * sx, H * sy); c.lineTo(W * p[0], H * p[1] + 4); c.stroke(); }
    blob(c, W * sx, H * sy, 58 * U, 30 * U, '#eee4cd'); c.strokeStyle = '#d3c6a6'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(W * sx, H * sy, 44 * U, 21 * U, 0, 0, 7); c.stroke();

    const items: [number, () => void][] = [], s = 17 * U; this.houses = [];
    const pixels = c.getImageData(0, 0, this.ground.width, this.ground.height);
    const dry = (x: number, y: number) => { // not river, not road
      const i = (clamp(Math.floor((y - 3) * d), 0, pixels.height - 1) * pixels.width + clamp(Math.floor(x * d), 0, pixels.width - 1)) * 4;
      return pixels.data[i + 2]! < 150 && pixels.data[i]! < 190;
    };
    const clear = (x: number, y: number) => Object.entries(PLACES).every(([k, p]) => (k === 'tavern' && !this.hasTavern) || Math.hypot(x - W * p[0], (y - H * p[1] + (k === 'square' ? 0 : 14 * U)) * 1.25) > (k === 'square' ? 66 : 54) * U);
    const free = (x: number, y: number) => !this.hasTavern || Object.values(MORE).every(p => Math.hypot(x - W * p[0], (y - H * p[1] + 14 * U) * 1.15) > 46 * U);
    const offRoad = (x: number, y: number) => ROADS.every(p => {
      const ax = W * sx, ay = H * sy, bx = W * p[0] - ax, by = H * p[1] - ay, t = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by), 0, 1);
      return Math.hypot(x - ax - t * bx, y - s * 0.4 - ay - t * by) > 15 * U;
    });
    let k = 0;
    for (let y = 34 * U; y < H - 5; y += 29 * U) for (let x = 16 * U; x < W - 12 * U; x += 28 * U) {
      k++;
      const n = k, px = x + (hash(3, k, 1, 1) - 0.5) * 9 * U, py = y + (hash(3, k, 1, 2) - 0.5) * 8 * U;
      if (!clear(px, py) || !free(px, py) || !offRoad(px, py) || !dry(px, py) || !dry(px - s * 0.6, py) || !dry(px + s * 0.6, py)) continue;
      const roll = hash(3, k, 1, 3);
      if (roll < 0.62) { items.push([py, () => house(c, px, py, s, n * 7 + (n >> 1))]); this.houses.push([px, py]); }
      else if (roll < 0.86) items.push([py, () => tree(c, px, py, s * 1.05)]);
    }
    for (const [p, f] of [[PLACES.hall, hall], [PLACES.market, marketStalls], [PLACES.work, works], [PLACES.jail, jail]] as const) items.push([H * p[1], () => f(c, W * p[0], H * p[1], U)]);
    if (this.hasTavern) items.push([H * PLACES.tavern[1], () => tavern(c, W * PLACES.tavern[0], H * PLACES.tavern[1], U)]);
    if (this.hasTavern) for (const [p, f] of [[MORE.farm, farm], [MORE.court, court], [MORE.temple, temple], [MORE.school, school], [MORE.clinic, clinic]] as const) items.push([H * p[1], () => f(c, W * p[0], H * p[1], U)]);
    items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]());
    label(c, 'Town hall', W * PLACES.hall[0], H * PLACES.hall[1] + 17 * U, U); label(c, 'Market', W * PLACES.market[0], H * PLACES.market[1] - 26 * U, U);
    label(c, 'Works', W * PLACES.work[0], H * PLACES.work[1] - 40 * U - (U < 0.8 ? 4 : 0), U); label(c, 'Jail', W * PLACES.jail[0], H * PLACES.jail[1] - 37 * U, U);
    if (this.hasTavern) label(c, 'Tavern', W * PLACES.tavern[0], H * PLACES.tavern[1] - 49 * U, U);
    if (this.hasTavern) for (const [name, p, up] of [['Farm', MORE.farm, 39], ['Court', MORE.court, 41], ['Temple', MORE.temple, 45], ['School', MORE.school, 43], ['Clinic', MORE.clinic, 33]] as const) label(c, name, W * p[0], H * p[1] - up * U, U);
    this.at.clear();
  }

  private target(p: MapPerson, night: boolean, day: number): Point {
    const W = this.w, H = this.h, U = this.u, j = (k: number) => hash(9, p.id, k, 1) - 0.5;
    const near = (place: Readonly<Point>, k: number, dx: number, y: number, dy: number): Point => [W * place[0] + j(k) * dx * U, H * place[1] + y * U + j(k + 1) * dy * U];
    const h = this.houses[p.id % this.houses.length] ?? [W / 2, H / 2], home: Point = [h[0] + j(1) * 16 * U, h[1] + 4 * U + j(2) * 5 * U];
    if (p.jail > 0) return near(PLACES.jail, 3, 46, 6, 8);
    if (p.protesting) return near(PLACES.square, 5, 100, 0, 48);
    if (night) return home;
    switch (p.where) {
      case 'work': return near(PLACES.work, 7, 84, 15, 26);
      case 'hall': return near(PLACES.hall, 7, 70, 8, 6);
      case 'square': return near(PLACES.square, 5, 96, 0, 44);
      case 'market': return near(PLACES.market, 7, 84, 12, 18);
      case 'tavern': return near(PLACES.tavern, 7, 70, 9, 14);
      case 'farm': case 'court': case 'temple': case 'school': case 'clinic': return near(MORE[p.where], 7, 60, 9, 10);
      case 'beat': { const q = this.houses[Math.floor(hash(4, p.id, Math.floor(day / 3), 2) * this.houses.length)] ?? home; return [q[0] + 10 * U, q[1] + 5 * U]; }
      default: return home;
    }
  }

  draw(town: MapTown, view: { clock: number; speed: number; playing: boolean; picked: number; still: boolean; talk?: boolean }): void {
    if (!this.w) return;
    const c = this.ctx, U = this.u, r = 2.5 * Math.max(0.95, U), slow = view.speed < 2, people: [number, number, MapPerson][] = [];
    c.drawImage(this.ground, 0, 0, this.w, this.h);
    for (const p of town.people) {
      if (!p.alive || !p.here) { this.at.delete(p.id); continue; }
      const goal = this.target(p, slow && view.clock > 0.82, town.day), k = view.still ? 1 : view.speed > 10 ? 0.12 : 0.09;
      let q = this.at.get(p.id); if (!q) this.at.set(p.id, q = [goal[0], goal[1]]);
      q[0] += (goal[0] - q[0]) * k; q[1] += (goal[1] - q[1]) * k; people.push([q[1], q[0], p]);
    }
    people.sort((a, b) => a[0] - b[0]);
    for (const [y, x, p] of people) {
      c.fillStyle = p.colour ?? (p.protesting ? '#d63216' : p.job === 'police' ? '#20407a' : p.stress > 0.3 ? '#f5b727' : '#fff'); c.strokeStyle = 'rgba(23,33,27,.75)'; c.lineWidth = 0.9;
      c.beginPath(); c.roundRect(x - r * 0.85, y - r * 2.2, r * 1.7, r * 2.4, r * 0.7); c.fill(); c.stroke();
      c.fillStyle = ['#8a5a3c', '#c68e63', '#5e3b28', '#e2b48c'][p.id % 4]!; c.beginPath(); c.arc(x, y - r * 3, r * 0.95, 0, 7); c.fill(); c.stroke();
      if (p.colour && p.job === 'police') rect(c, x - r * 1.1, y - r * 4.3, r * 2.2, r * 0.9, '#17211b'); // a cap
      if (p.thinking) { blob(c, x + r * 1.6, y - r * 4.6, r * 0.5, r * 0.5, '#fff'); c.fillStyle = '#fff'; c.strokeStyle = '#17211b'; c.lineWidth = 1.3; c.beginPath(); c.roundRect(x + r * 1.2, y - r * 9, r * 7.4, r * 3.6, r * 1.8); c.fill(); c.stroke(); for (let i = 0; i < 3; i++) blob(c, x + r * (3 + i * 1.9), y - r * 7.2, r * 0.55, r * 0.55, '#17211b'); }
      if (p.protesting) { rect(c, x + r * 0.7, y - r * 5.6, r * 0.35, r * 3.6, '#17211b'); rect(c, x - r * 0.3, y - r * 6.6, r * 2.4, r * 1.5, '#fff'); } // a placard, so protest isn't shown by colour alone
      if (p.id === view.picked) { c.strokeStyle = '#17211b'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y - r * 1.6, r * 4.6, 0, 7); c.stroke(); }
    }
    this.drawRings(town, view);
    if (view.talk) this.drawTalk(people);
    if (slow && view.playing) { const dark = clamp((view.clock - 0.75) * 5, 0, 1) * 0.42; if (dark > 0) rect(c, 0, 0, this.w, this.h, `rgba(16,24,70,${dark})`); }
  }

  /** A few people's own words at a time, over their heads. The Talk tab has all of them as text. */
  private drawTalk(people: [number, number, MapPerson][]): void {
    const c = this.ctx, talkers = people.filter(([, , p]) => p.words), turn = Math.floor(performance.now() / 5000), show = Math.min(this.w < 500 ? 1 : 3, talkers.length);
    c.font = '600 14px "Overpass Variable", sans-serif'; c.textAlign = 'left';
    const taken: [number, number, number][] = [];
    for (let k = 0; k < show; k++) {
      const [y, x, p] = talkers[Math.floor(hash(8, turn, k, 1) * talkers.length)]!, max = Math.min(230, this.w - 24), lines: string[] = [''];
      for (const w of p.words!.split(' ')) { const l = lines.at(-1)!; if (c.measureText(l + ' ' + w).width < max) lines[lines.length - 1] = l ? l + ' ' + w : w; else if (lines.length < 2) lines.push(w); else { lines[1] = lines[1]!.replace(/[,.]?$/, '…'); break; } }
      const w = Math.max(...lines.map(l => c.measureText(l).width)) + 16, h = lines.length * 17 + 10, bx = clamp(x - w / 2, 4, this.w - w - 4), by = Math.max(4, y - 24 * this.u - h);
      if (taken.some(([a, b, z]) => Math.abs(b - by) < 52 && bx < a + z + 6 && a < bx + w + 6)) continue;
      taken.push([bx, by, w]); c.fillStyle = '#fff'; c.strokeStyle = '#17211b'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(bx, by, w, h, 8); c.fill(); c.stroke();
      poly(c, [[clamp(x - 5, bx + 8, bx + w - 18), by + h - 1], [clamp(x + 5, bx + 18, bx + w - 8), by + h - 1], [x, by + h + 8]], '#fff');
      c.fillStyle = '#17211b'; lines.forEach((l, i) => c.fillText(l, bx + 8, by + 19 + i * 17));
    }
  }

  /** A ring marks where today's crimes happened. */
  private drawRings(town: MapTown, view: { speed: number; still: boolean }): void {
    if (town.events.length < this.seen) this.seen = -1; // a different town was loaded
    if (view.speed < 10 && !view.still && this.seen >= 0) for (const e of town.events.slice(this.seen)) if (e.who >= 0 && (e.kind === 'crime' || e.kind === 'theft' || e.kind === 'assault' || e.kind === 'murder')) this.rings.push({ id: e.who, t: 0 });
    this.seen = town.events.length;
    this.rings = this.rings.filter(g => g.t < 1);
    const c = this.ctx;
    for (const g of this.rings) {
      g.t += 0.025; const q = this.at.get(g.id); if (!q) continue;
      c.strokeStyle = `rgba(190,30,10,${clamp(1 - g.t, 0, 1)})`; c.lineWidth = 3; c.beginPath(); c.arc(q[0], q[1] - 4, 6 + g.t * 22, 0, 7); c.stroke();
    }
  }

  personAt(x: number, y: number): number {
    let best = 30, id = -1;
    for (const [i, q] of this.at) { const d = Math.hypot(q[0] - x, q[1] - 5 - y); if (d < best) { best = d; id = i; } }
    return id;
  }
}
