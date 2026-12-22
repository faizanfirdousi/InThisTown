import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import Anthropic from '@anthropic-ai/sdk';
import type { Client } from './ai.ts';

/** Any other model in Amazon Bedrock, spoken to through the same small interface as Claude. These models aren't held to
    the answer's shape by the service, so they are shown it, and the caller checks every answer before it counts. */
export function converse(region: string): Client {
  const aws = new BedrockRuntimeClient({ region, maxAttempts: 6, retryMode: 'adaptive' });
  const create = async (b: { model: string; max_tokens: number; system: { text: string }[]; messages: { content: string }[]; output_config: { format: { schema: unknown } } }) => {
    const shape = `Answer with one JSON object and nothing else: no introduction, no code fence. Fill in every field. It must fit this JSON Schema:\n${JSON.stringify(b.output_config.format.schema)}`;
    try {
      const r = await aws.send(new ConverseCommand({
        modelId: b.model, inferenceConfig: { maxTokens: b.max_tokens },
        system: [{ text: b.system.map(s => s.text).join('\n\n') }], messages: [{ role: 'user', content: [{ text: b.messages[0]!.content + '\n\n' + shape }] }],
      }), { abortSignal: AbortSignal.timeout(90_000) });
      const text = (r.output?.message?.content ?? []).map(c => c.text ?? '').join(''), stop = r.stopReason;
      return {
        stop_reason: stop === 'end_turn' || stop === 'stop_sequence' ? 'end_turn' : stop === 'guardrail_intervened' || stop === 'content_filtered' ? 'refusal' : 'max_tokens',
        content: [{ type: 'text', text: text.slice(Math.max(0, text.indexOf('{')), text.lastIndexOf('}') + 1) }],
        usage: { input_tokens: r.usage?.inputTokens ?? 0, output_tokens: r.usage?.outputTokens ?? 0 },
      };
    } catch (e) {
      const { name, message } = e as Error, none = new Headers();
      if (name === 'AccessDeniedException' || name === 'UnrecognizedClientException' || name === 'ExpiredTokenException') throw new Anthropic.PermissionDeniedError(403, { message }, message, none);
      if (name === 'ResourceNotFoundException') throw new Anthropic.NotFoundError(404, { message }, message, none);
      if (name === 'ValidationException') throw new Anthropic.BadRequestError(400, { message }, message, none);
      if (name === 'CredentialsProviderError') throw new Anthropic.AuthenticationError(401, { message }, message, none);
      throw e;
    }
  };
  return { messages: { create } } as unknown as Client;
}
