import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { z } from 'zod';
import { adjudicationSchema, dmTurnSchema } from '@/game/campaign/dm-contract';
import type { Settings } from '@/game/campaign/state';
import { MODELS } from './pricing';
import {
  adjudicationTask,
  campaignContext,
  narrationTask,
  RECAP_TASK,
  SYSTEM_PROMPT,
} from './prompt';
import { DmError, type DmContext, type DungeonMaster, type Usage } from './types';

interface Options {
  apiKey: string;
  model: Settings['model'];
  /** Called after every request, including ones whose reply could not be used. */
  onUsage: (usage: Usage) => Promise<void>;
  /** Called before every request; throws DmError once the host's cap is reached. */
  checkBudget: () => Promise<void>;
  client?: Pick<Anthropic, 'beta'>;
}

type Effort = 'low' | 'medium';

/** Together these stay inside JOB_TIMEOUT_MS, so a retry never overlaps a live request. */
const TIMEOUT_MS: Record<Effort, number> = { low: 40_000, medium: 95_000 };

export function claudeDm(options: Options): DungeonMaster {
  const client = options.client ?? new Anthropic({ apiKey: options.apiKey, maxRetries: 0 });
  const model = MODELS[options.model].id;

  async function ask(
    ctx: DmContext,
    task: string,
    effort: Effort,
    maxTokens: number,
    schema?: z.ZodType,
  ): Promise<string> {
    await options.checkBudget();
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await client.beta.messages.create(
        {
          model,
          max_tokens: maxTokens,
          thinking: { type: 'adaptive' },
          output_config: { effort, ...(schema ? { format: betaZodOutputFormat(schema) } : {}) },
          system: [{ type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
          messages: [
            {
              role: 'user',
              content: [
                // The same context is sent twice a round (rolls, then story), so cache it.
                {
                  type: 'text',
                  text: campaignContext(ctx.state),
                  cache_control: { type: 'ephemeral' },
                },
                { type: 'text', text: task },
              ],
            },
          ],
          // If a safety check declines a scene, let another model try. Haiku has no fallback.
          ...(options.model === 'economy'
            ? {}
            : {
                betas: ['server-side-fallback-2026-07-01' as const],
                fallbacks: 'default' as const,
              }),
        },
        { timeout: TIMEOUT_MS[effort] },
      );
    } catch (error) {
      throw toDmError(error);
    }

    await options.onUsage({
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
    });

    if (response.stop_reason === 'refusal') {
      throw new DmError(
        'Claude declined to continue this scene. Try changing your actions, then retry.',
      );
    }
    if (response.stop_reason !== 'end_turn') {
      throw new DmError('The Dungeon Master lost the thread. Please retry.');
    }
    return response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('');
  }

  async function askFor<T>(
    ctx: DmContext,
    task: string,
    effort: Effort,
    maxTokens: number,
    schema: z.ZodType<T>,
  ): Promise<T> {
    const text = await ask(ctx, task, effort, maxTokens, schema);
    try {
      return schema.parse(JSON.parse(text));
    } catch {
      throw new DmError('The Dungeon Master’s reply was garbled. Please retry.');
    }
  }

  return {
    async adjudicate(ctx) {
      if (ctx.job.kind !== 'round') return { checks: [] };
      return askFor(ctx, adjudicationTask(ctx.state), 'low', 4_000, adjudicationSchema);
    },
    async narrate(ctx, checks) {
      return {
        turn: await askFor(ctx, narrationTask(ctx, checks), 'medium', 12_000, dmTurnSchema),
      };
    },
    async recap(ctx) {
      return ask(ctx, RECAP_TASK, 'low', 4_000);
    },
  };
}

/** Turn API failures into something the table can act on, most specific first. */
export function toDmError(error: unknown): DmError {
  if (error instanceof DmError) return error;
  if (error instanceof Anthropic.AuthenticationError) {
    return new DmError('The host’s Claude API key was not accepted. Check it in Settings.');
  }
  if (error instanceof Anthropic.PermissionDeniedError) {
    return new DmError('The host’s Claude API key is not allowed to use this model.');
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new DmError('Claude is rate limiting this key. Wait a minute, then retry.');
  }
  if (error instanceof Anthropic.BadRequestError) {
    const credit = /credit balance/i.test(error.message);
    return new DmError(
      credit
        ? 'The host’s Claude account is out of credit.'
        : 'Claude could not accept that request. Please retry.',
    );
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new DmError('Could not reach Claude in time. Please retry.');
  }
  if (error instanceof Anthropic.APIError) {
    return new DmError('Claude is having trouble right now. Please retry shortly.');
  }
  return new DmError('Something went wrong while telling the story. Please retry.');
}
