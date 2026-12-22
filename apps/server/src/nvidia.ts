import Anthropic from '@anthropic-ai/sdk';
import { MindStopped } from '@inthistown/civilization';
import type { Client } from './ai.ts';

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** NVIDIA's hosted models (build.nvidia.com), free for trying out but limited per minute. So calls are spaced out evenly,
    and when NVIDIA still says "too many", everyone waits. The answer's shape is asked for in words. The caller checks it. */
export function nvidia(key: string, perMinute: number, url = 'https://integrate.api.nvidia.com/v1/chat/completions', pause = 15_000): Client {
  const none = new Headers(), gap = 60_000 / perMinute; let next = 0;
  const turn = async () => { for (;;) { const now = Date.now(); if (now >= next) { next = now + gap; return; } await wait(next - now); } };
  const create = async (b: { model: string; max_tokens: number; system: { text: string }[]; messages: { content: string }[]; output_config: { format: { schema: unknown } } }) => {
    const body = JSON.stringify({
      model: b.model, max_tokens: b.max_tokens, stream: false, chat_template_kwargs: { enable_thinking: false },
      messages: [
        { role: 'system', content: [b.system[0]!.text, `Answer with one JSON object and nothing else: no introduction, no code fence. Fill in every field. It must fit this JSON Schema:\n${JSON.stringify(b.output_config.format.schema)}`, ...b.system.slice(1).map(s => s.text)].join('\n\n') },
        { role: 'user', content: b.messages[0]!.content },
      ],
    });
    for (let tries = 1; ; tries++) {
      await turn(); let r: Response, raw: string;
      try { r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body, signal: AbortSignal.timeout(120_000) }); raw = await r.text(); }
      catch (e) { if (tries < 3) continue; throw new Anthropic.APIConnectionError({ message: 'NVIDIA can’t be reached', cause: e as Error }); }
      if ((r.status === 429 || r.status >= 500) && tries < 6) { if (r.status === 429) next = Math.max(next, Date.now() + pause * tries); else await wait(pause / 5); continue; }
      const why = raw.slice(0, 300);
      if (r.status === 401 || r.status === 403) throw new Anthropic.PermissionDeniedError(403, { message: why }, why, none);
      if (r.status === 402) throw new MindStopped('The free NVIDIA allowance is used up.');
      if (r.status === 404 || r.status === 410) throw new Anthropic.NotFoundError(404, { message: why }, why, none);
      if (r.status === 400 || r.status === 422) throw new Anthropic.BadRequestError(400, { message: why }, why, none);
      if (!r.ok) throw new Error(`NVIDIA answered ${r.status}: ${why}`);
      const j = JSON.parse(raw) as { choices?: { message?: { content?: string | null }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      const c = j.choices?.[0], text = (c?.message?.content ?? '').split('</think>').at(-1)!;
      return {
        stop_reason: c?.finish_reason === 'length' ? 'max_tokens' : c?.finish_reason === 'content_filter' ? 'refusal' : 'end_turn',
        content: [{ type: 'text', text: text.slice(Math.max(0, text.indexOf('{')), text.lastIndexOf('}') + 1) }],
        usage: { input_tokens: j.usage?.prompt_tokens ?? 0, output_tokens: j.usage?.completion_tokens ?? 0 },
      };
    }
  };
  return { messages: { create } } as unknown as Client;
}
