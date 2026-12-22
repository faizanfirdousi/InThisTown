import Anthropic from '@anthropic-ai/sdk';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DemoMind, MindStopped } from '@inthistown/civilization';
import type { Decision, Mind } from '@inthistown/civilization';
import { afterEach, describe, expect, it } from 'vitest';
import { Budget, BudgetSpent } from '../src/budget.ts';
import { AiMind } from '../src/ai.ts';
import type { Client } from '../src/ai.ts';
import { serve } from '../src/http.ts';
import { Keeper } from '../src/keeper.ts';
import { local } from '../src/local.ts';
import { nvidia } from '../src/nvidia.ts';
import { Store } from '../src/store.ts';
import { townView } from '../src/view.ts';

const folder = () => mkdtempSync(join(tmpdir(), 'town-')), town = { seed: 5, size: 30 }, decree = { text: 'Bread is free on Mondays.', paper: true, speech: false, notice: false };
const good: Decision = { thought: 'Hm.', feeling: 'calm', say: [], actions: [], day: { morning: 'home', afternoon: 'home', evening: 'home' }, plan: '', people: [], remember: '', importance: 1, passes_on: [], stance: 'none', ruler_private: 5, ruler_public: 5 };
const picture = (k: Keeper) => JSON.stringify([k.town.day, k.town.slot, k.town.events, k.town.people.map(p => ({ ...p, ties: [...p.ties] }))]);
const reply = (text: string, more: object = {}) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0 }, ...more });
const fake = (f: (body: { system: { text: string }[]; messages: { content: string }[] }, n: number) => unknown) => { let n = 0; return { messages: { create: async (b: never) => f(b, n++) } } as unknown as Client; };
const claude = (client: Client, limit = 100, atOnce = 4) => { const budget = new Budget(limit, join(folder(), 's.txt')); return { budget, mind: new AiMind(client, { model: 'claude-opus-5-6', effort: 'low', atOnce, budget }) }; };
const ask = { id: 1, name: 'A', persona: 'YOU ARE A', now: 'It is morning' };

describe('the town survives', () => {
  it('a restart, and a line cut off by a power failure', async () => {
    const dir = folder(), a = new Keeper(new Store(dir), new DemoMind(), town, 1);
    await a.moment(); await a.announce(decree); for (let i = 0; i < 5; i++) await a.moment();
    appendFileSync(join(dir, 'town.jsonl'), '{"type":"mind","deci');
    const b = new Keeper(new Store(dir), new DemoMind(), town, 1); expect(picture(b)).toBe(picture(a));
    await a.moment(); await b.moment().catch(() => {}); expect(picture(b)).toBe(picture(a));
  });
  it('a crash halfway through thinking, without paying for the same thoughts again', async () => {
    const dir = folder(); let calls = 0;
    const out: Mind = { think: async r => { if (++calls > 20) throw new MindStopped('gone'); return new DemoMind().think(r); }, write: r => new DemoMind().write(r), read: r => new DemoMind().read(r) };
    const a = new Keeper(new Store(dir), out, town, 1); await a.moment(); expect(a.status).toBe('stopped'); expect(a.town.slot).toBe(0);
    let again = 0; const b = new Keeper(new Store(dir), { think: async r => { again++; return new DemoMind().think(r); }, write: r => new DemoMind().write(r), read: r => new DemoMind().read(r) }, town, 1);
    await b.moment(); expect(again).toBe(10); expect(b.town.slot).toBe(1);
  });
  it('a town from an older version is put away, and a new one begins', () => {
    const dir = folder(); appendFileSync(join(dir, 'town.jsonl'), '{"type":"town","version":1,"config":{"seed":5,"size":30}}\n');
    expect(new Keeper(new Store(dir), new DemoMind(), town, 1).town.day).toBe(1); expect(readdirSync(dir).filter(f => /^town-.*jsonl$/.test(f)).length).toBe(1);
  });
  it('pausing in the middle of a moment, and a decree that doesn’t wait for slow thinkers', async () => {
    const slow: Mind = { think: async r => { await new Promise(f => setTimeout(f, 15)); return new DemoMind().think(r); }, write: r => new DemoMind().write(r), read: r => new DemoMind().read(r) }, k = new Keeper(new Store(folder()), slow, town, 1, 2);
    k.play(); await new Promise(f => setTimeout(f, 40)); const t0 = Date.now(); k.announce(decree); expect(Date.now() - t0).toBeLessThan(15); expect(k.town.laws.length).toBe(1);
    k.pause(); await new Promise(f => setTimeout(f, 60)); expect(k.status).toBe('paused'); expect(k.town.slot).toBe(0); const n = k.town.thoughts; expect(n).toBeGreaterThan(0); expect(n).toBeLessThan(30);
    await k.moment(); expect(k.town.slot).toBe(1); await k.close();
  });
  it('being replaced: the old town is put away, not deleted', async () => {
    const dir = folder(), k = new Keeper(new Store(dir), new DemoMind(), town, 1); await k.moment(); await k.replace({ seed: 9, size: 12 });
    expect(k.town.people.length).toBe(12); expect(readdirSync(dir).filter(f => /^town-.*jsonl$/.test(f)).length).toBe(1);
  });
});

