import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { z } from 'zod';
import type { Keeper } from './keeper.ts';
import { eventView, personView, townView } from './view.ts';
import { BudgetSpent } from './budget.ts';
import { MindStopped, OFFICES, Reading, Reform, inForce } from '@inthistown/civilization';

/* Keep in step with apps/web/vite.config.ts. */
export const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
};
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const Announce = z.strictObject({
  text: z.string().trim().min(3).max(1000), paper: z.boolean(), speech: z.boolean(), notice: z.boolean(),
  repeals: z.string().regex(/^L\d{1,4}$/).optional(),
  form: Reform.optional(), reading: Reading.optional(),
  settings: z.strictObject({ tax: z.number().min(0).max(90), benefit: z.number().min(0).max(20), freeFood: z.boolean(), freePress: z.boolean() }).partial().optional(),
});
const Control = z.discriminatedUnion('do', [z.strictObject({ do: z.enum(['play', 'pause', 'moment', 'check']) }), z.strictObject({ do: z.literal('fast'), days: z.number().int().min(1).max(30) }), z.strictObject({ do: z.literal('new'), size: z.number().int().min(10).max(300) })]);
const Ask = z.strictObject({ id: z.number().int().min(0).nullable(), question: z.string().trim().min(2).max(400), before: z.array(z.strictObject({ question: z.string().max(400), answer: z.string().max(1500) })).max(4), all: z.boolean().optional() });
const number = z.number().int().min(1).max(99_999), person = z.number().int().min(0).max(9999), Rule = z.discriminatedUnion('type', [z.strictObject({ type: z.literal('appoint'), office: z.enum(OFFICES), id: person, out: person.or(z.literal(-1)) }), z.strictObject({ type: z.literal('jail'), id: person, days: z.number().int().min(0).max(60) }), z.strictObject({ type: z.literal('overrule'), law: z.string().regex(/^L\d{1,4}$/) }),
  z.strictObject({ type: z.literal('check'), case: number, id: person }), z.strictObject({ type: z.literal('fine'), case: number, id: person, amount: z.number().int().min(1).max(200) }), z.strictObject({ type: z.literal('reply'), petition: number, yes: z.boolean() }), z.strictObject({ type: z.enum(['again', 'pardon', 'leave']), case: number })]);
const Draft = z.strictObject({ text: z.string().trim().min(3).max(1000), form: Reform.optional() });
const townId = z.string().regex(/^(main|t\d{1,4})$/), Towns = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('copy'), name: z.string().trim().min(1).max(60), to: z.discriminatedUnion('at', [z.strictObject({ at: z.literal('now') }), z.strictObject({ at: z.literal('law'), law: z.string().regex(/^L\d{1,4}$/) }), z.strictObject({ at: z.literal('day'), day: z.number().int().min(1).max(99_999) })]) }),
  z.strictObject({ do: z.enum(['open', 'catchup']), id: townId })]);
const POSTS = ['/api/announce', '/api/control', '/api/ask', '/api/ruling', '/api/towns', '/api/preview'];
const MAX_WATCHERS = 1000;

export interface ServerOptions { keeper: Keeper; site: string; key: string | null; ai: string; budget: { used: number; limit: number } | null }

