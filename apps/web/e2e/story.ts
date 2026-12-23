/* Writes a town that has already lived for 40 days into DATA_DIR, in seconds and always the same: there are groups, businesses and goals, and one group is waiting for an answer from the ruler. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Civilization, DemoMind, HabitMind, JOURNAL_VERSION } from '../../../packages/civilization/src/index.ts';
import type { Entry, Mind } from '../../../packages/civilization/src/index.ts';

const dir = process.env.DATA_DIR!, DAYS = 40, town = new Civilization({ seed: 1, size: 60, families: true, births: true, focus: 12 }), h = new HabitMind(() => town, new DemoMind()), log: Entry[] = [{ type: 'town', version: JOURNAL_VERSION, config: town.config }], ASK = 'ask the ruler for something'; let n = 0;
const mind: Mind = { write: r => h.write(r), read: r => h.read(r), answer: r => h.answer(r), reflect: r => h.reflect(r),
  think: async r => { const d = await h.think(r), p = town.people[r.id]!, q = town.around(p).find(q => q.age > 17 && q !== p); return ++n % 23 || p.age < 18 || !q ? d : { ...d, actions: [{ kind: 'offer', target: q.name, aim: n % 2 ? 'lend' : 'buy', way: 'words', amount: 8, detail: n % 2 ? '' : 'fix my roof' }] }; },
  vote: async r => town.day > DAYS - 3 && r.options.includes(ASK) && !town.orgs.petitions.length ? { choice: ASK, reason: 'Please make a rule that shops pay a 10% tax' } : h.vote(r) };
for (let i = 0; i < DAYS * 3; i++) await town.step(mind, { record: e => { log.push(e); } });
if (!town.orgs.petitions.length) throw new Error('No group asked for anything. The story needs another seed.');
mkdirSync(join(dir, 'towns'), { recursive: true }); writeFileSync(join(dir, 'town.jsonl'), log.map(e => JSON.stringify(e)).join('\n') + '\n');
