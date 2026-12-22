import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { simplify } from '@inthistown/civilization';
import type { Entry } from '@inthistown/civilization';

/** `split`: how many moments had passed when it was copied from the town called `from`. */
export interface Place { id: string; name: string; from: string; split: number }
interface Index { active: string; towns: Place[] }
const MAIN: Index = { active: 'main', towns: [{ id: 'main', name: 'Bellmere', from: '', split: 0 }] };

function safely(file: string, text: string): void { // all of it or nothing, also when power fails
  const f = openSync(file + '.new', 'w'); try { writeSync(f, text); fsyncSync(f); } finally { closeSync(f); } renameSync(file + '.new', file);
}

/** Towns on disk: for each, one line for everything that ever happened. One of them is open. */
export class Store {
  readonly dir: string; private index: Index;
  constructor(dir: string) {
    mkdirSync(join(dir, 'towns'), { recursive: true }); this.dir = dir; const f = join(dir, 'towns.json');
    this.index = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as Index : structuredClone(MAIN);
  }
  get active(): Place { return this.index.towns.find(t => t.id === this.index.active)!; }
  get towns(): readonly Place[] { return this.index.towns; }
  private file(id: string): string { return id === 'main' ? join(this.dir, 'town.jsonl') : join(this.dir, 'towns', id + '.jsonl'); }
  private save(index: Index): void { safely(join(this.dir, 'towns.json'), JSON.stringify(index, null, 1)); this.index = index; }

  read(id = this.active.id): Entry[] {
    const file = this.file(id); if (!existsSync(file)) return [];
    const raw = readFileSync(file, 'utf8'), whole = raw.slice(0, raw.lastIndexOf('\n') + 1); // power can fail halfway through a line
    if (whole.length < raw.length) writeFileSync(file, whole);
    const entries = whole.split('\n').filter(Boolean).map(l => JSON.parse(l) as Entry), plain = simplify(entries); if (plain === entries) return entries;
    let n = 1; while (existsSync(`${file}.older-${n}`)) n++; copyFileSync(file, `${file}.older-${n}`); safely(file, plain.map(e => JSON.stringify(e) + '\n').join('')); return plain; // the old one is kept beside it
  }
  append(entry: Entry): void {
    const f = openSync(this.file(this.active.id), 'a'); try { writeSync(f, JSON.stringify(entry) + '\n'); fsyncSync(f); } finally { closeSync(f); }
  }
  /** Another town beside the ones there are. It becomes the open one. */
  add(name: string, entries: readonly Entry[], from = '', split = 0): void {
    const id = 't' + (Math.max(0, ...this.index.towns.map(t => Number(t.id.slice(1)) || 0)) + 1); safely(this.file(id), entries.map(e => JSON.stringify(e) + '\n').join(''));
    this.save({ active: id, towns: [...this.index.towns, { id, name, from, split }] });
  }
  open(id: string): void { this.save({ ...this.index, active: id }); }
  /** Put the open town's record away and start with an empty one. Nothing is deleted. */
  archive(): void { const f = this.file(this.active.id); if (existsSync(f)) renameSync(f, join(this.dir, `town-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`)); }
}
