import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import type { Entry } from '@inthistown/civilization';

/** The town on disk: one line for everything that ever happened. */
export class Store {
  readonly dir: string; private journal: string;
  constructor(dir: string) { mkdirSync(dir, { recursive: true }); this.dir = dir; this.journal = join(dir, 'town.jsonl'); }

  private lines<T>(file: string): T[] {
    if (!existsSync(file)) return [];
    const raw = readFileSync(file, 'utf8'), whole = raw.slice(0, raw.lastIndexOf('\n') + 1); // power can fail halfway through a line
    if (whole.length < raw.length) writeFileSync(file, whole);
    return whole.split('\n').filter(Boolean).map(l => JSON.parse(l) as T);
  }
  read(): Entry[] { return this.lines<Entry>(this.journal); }
  append(entry: Entry): void {
    const f = openSync(this.journal, 'a'); try { writeSync(f, JSON.stringify(entry) + '\n'); fsyncSync(f); } finally { closeSync(f); }
  }
  /** Put the current town away and start with an empty journal. Nothing is deleted. */
  archive(): void { if (existsSync(this.journal)) renameSync(this.journal, join(this.dir, `town-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`)); }
}
