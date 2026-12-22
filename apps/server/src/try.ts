/* Ask a few residents for real, print what they answer and what it cost. Usage: node apps/server/src/try.ts [people] */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Civilization } from '@inthistown/civilization';
import { Budget } from './budget.ts';
import { AiMind, EFFORTS, PROVIDERS, connect, defaultModel, isFree, nameAt } from './ai.ts';

const env = process.env, count = Math.min(10, Math.max(1, Number(process.argv[2] ?? 3) || 3));
const provider = PROVIDERS.find(p => p === (env.AI_PROVIDER || 'local')), effort = EFFORTS.find(e => e === (env.AI_EFFORT || 'low'));
if (!provider || !effort) throw new Error('AI_PROVIDER or AI_EFFORT isn’t one of the known values');
const model = env.AI_MODEL || defaultModel(provider);
if (provider === 'nvidia' && !env.NVIDIA_API_KEY) { console.error('NVIDIA_API_KEY is missing. Get a free key at build.nvidia.com and put NVIDIA_API_KEY=... in the file .env'); process.exit(1); }
const free = isFree(provider), budget = new Budget(1, join(mkdtempSync(join(tmpdir(), 'try-')), 'spending.txt')), mind = new AiMind(connect(provider, model), { model, effort, atOnce: 4, budget, modelId: nameAt(provider, model), free });
const town = new Civilization({ seed: 7, size: 250 }); town.announce({ text: 'Shops must close at noon. Anyone caught selling later spends three days in jail.', paper: false, speech: false, notice: false });
const informed = town.residents.filter(p => p.heard.length).slice(0, count);
for (const [i, r] of (await Promise.allSettled(informed.map(p => mind.think({ id: p.id, name: p.name, persona: p.persona, now: town.describe(p) })))).entries()) {
  const p = informed[i]!; console.log(`\n${p.persona}\n→`, r.status === 'fulfilled' ? JSON.stringify(r.value, null, 2) : String(r.reason));
}
console.log(`\n${mind.calls} answers from ${model} through ${provider}, $${budget.used.toFixed(4)} in all. ${mind.cached} of ${mind.input} words of input came from the cache.`.replace('words', 'tokens'));
