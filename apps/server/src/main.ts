import { resolve } from 'node:path';
import { DemoMind } from '@inthistown/civilization';
import { Budget } from './budget.ts';
import { AiMind, EFFORTS, PROVIDERS, connect, defaultModel, isFree, nameAt } from './ai.ts';
import { serve } from './http.ts';
import { Keeper } from './keeper.ts';
import { Store } from './store.ts';

const env = process.env, stop = (why: string): never => { console.error(why); process.exit(1); };
const number = (name: string, fallback: number, min: number, max: number) => { const n = env[name] ? Number(env[name]) : fallback; return n >= min && n <= max ? n : stop(`${name} must be from ${min} to ${max}`); };
const one = <T extends string>(name: string, options: readonly T[], fallback: T): T => { const v = (env[name] || fallback) as T; return options.includes(v) ? v : stop(`${name} must be one of: ${options.join(', ')}`); };

const provider = one('AI_PROVIDER', [...PROVIDERS, 'demo'] as const, 'local'), model = env.AI_MODEL || (provider === 'demo' ? '' : defaultModel(provider)), host = env.HOST || '127.0.0.1', port = number('PORT', 8787, 0, 65535), key = env.RULER_KEY || null;
if (key === null && !['127.0.0.1', '::1', 'localhost'].includes(host)) stop('Set RULER_KEY before opening the town to a network. Without it, anyone could rule and spend your AI budget.');
if (provider === 'nvidia' && !env.NVIDIA_API_KEY) stop('NVIDIA_API_KEY is missing. Get a free key at build.nvidia.com and put NVIDIA_API_KEY=... in the file .env');
if (key !== null && key.length < 16) stop('RULER_KEY must have at least 16 characters');

const store = new Store(resolve(env.DATA_DIR || 'data')), budget = new Budget(number('AI_DAILY_BUDGET_USD', 10, 0, 10_000), resolve(store.dir, 'spending.txt'));
const atOnce = number('AI_AT_ONCE', provider === 'local' ? 2 : 16, 1, 100), focus = number('MINDS_PER_MOMENT', provider === 'local' || provider === 'demo' ? 12 : 0, 0, 300);
const mind = provider === 'demo' ? new DemoMind() : new AiMind(connect(provider, model), { model, effort: one('AI_EFFORT', EFFORTS, 'low'), atOnce, budget, modelId: nameAt(provider, model), free: isFree(provider) });
const keeper = new Keeper(store, mind, { seed: number('TOWN_SEED', 7, 0, 1e9), size: number('TOWN_SIZE', 60, 10, 300), families: true, births: true, ...(focus ? { focus } : {}) }, number('SECONDS_BETWEEN_MOMENTS', provider === 'local' ? 2 : 10, 1, 86_400), atOnce);
const server = serve({ keeper, site: resolve(import.meta.dirname, '../../web/dist'), key, ai: provider === 'demo' ? 'demo' : model, budget: provider === 'demo' || isFree(provider) ? null : budget });
server.listen(port, host, () => console.log(`Bellmere is at http://${host}:${port} with ${keeper.town.config.size} residents. Minds: ${provider === 'demo' ? 'DEMO, not AI' : provider === 'local' ? `${model} on this computer` : isFree(provider) ? `${model}, free through ${provider}` : `${model} through ${provider}, at most $${budget.limit} a day`}.`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { server.close(); server.closeAllConnections(); setTimeout(() => process.exit(0), 20_000).unref(); void keeper.close().then(() => process.exit(0)); });
