import Anthropic from '@anthropic-ai/sdk';
import { MindStopped } from '@inthistown/civilization';
import type { Client } from './ai.ts';

/** Small models ramble, so lists are kept short while the answer is being written. */
function short(schema: unknown, name = ''): unknown {
  if (Array.isArray(schema)) return schema.map(s => short(s)); if (!schema || typeof schema !== 'object') return schema;
  const o = Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, short(v, k)])); return o.type === 'array' ? { ...o, maxItems: name === 'measures' ? 4 : name === 'steps' ? 3 : 1 } : o;
}

/** A model on this computer, through Ollama: free, private, and as good as the computer allows.
    Ollama holds the answer to the schema's shape. The caller still checks it. */
export function local(url: string): Client {
  const none = new Headers();
  const create = async (b: { model: string; max_tokens: number; system: { text: string }[]; messages: { content: string }[]; output_config: { format: { schema: unknown } } }) => {
    const schema = short(b.output_config.format.schema); let r: Response;
    try {
      r = await fetch(new URL('/api/chat', url), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(180_000), body: JSON.stringify({
        model: b.model, stream: false, think: false, format: schema, keep_alive: '30m', options: { num_ctx: 8192, num_predict: 600 },
        // What is the same for everyone comes first, so the model reads it once and remembers it.
        messages: [{ role: 'system', content: [b.system[0]!.text, `Answer as JSON that fits this schema:\n${JSON.stringify(schema)}`, ...b.system.slice(1).map(s => s.text)].join('\n\n') }, { role: 'user', content: b.messages[0]!.content }],
      }) });
    } catch (e) { throw new Anthropic.APIConnectionError({ message: 'Ollama can’t be reached at ' + url, cause: e as Error }); }
    if (r.status === 404) throw new MindStopped(`Ollama doesn’t have the model ${b.model}. Run “ollama pull ${b.model}”, then press Play.`);
    const j = await r.json().catch(() => ({})) as { error?: string; message?: { content?: string }; done_reason?: string; prompt_eval_count?: number; eval_count?: number };
    if (r.status === 400) throw new Anthropic.BadRequestError(400, { message: j.error }, j.error, none);
    if (!r.ok) throw new Error('Ollama: ' + (j.error ?? r.status));
    return { stop_reason: j.done_reason === 'length' ? 'max_tokens' : 'end_turn', content: [{ type: 'text', text: j.message?.content ?? '' }], usage: { input_tokens: j.prompt_eval_count ?? 0, output_tokens: j.eval_count ?? 0 } };
  };
  return { messages: { create } } as unknown as Client;
}