describe('minds made by Claude', () => {
  it('send each person’s own character and knowledge, and count the cost', async () => {
    const seen: string[] = [], { mind, budget } = claude(fake(b => { seen.push(b.system[1]!.text + b.messages[0]!.content); return reply(JSON.stringify(good)); }));
    expect(await mind.think(ask)).toEqual(good); expect(seen).toEqual(['YOU ARE AIt is morning']); expect(budget.used).toBeCloseTo(0.004 + 0.01 + 0.0002, 8);
  });
  it('never go over the daily budget, even with many calls at once or after a restart', async () => {
    const file = join(folder(), 's.txt'), budget = new Budget(1, file), mind = new AiMind(fake(async () => { await new Promise(r => setTimeout(r, 1)); return reply(JSON.stringify(good), { usage: { input_tokens: 4000, output_tokens: 4000 } }); }), { model: 'claude-opus-5-6', effort: 'low', atOnce: 50, budget });
    const r = await Promise.allSettled(Array.from({ length: 200 }, () => mind.think(ask)));
    expect(budget.used).toBeLessThanOrEqual(1); expect(budget.used).toBeGreaterThan(0.5); expect(r.some(x => x.status === 'rejected' && x.reason instanceof BudgetSpent)).toBe(true);
    expect(new Budget(1, file).used).toBeCloseTo(budget.used, 6);
  });
  it('ask once more after an unusable answer, and never act on a wrong one', async () => {
    expect(await claude(fake((_, n) => n ? reply(JSON.stringify(good)) : reply('{"thought":"cut o', { stop_reason: 'max_tokens' }))).mind.think(ask)).toEqual(good);
    await expect(claude(fake(() => reply('{"thought":1}'))).mind.think(ask)).rejects.toThrow('No usable answer');
    await expect(claude(fake(() => reply('', { stop_reason: 'refusal' }))).mind.think(ask)).rejects.toThrow('declined');
  });
  it('stop the town with a clear reason when the setup is wrong', async () => {
    const bad = claude(fake(() => { throw new Anthropic.AuthenticationError(401, {}, 'no', new Headers()); })).mind;
    const k = new Keeper(new Store(folder()), bad, town, 1); await k.moment(); expect(k.status).toBe('stopped'); expect(k.message).toMatch(/credentials/); expect(k.town.slot).toBe(0);
  });
  it('take one refused request as bad luck, and a row of them as a broken setup', async () => {
    const no = () => { throw new Anthropic.BadRequestError(400, {}, 'schema', new Headers()); };
    expect(await claude(fake((_, n) => n ? reply(JSON.stringify(good)) : no())).mind.think(ask)).toEqual(good);
    const { mind } = claude(fake(no)); const r = await Promise.allSettled(Array.from({ length: 8 }, () => mind.think(ask))); expect(r.some(x => x.status === 'rejected' && x.reason instanceof MindStopped)).toBe(true);
  });
  it('run at most the allowed number at once, and send the first alone so the rest can use its cache', async () => {
    let now = 0, most = 0; const order: number[] = [];
    const { mind } = claude(fake(async () => { most = Math.max(most, ++now); order.push(now); await new Promise(r => setTimeout(r, 2)); now--; return reply(JSON.stringify(good)); }), 100, 6);
    await Promise.all(Array.from({ length: 40 }, () => mind.think(ask))); expect(most).toBe(6); expect(order.slice(0, 2)).toEqual([1, 1]);
  });
});

it('a model on this computer is asked the same way, for free, and its absence is explained', async () => {
  let asked = ''; const s = createServer((q, r) => { q.on('data', d => { asked += d; }); q.on('end', () => r.end(JSON.stringify({ message: { content: JSON.stringify(good) }, done_reason: 'stop', prompt_eval_count: 900, eval_count: 100 }))); }); await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  const make = (url: string) => new AiMind(local(url), { model: 'any', effort: 'low', atOnce: 2, budget: new Budget(0, join(folder(), 's.txt')), free: true }), url = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  expect(await make(url).think(ask)).toEqual(good); const b = JSON.parse(asked); expect(b.messages[0].content).toContain('YOU ARE A'); expect(b.messages[1].content).toBe('It is morning'); expect(b.format.properties.say.maxItems).toBe(1); s.close(); s.closeAllConnections();
  await expect(make('http://127.0.0.1:9').think(ask)).rejects.toThrow('Ollama can’t be reached');
});