export function serve(o: ServerOptions): Server {
  const { keeper } = o, watchers = new Set<ServerResponse>(); const cache = { true: { tag: '', body: Buffer.alloc(0) }, false: { tag: '', body: Buffer.alloc(0) } }; let last = 0, pending = false;
  const digest = (s: string) => createHash('sha256').update(s).digest(), key = o.key === null ? null : digest(o.key);
  const allowed = (q: IncomingMessage) => key === null || timingSafeEqual(digest((q.headers.authorization ?? '').replace(/^Bearer /, '')), key);
  const json = (r: ServerResponse, code: number, value: unknown) => { r.writeHead(code, { ...SECURITY, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); r.end(JSON.stringify(value)); };
  const tell = () => { last = Date.now(); pending = false; for (const w of watchers) w.write(`data: ${keeper.version}\n\n`); };
  keeper.listen(() => { if (!pending) { pending = true; setTimeout(tell, Math.max(0, 300 - (Date.now() - last))).unref(); } });
  setInterval(() => { for (const w of watchers) w.write(':\n\n'); }, 20_000).unref(); // keeps proxies from closing a quiet line

  async function body(q: IncomingMessage): Promise<unknown> {
    let size = 0; const parts: Buffer[] = [];
    for await (const c of q) { size += (c as Buffer).length; if (size > 10_000) throw new RangeError('too long'); parts.push(c as Buffer); }
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  }

  async function change(q: IncomingMessage, r: ServerResponse, path: string): Promise<void> {
    if (!allowed(q)) return json(r, 401, { error: 'That password is wrong.' });
    // A page on another site can't send JSON here without the browser asking first, and the answer to that is no.
    if (!q.headers['content-type']?.startsWith('application/json')) return json(r, 415, { error: 'Send JSON.' });
    let input: unknown; try { input = await body(q); } catch { return json(r, 400, { error: 'That didn’t work. Try again.' }); }
    if (path === '/api/ask') {
      const a = Ask.safeParse(input); if (!a.success) return json(r, 400, { error: 'Ask in 2 to 400 characters.' });
      if (keeper.asking) return json(r, 429, { error: 'Someone is still answering. Ask again in a moment.' });
      try { return json(r, 200, await keeper.ask(a.data.id, a.data.question, a.data.before, a.data.all)); }
      catch (e) { if (e instanceof RangeError) return json(r, 404, { error: 'They are no longer in Bellmere.' }); if (!(e instanceof MindStopped || e instanceof BudgetSpent)) console.error(e); return json(r, 503, { error: e instanceof MindStopped || e instanceof BudgetSpent ? e.message : 'No answer came back. Ask again.' }); }
    }
    if (path === '/api/preview') {
      const a = Draft.safeParse(input); if (!a.success) return json(r, 400, { error: 'Write the rule in 3 to 1,000 characters.' });
      if (keeper.previewing) return json(r, 429, { error: 'The town hall is still reading your last text. Try again in a moment.' });
      try { return json(r, 200, await keeper.preview(a.data.text, a.data.form)); } catch (e) { if (!(e instanceof MindStopped || e instanceof BudgetSpent)) console.error(e); return json(r, 503, { error: e instanceof MindStopped || e instanceof BudgetSpent ? e.message : 'The town hall didn’t understand it. Try again, or tell the town anyway.' }); }
    }
    if (path === '/api/announce') {
      const a = Announce.safeParse(input); if (!a.success) return json(r, 400, { error: 'Write the rule in 3 to 1,000 characters.' });
      if (a.data.repeals && !keeper.town.laws.some(l => l.id === a.data.repeals && inForce(l) && !l.repeals)) return json(r, 409, { error: 'That rule is already removed.' });
      keeper.announce(a.data); keeper.play(); // a decision is something to watch
    } else if (path === '/api/ruling') {
      const a = Rule.safeParse(input); if (!a.success) return json(r, 400, { error: 'That can’t be done.' });
      const no = keeper.rule(a.data); if (no) return json(r, 409, { error: no }); keeper.play();
    } else if (path === '/api/towns') {
      const a = Towns.safeParse(input); if (!a.success) return json(r, 400, { error: 'Give the copy a name of up to 60 characters.' });
      const no = a.data.do === 'copy' ? await keeper.copy(a.data.to, a.data.name) : a.data.do === 'open' ? await keeper.open(a.data.id) : keeper.catchUp(a.data.id); if (no) return json(r, 409, { error: no });
    } else {
      const c = Control.safeParse(input); if (!c.success) return json(r, 400, { error: 'That can’t be done. A town has 10 to 300 people, and fast forward takes 1 to 30 days.' });
      if (c.data.do === 'play') keeper.play(); else if (c.data.do === 'pause') keeper.pause(); else if (c.data.do === 'moment') void keeper.moment().catch(() => {});
      else if (c.data.do === 'fast') void keeper.fast(c.data.days); else if (c.data.do === 'new') await keeper.replace({ seed: Math.floor(Math.random() * 1e6), size: c.data.size, families: true, births: true, ...(keeper.town.config.focus ? { focus: keeper.town.config.focus } : {}) });
    }
    json(r, 200, { ok: true });
  }

  async function file(r: ServerResponse, path: string): Promise<void> {
    const full = resolve(o.site, '.' + (path === '/' ? '/index.html' : path));
    if (full !== o.site && !full.startsWith(o.site + sep)) return json(r, 404, { error: 'Not found' });
    try { const data = await readFile(full); r.writeHead(200, { ...SECURITY, 'Content-Type': TYPES[extname(full)] ?? 'application/octet-stream', 'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); r.end(data); }
    catch { json(r, 404, { error: 'Not found' }); }
  }

  return createServer((q, r) => {
    const run = async () => {
      let path: string, all: boolean; try { const u = new URL(q.url ?? '/', 'http://x'); path = decodeURIComponent(u.pathname); all = u.searchParams.get('all') === '1'; } catch { return json(r, 400, { error: 'Bad address' }); }
      if (path === '/healthz') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return void r.end('ok\n'); }
      if (POSTS.includes(path)) return q.method === 'POST' ? change(q, r, path) : json(r, 405, { error: 'Use POST.' });
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(r, 405, { error: 'Not allowed' });
      if (path === '/api/town') { // built once per change, however many people are watching
        const tag = String(keeper.version), kept = cache[all ? 'true' : 'false'];
        if (kept.tag !== tag) { kept.tag = tag; kept.body = gzipSync(JSON.stringify({ ...townView(keeper, { ai: o.ai, budget: o.budget && { used: o.budget.used, limit: o.budget.limit } }, all), open: key === null })); }
        r.writeHead(200, { ...SECURITY, 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' }); return void r.end(kept.body);
      }
      const someone = /^\/api\/person\/(\d{1,4})$/.exec(path);
      if (someone) { const p = personView(keeper.town, Number(someone[1]), all); return p ? json(r, 200, p) : json(r, 404, { error: 'Nobody by that number' }); }
      const event = /^\/api\/event\/(\d{1,7})$/.exec(path);
      if (event) { const e = eventView(keeper.town, Number(event[1]), all); return e ? json(r, 200, e) : json(r, 404, { error: 'That didn’t happen here.' }); }
      const pair = /^\/api\/compare\/(main|t\d{1,4})(?:\/(\d{1,4}))?$/.exec(path);
      if (pair) { const x = pair[2] === undefined ? keeper.compare(pair[1]!, all) : keeper.lives(pair[1]!, Number(pair[2]), all); return x ? json(r, 200, x) : json(r, 404, { error: 'These two towns can’t be compared.' }); }
      if (path === '/api/changes') {
        if (watchers.size >= MAX_WATCHERS) return json(r, 503, { error: 'Too many people are watching. Try again soon.' });
        r.writeHead(200, { ...SECURITY, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' }); r.write(`data: ${keeper.version}\n\n`);
        watchers.add(r); q.on('close', () => watchers.delete(r)); return;
      }
      if (path.startsWith('/api/')) return json(r, 404, { error: 'Not found' });
      return file(r, path);
    };
    run().catch(e => { console.error(e); if (!r.headersSent) json(r, 500, { error: 'Something went wrong in the server.' }); else r.end(); });
  });
}
