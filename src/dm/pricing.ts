import type { Settings } from '@/game/campaign/state';
import type { Usage } from './types';

export const MODELS = {
  best: {
    id: 'claude-opus-5-6',
    label: 'Best',
    blurb: 'Richest storytelling. Roughly $3 to $5 for an evening.',
  },
  balanced: {
    id: 'claude-sonnet-5-6',
    label: 'Balanced',
    blurb: 'Strong storytelling at about half the price.',
  },
  economy: {
    id: 'claude-haiku-5-5',
    label: 'Economy',
    blurb: 'Quick and simple. Usually well under a dollar.',
  },
} as const satisfies Record<Settings['model'], { id: string; label: string; blurb: string }>;

interface Price {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** US dollars per million tokens, which is the same as micro-dollars per token. */
const PRICES: Record<string, Price> = {
  'claude-opus-5-6': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-6': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
/** Used for a model we have no price for, such as a fallback. Deliberately on the high side. */
const UNKNOWN: Price = { input: 5, output: 25, cacheRead: 0.5, cacheWrite: 6.25 };

/** Cost in millionths of a dollar, rounded up. */
export function costMicros(usage: Usage): number {
  const p = PRICES[usage.model] ?? UNKNOWN;
  return Math.ceil(
    usage.inputTokens * p.input +
      usage.outputTokens * p.output +
      usage.cacheReadTokens * p.cacheRead +
      usage.cacheWriteTokens * p.cacheWrite,
  );
}
