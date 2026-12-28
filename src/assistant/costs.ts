import type Anthropic from '@anthropic-ai/sdk';

export interface Tokens {
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
}

export const NO_TOKENS: Tokens = {
  inputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
};

export const tokensOf = (usage: Anthropic.Beta.BetaUsage): Tokens => ({
  inputTokens: usage.input_tokens,
  cacheReadTokens: usage.cache_read_input_tokens ?? 0,
  cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  outputTokens: usage.output_tokens,
});

/**
 * US dollars for a million tokens: input, cache read, cache write (5 minutes),
 * output. https://platform.claude.com/docs/en/about-claude/pricing, 2026-12-28.
 */
const PRICES: [model: string, ...prices: number[]][] = [
  ['claude-haiku-5-5', 0.1, 0.01, 0.125, 0.5],
  ['claude-sonnet-5-6', 2, 0.1, 2.5, 10],
  ['claude-sonnet-5-5', 2, 0.1, 2.5, 10],
  ['claude-opus-5-6', 4, 0.2, 5, 20],
  ['claude-opus-5-5', 4, 0.2, 5, 20],
  ['claude-opus-4-8', 5, 0.5, 6.25, 25],
];
/** Haiku 5.5 costs five times as much when the whole prompt is longer. */
const LONG_PROMPT = 100_000;

/**
 * What one request cost. It is worked out when it happens, so a later change of
 * the prices leaves the past as it was. Null: a model without a known price.
 */
export function costOf(model: string, tokens: Tokens): number | null {
  const row = PRICES.find(([name]) => model.startsWith(name));
  if (!row) return null;
  const [name, input, read, write, output] = row;
  const prompt =
    tokens.inputTokens + tokens.cacheReadTokens + tokens.cacheWriteTokens;
  const times = name === 'claude-haiku-5-5' && prompt > LONG_PROMPT ? 5 : 1;
  return (
    (times *
      (tokens.inputTokens * input +
        tokens.cacheReadTokens * read +
        tokens.cacheWriteTokens * write +
        tokens.outputTokens * output)) /
    1e6
  );
}
