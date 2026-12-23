import AnthropicAws from '@anthropic-ai/aws-sdk';
import { AnthropicBedrock } from '@anthropic-ai/bedrock-sdk';
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Answer, CLERK, Decision, MindStopped, Reading, Reflection, WORLD_RULES, Writing, readChildren, readFaiths } from '@inthistown/civilization';
import type { AskRequest, Mind, ThinkRequest, Vote, VoteRequest, WriteRequest } from '@inthistown/civilization';
import { z } from 'zod';
import type { ZodType } from 'zod';
import type { Budget } from './budget.ts';
import { converse } from './converse.ts';
import { local } from './local.ts';
import { nvidia } from './nvidia.ts';

/** Dollars per million tokens: input, output, cache read, cache write (5 minutes). Checked on 2026-12-22. */
export const PRICES: Record<string, readonly [number, number, number, number]> = {
  'claude-opus-5-6': [4, 20, 0.2, 5], 'claude-sonnet-5-6': [2, 10, 0.1, 2.5], 'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
  // Other models in Amazon Bedrock, eu-west-1, from the AWS price list. Nothing is cached for these.
  'openai.gpt-oss-120b-1:0': [0.18, 0.7, 0, 0], 'openai.gpt-oss-20b-1:0': [0.08, 0.35, 0, 0], 'qwen.qwen3-next-80b-a3b': [0.168, 1.44, 0, 0], 'google.gemma-3-27b-it': [0.27, 0.45, 0, 0],
  'zai.glm-4.7-flash': [0.08, 0.48, 0, 0], 'minimax.minimax-m2.5': [0.36, 1.44, 0, 0], 'mistral.ministral-3-14b-instruct': [0.23, 0.23, 0, 0], 'nvidia.nemotron-super-3-120b': [0.18, 0.78, 0, 0],
};
export const EFFORTS = ['low', 'medium', 'high'] as const;
export interface AiOptions { model: string; effort: typeof EFFORTS[number]; atOnce: number; budget: Budget; /** What this provider calls the model, if not the same. */ modelId?: string; /** Costs nothing, so there is no budget to keep. */ free?: boolean }
export type Client = Pick<Anthropic, 'messages'>;

export const PROVIDERS = ['local', 'nvidia', 'bedrock', 'aws', 'anthropic'] as const;
export type Provider = typeof PROVIDERS[number];
/** local: a model on this computer, through Ollama. nvidia: NVIDIA's free hosted models. bedrock: Claude and others inside Amazon Bedrock. aws: Claude Platform on AWS. The last two use the server's AWS sign-in and the AWS bill. */
export function connect(provider: Provider, model: string): Client {
  if (provider === 'local') return local(process.env.OLLAMA_URL || 'http://127.0.0.1:11434');
  if (provider === 'nvidia') return nvidia(process.env.NVIDIA_API_KEY ?? '', Number(process.env.NVIDIA_PER_MINUTE) || 36);
  if (provider === 'bedrock' && !model.startsWith('claude-')) return converse(process.env.AWS_REGION || 'eu-west-1');
  const options = { maxRetries: 5, timeout: 120_000 };
  if (provider === 'bedrock') return new AnthropicBedrock({ ...options, awsRegion: process.env.AWS_REGION || 'eu-west-1' }) as unknown as Client;
  return provider === 'aws' ? new AnthropicAws(options) as unknown as Client : new Anthropic(options);
}
export const isFree = (provider: string): boolean => provider === 'local' || provider === 'nvidia';
export const defaultModel = (provider: Provider): string => provider === 'local' ? 'qwen3.5:9b' : provider === 'nvidia' ? 'nvidia/nemotron-3.5-lightning-30b-a3b' : 'claude-opus-5-6';
export const nameAt = (provider: Provider, model: string): string => provider === 'bedrock' && model.startsWith('claude-') ? 'global.anthropic.' + model : model;

const MAX_TOKENS = 4000, WARM_MS = 4 * 60_000;
const decision = zodOutputFormat(Decision), writing = zodOutputFormat(Writing), reading = zodOutputFormat(Reading), answer = zodOutputFormat(Answer), reflection = zodOutputFormat(Reflection);
const ballot = (options: string[]) => z.object({ reason: z.string().describe('Why, in your own words, in one sentence'), choice: z.enum(options as [string, ...string[]]) });
/** For a choice that comes with words of its own: weigh it, choose, then say something that fits. */
const deed = (options: string[], say: string) => z.object({ weighing: z.string().describe('What speaks for and against it, for someone like you, in one sentence'), choice: z.enum(options as [string, ...string[]]), words: z.string().describe(say) });
type Format = ReturnType<typeof zodOutputFormat<ReturnType<typeof deed>>> | ReturnType<typeof zodOutputFormat<ReturnType<typeof ballot>>> | typeof decision | typeof writing | typeof reading | typeof answer | typeof reflection;

