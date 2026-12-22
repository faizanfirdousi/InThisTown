import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { z } from 'zod';
import type { Keeper } from './keeper.ts';
import { personView, townView } from './view.ts';

/* Keep in step with apps/web/vite.config.ts. */
export const SECURITY = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
};
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const Announce = z.strictObject({
  text: z.string().trim().min(3).max(1000), paper: z.boolean(), speech: z.boolean(), notice: z.boolean(),
  repeals: z.string().regex(/^L\d{1,4}$/).optional(),
  settings: z.strictObject({ tax: z.number().min(0).max(90), benefit: z.number().min(0).max(20), freeFood: z.boolean(), freePress: z.boolean() }).partial().optional(),
});
const Control = z.discriminatedUnion('do', [z.strictObject({ do: z.enum(['play', 'pause', 'moment', 'check']) }), z.strictObject({ do: z.literal('new'), size: z.number().int().min(10).max(300) })]);
const MAX_WATCHERS = 1000;

export interface ServerOptions { keeper: Keeper; site: string; key: string | null; ai: string; budget: { used: number; limit: number } | null }

export function serve(o: ServerOptions): Server {
  const { keeper } = o, watchers = new Set<ServerResponse>(); let cache = { tag: '', body: Buffer.alloc(0) }, last = 0, pending = false;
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
    if (!allowed(q)) return json(r, 401, { error: 'That ruler’s key isn’t right.' });
    // A page on another site can't send JSON here without the browser asking first, and the answer to that is no.
    if (!q.headers['content-type']?.startsWith('application/json')) return json(r, 415, { error: 'Send JSON.' });
    let input: unknown; try { input = await body(q); } catch { return json(r, 400, { error: 'That request couldn’t be read.' }); }
    if (path === '/api/announce') {
      const a = Announce.safeParse(input); if (!a.success) return json(r, 400, { error: 'Write the decision in 3 to 1,000 characters.' });
      if (a.data.repeals && !keeper.town.laws.some(l => l.id === a.data.repeals && l.ended === null && !l.repeals)) return json(r, 409, { error: 'That rule isn’t in force any more.' });
      keeper.announce(a.data); keeper.play(); // a decision is something to watch
    } else {
      const c = Control.safeParse(input); if (!c.success) return json(r, 400, { error: 'A town has 10 to 300 people.' });
      if (c.data.do === 'play') keeper.play(); else if (c.data.do === 'pause') keeper.pause(); else if (c.data.do === 'moment') void keeper.moment().catch(() => {});
      else if (c.data.do === 'new') await keeper.replace({ seed: Math.floor(Math.random() * 1e6), size: c.data.size, ...(keeper.town.config.focus ? { focus: keeper.town.config.focus } : {}) });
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
      let path: string; try { path = decodeURIComponent(new URL(q.url ?? '/', 'http://x').pathname); } catch { return json(r, 400, { error: 'Bad address' }); }
      if (path === '/healthz') { r.writeHead(200, { 'Content-Type': 'text/plain' }); return void r.end('ok\n'); }
      if (path === '/api/announce' || path === '/api/control') return q.method === 'POST' ? change(q, r, path) : json(r, 405, { error: 'Use POST.' });
      if (q.method !== 'GET' && q.method !== 'HEAD') return json(r, 405, { error: 'Not allowed' });
      if (path === '/api/town') { // built once per change, however many people are watching
        const tag = String(keeper.version);
        if (cache.tag !== tag) cache = { tag, body: gzipSync(JSON.stringify({ ...townView(keeper, { ai: o.ai, budget: o.budget && { used: o.budget.used, limit: o.budget.limit } }), open: key === null })) };
        r.writeHead(200, { ...SECURITY, 'Content-Type': 'application/json', 'Content-Encoding': 'gzip', 'Cache-Control': 'no-store' }); return void r.end(cache.body);
      }
      const person = /^\/api\/person\/(\d{1,3})$/.exec(path);
      if (person) { const p = personView(keeper.town, Number(person[1])); return p ? json(r, 200, p) : json(r, 404, { error: 'Nobody by that number' }); }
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