it('NVIDIA: waits when told to slow down, keeps to the pace, reads the answer, and stops on a bad key', async () => {
  const seen: { at: number; auth?: string; body: string }[] = []; let status = 200;
  const s = createServer((q, r) => { let body = ''; q.on('data', d => { body += d; }); q.on('end', () => {
    seen.push({ at: Date.now(), auth: q.headers.authorization, body }); r.statusCode = seen.length === 1 ? 429 : status;
    r.end(JSON.stringify({ choices: [{ message: { content: '<think>{hm}</think>```json\n' + JSON.stringify(good) + '\n```' }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 100 } }));
  }); }); await new Promise<void>(r => s.listen(0, '127.0.0.1', r));
  const client = nvidia('secret', 1200, `http://127.0.0.1:${(s.address() as AddressInfo).port}`, 200), mind = new AiMind(client, { model: 'any', effort: 'low', atOnce: 8, budget: new Budget(0, join(folder(), 's.txt')), free: true });
  expect(await Promise.all([1, 2, 3, 4].map(() => mind.think(ask)))).toEqual([good, good, good, good]);
  expect(seen.length).toBe(5); expect(seen[1]!.at - seen[0]!.at).toBeGreaterThanOrEqual(190); expect(seen[4]!.at - seen[1]!.at).toBeGreaterThanOrEqual(120);
  expect(seen[0]!.auth).toBe('Bearer secret'); expect(JSON.parse(seen[0]!.body).messages[0].content).toContain('YOU ARE A');
  status = 401; await expect(mind.think(ask)).rejects.toThrow(MindStopped); s.close(); s.closeAllConnections();
});

describe('the server', () => {
  const open: (() => void)[] = []; afterEach(() => { for (const f of open.splice(0)) f(); });
  async function start(key: string | null) {
    const keeper = new Keeper(new Store(folder()), new DemoMind(), town, 1), s = serve({ keeper, site: folder(), key, ai: 'demo', budget: null }); await new Promise<void>(r => s.listen(0, '127.0.0.1', r)); open.push(() => { s.close(); s.closeAllConnections(); });
    const at = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; return { keeper, at, post: (path: string, body: unknown, headers: object = {}) => fetch(at + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers } }) };
  }
  it('lets anyone watch but only the ruler rule', async () => {
    const { at, post, keeper } = await start('a-long-enough-key!'), key = { Authorization: 'Bearer a-long-enough-key!' };
    expect((await fetch(at + '/api/town')).status).toBe(200); expect((await fetch(at + '/api/person/3')).status).toBe(200);
    for (const h of [{}, { Authorization: 'Bearer wrong' }]) expect((await post('/api/announce', decree, h)).status).toBe(401);
    expect(keeper.town.laws.length).toBe(0); expect((await post('/api/announce', decree, key)).status).toBe(200); expect(keeper.town.laws.length).toBe(1);
  });
  it('refuses nonsense', async () => {
    const { at, post, keeper } = await start(null);
    for (const b of ['{', {}, { ...decree, text: '' }, { ...decree, extra: 1 }, { ...decree, settings: { tax: 900 } }, { ...decree, text: 'x'.repeat(20_000) }]) expect((await post('/api/announce', b).catch(() => ({ status: 400 }))).status).toBe(400);
    expect((await post('/api/announce', decree, { 'Content-Type': 'text/plain' })).status).toBe(415); expect((await post('/api/control', { do: 'new', size: 5000 })).status).toBe(400);
    expect(keeper.town.laws.length).toBe(0); for (const p of ['/../../package.json', '/..%2f..%2fpackage.json', '/%2e%2e/x', '/api/person/999', '/nothing']) expect((await fetch(at + p)).status).toBe(404);
  });
  it('tells watchers when something changes', async () => {
    const { at, post } = await start(null), r = (await fetch(at + '/api/changes')).body!.getReader(); await r.read(); await post('/api/control', { do: 'moment' });
    expect(new TextDecoder().decode((await r.read()).value)).toMatch(/data: \d+/); await r.cancel();
  });
  it('shows how far a decree has travelled', async () => {
    const { keeper } = await start(null); await keeper.announce(decree); for (let i = 0; i < 4; i++) await keeper.moment();
    const v = townView(keeper, { ai: 'demo', budget: null }).laws[0]!; expect(Object.values(v.by).reduce((a, b) => a + b, 0) + v.unaware).toBe(keeper.town.residents.length); expect(v.by.paper).toBeGreaterThan(0);
    expect(readFileSync(new URL('../src/http.ts', import.meta.url), 'utf8')).toContain("frame-ancestors 'none'");
  });
});