/** Every resident's mind is its own call to the AI, with only that person's character, memories and knowledge. */
export class AiMind implements Mind {
  calls = 0; refused = 0; cached = 0; input = 0;
  private client: Client; private o: AiOptions; private price: readonly [number, number, number, number];
  private rejected = 0; private trouble = ''; private running = 0; private queue: (() => void)[] = []; private warmAt = 0; private warming: Promise<unknown> | null = null;
  constructor(client: Client, options: AiOptions) {
    const price = options.free ? [0, 0, 0, 0] as const : PRICES[options.model]; if (!price) throw new Error(`No price is known for the model “${options.model}”, so the budget couldn’t be kept. Known: ${Object.keys(PRICES).join(', ')}`);
    this.client = client; this.o = options; this.price = price;
  }
  think(r: ThinkRequest): Promise<Decision> { return this.ask(r.persona, r.now, Decision, decision); }
  reflect(r: ThinkRequest): Promise<Reflection> { return this.ask(r.persona, r.now, Reflection, reflection); }
  write(r: WriteRequest): Promise<Writing> { return this.ask(r.persona, r.task, Writing, writing); }
  async read(rule: string): Promise<Reading> { const plain = readFaiths(rule) ?? readChildren(rule); if (plain) return { measures: plain };
    const r = await this.ask(CLERK, `The ruler’s new rule: “${rule}”\n\nWhat does it change in practice?`, Reading, reading); // a rule about where people may go isn't a ban on every other religion
    return /\b(religions?|faiths?)\b/i.test(rule) ? r : { measures: r.measures.filter(m => m.kind !== 'only_faith') }; }
  async vote(r: VoteRequest): Promise<Vote> {
    if (r.say) { const shape = deed(r.options, r.say), d = await this.ask(r.persona, `${r.now}\n\n${r.question}`, shape, zodOutputFormat(shape)); return { reason: d.words, choice: d.choice }; }
    const shape = ballot(r.options); return this.ask(r.persona, `${r.now}\n\n${r.question}`, shape, zodOutputFormat(shape));
  }
  /** Someone is waiting for this one, so it goes ahead of the queue. */
  answer(r: AskRequest): Promise<Answer> { return this.ask(r.persona, [r.now, ...r.before.map(b => `You were asked: “${b.question}”\nYou answered: “${b.answer}”`), `Now you are asked: “${r.question}”`].join('\n\n'), Answer, answer, true); }

  private async ask<T>(persona: string, message: string, shape: ZodType<T>, format: Format, first = false): Promise<T> {
    // The shared rules can be read from the cache only once one answer has begun, so the first call goes alone.
    if (Date.now() - this.warmAt > WARM_MS) {
      if (!this.warming) { const first = this.retry(persona, message, shape, format); this.warming = first.then(() => { this.warmAt = Date.now(); }, () => {}).finally(() => { this.warming = null; }); return first; }
      await this.warming;
    }
    return this.retry(persona, message, shape, format, first);
  }
  private async retry<T>(persona: string, message: string, shape: ZodType<T>, format: Format, first = false): Promise<T> {
    if (this.running >= this.o.atOnce) await new Promise<void>(go => { if (first) this.queue.unshift(go); else this.queue.push(go); }); else this.running++;
    try { return await this.once(persona, message, shape, format) ?? await this.once(persona, message, shape, format) ?? fail(`No usable answer after two tries${this.trouble && `: ${this.trouble}`}`); }
    finally { const next = this.queue.shift(); if (next) next(); else this.running--; }
  }

  /** One call. Null means the answer was unusable and may be asked for again. */
  private async once<T>(persona: string, message: string, shape: ZodType<T>, format: Format): Promise<T | null> {
    const [pi, po, pr, pw] = this.price, worst = ((WORLD_RULES.length + persona.length + message.length + 6000) / 2 * Math.max(pi, pw) + MAX_TOKENS * po) / 1e6;
    this.o.budget.hold(worst); let real = 0;
    try {
      const r = await this.client.messages.create({
        model: this.o.modelId ?? this.o.model, max_tokens: MAX_TOKENS, output_config: { effort: this.o.effort, format },
        system: [{ type: 'text', text: WORLD_RULES, cache_control: { type: 'ephemeral' } }, { type: 'text', text: persona }],
        messages: [{ role: 'user', content: message }],
      });
      const u = r.usage, hit = u.cache_read_input_tokens ?? 0, made = u.cache_creation_input_tokens ?? 0;
      real = (u.input_tokens * pi + u.output_tokens * po + hit * pr + made * pw) / 1e6;
      this.calls++; this.rejected = 0; this.trouble = ''; this.cached += hit; this.input += u.input_tokens + hit + made; this.warmAt = Date.now();
      if (r.stop_reason === 'refusal') { this.refused++; throw new Error('The AI declined to answer for this person'); }
      if (r.stop_reason !== 'end_turn') return null;
      const text = r.content.findLast(b => b.type === 'text')?.text ?? '';
      let json: unknown; try { json = JSON.parse(text); } catch { return null; }
      const parsed = shape.safeParse(json); return parsed.success ? parsed.data : null;
    } catch (e) {
      // These won't get better by trying again. Someone has to fix the setup, so the town stops and says why.
      if (e instanceof Anthropic.APIConnectionError) throw e;
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) throw new MindStopped('The AI service rejected the server’s sign-in. Check its credentials.');
      if (e instanceof Anthropic.NotFoundError) throw new MindStopped(`The model ${this.o.model} isn’t available to this account.`);
      // One refused request can be bad luck (Bedrock reports an answer in the wrong shape this way). Many in a row are a setup problem.
      if (e instanceof Anthropic.BadRequestError) { if (++this.rejected >= 5) throw new MindStopped('The AI service refuses the requests: ' + e.message.slice(0, 300)); this.trouble = e.message.slice(0, 200); return null; }
      if (e instanceof Anthropic.RateLimitError && JSON.stringify(e.error ?? '').includes('enforced_spend_limit_reached')) throw new MindStopped('The AI account has reached its monthly spending limit.');
      if (e instanceof Error && /credential|apiKey|authentication method/i.test(e.message) && !(e instanceof Anthropic.APIError)) throw new MindStopped('The server has no AI credentials yet.');
      throw e;
    } finally { this.o.budget.settle(worst, real); }
  }
}
function fail(message: string): never { throw new Error(message); }
