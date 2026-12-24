export interface LlmModelPricing {
  id: string;
  provider: 'OpenAI' | 'Anthropic' | 'Google' | 'DeepSeek';
  name: string;
  tier: 'Frontier' | 'Reasoning' | 'Budget';
  contextWindow: number;
  inputPerMillionUsd: number;
  cachedInputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export const LLM_PRICING_UPDATED_AT = '2026-12-24';

export const LLM_PRICING_CATALOG: LlmModelPricing[] = [
  {
    id: 'gpt-4.1',
    provider: 'OpenAI',
    name: 'GPT-4.1',
    tier: 'Frontier',
    contextWindow: 1_047_576,
    inputPerMillionUsd: 2.0,
    cachedInputPerMillionUsd: 0.5,
    outputPerMillionUsd: 8.0,
  },
  {
    id: 'gpt-4.1-mini',
    provider: 'OpenAI',
    name: 'GPT-4.1 mini',
    tier: 'Budget',
    contextWindow: 1_047_576,
    inputPerMillionUsd: 0.4,
    cachedInputPerMillionUsd: 0.1,
    outputPerMillionUsd: 1.6,
  },
  {
    id: 'o3',
    provider: 'OpenAI',
    name: 'o3',
    tier: 'Reasoning',
    contextWindow: 200_000,
    inputPerMillionUsd: 2.0,
    cachedInputPerMillionUsd: 0.5,
    outputPerMillionUsd: 8.0,
  },
  {
    id: 'claude-sonnet-4',
    provider: 'Anthropic',
    name: 'Claude Sonnet 4',
    tier: 'Frontier',
    contextWindow: 200_000,
    inputPerMillionUsd: 3.0,
    cachedInputPerMillionUsd: 0.3,
    outputPerMillionUsd: 15.0,
  },
  {
    id: 'claude-3-5-haiku',
    provider: 'Anthropic',
    name: 'Claude Haiku 3.5',
    tier: 'Budget',
    contextWindow: 200_000,
    inputPerMillionUsd: 0.8,
    cachedInputPerMillionUsd: 0.08,
    outputPerMillionUsd: 4.0,
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'Google',
    name: 'Gemini 2.5 Pro',
    tier: 'Frontier',
    contextWindow: 1_048_576,
    inputPerMillionUsd: 1.25,
    cachedInputPerMillionUsd: 0.125,
    outputPerMillionUsd: 10.0,
  },
  {
    id: 'gemini-2.5-flash',
    provider: 'Google',
    name: 'Gemini 2.5 Flash',
    tier: 'Budget',
    contextWindow: 1_048_576,
    inputPerMillionUsd: 0.15,
    cachedInputPerMillionUsd: 0.0375,
    outputPerMillionUsd: 0.6,
  },
  {
    id: 'deepseek-chat-v3',
    provider: 'DeepSeek',
    name: 'DeepSeek V3 (Chat)',
    tier: 'Budget',
    contextWindow: 128_000,
    inputPerMillionUsd: 0.14,
    cachedInputPerMillionUsd: 0.014,
    outputPerMillionUsd: 0.28,
  },
  {
    id: 'deepseek-reasoner-r1',
    provider: 'DeepSeek',
    name: 'DeepSeek R1',
    tier: 'Reasoning',
    contextWindow: 128_000,
    inputPerMillionUsd: 0.55,
    cachedInputPerMillionUsd: 0.14,
    outputPerMillionUsd: 2.19,
  },
];

export interface TokenEstimate {
  chars: number;
  words: number;
  lines: number;
  estimatedTokens: number;
  charsPerToken: number;
}

/**
 * BPE-calibrated heuristic token estimator approximating cl100k_base / o200k_base
 * tokenization across English prose, structured JSON/code, and multi-byte Unicode.
 */
export function estimateTokens(text: string): TokenEstimate {
  if (!text) {
    return { chars: 0, words: 0, lines: 0, estimatedTokens: 0, charsPerToken: 0 };
  }

  const chars = text.length;
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const lines = text.split(/\r?\n/).length;

  // Segment into ASCII word runs, digits, punctuation clusters, whitespace runs, and non-ASCII chars
  const segments = text.match(/[A-Za-z]+|\d+|[^\s\w\x00-\x7f]|[^\s\w]+|\s+/g) ?? [];
  let tokenCount = 0;

  for (const seg of segments) {
    if (/^\s+$/.test(seg)) {
      // Single spaces attach to adjacent words in BPE; indentation/newlines add tokens
      const newlines = (seg.match(/\n/g) ?? []).length;
      const nonNewlineSpaces = seg.length - newlines;
      tokenCount += newlines;
      if (nonNewlineSpaces > 1) {
        tokenCount += Math.ceil((nonNewlineSpaces - 1) / 4);
      }
      continue;
    }

    if (/^[A-Za-z]+$/.test(seg)) {
      // Split camelCase boundaries; common <= 6 char words are typically 1 token
      const subParts = seg.replace(/([a-z])([A-Z])/g, '$1 $2').split(' ');
      for (const part of subParts) {
        tokenCount += part.length <= 6 ? 1 : Math.ceil(part.length / 4.5);
      }
      continue;
    }

    if (/^\d+$/.test(seg)) {
      // BPE merges up to 3-digit numbers into single tokens
      tokenCount += Math.ceil(seg.length / 3);
      continue;
    }

    if (/^[^\x00-\x7f]+$/.test(seg)) {
      // Multi-byte Unicode / CJK characters typically expand to 1-2 tokens per character
      tokenCount += Math.ceil(seg.length * 1.4);
      continue;
    }

    // Punctuation / operator runs
    tokenCount += Math.max(1, Math.ceil(seg.length / 2));
  }

  const estimatedTokens = Math.max(1, Math.round(tokenCount));
  const charsPerToken = Number((chars / estimatedTokens).toFixed(2));

  return { chars, words, lines, estimatedTokens, charsPerToken };
}

export interface CostCalculationInput {
  inputTokens: number;
  outputTokens: number;
  cachedReadRatioPct: number;
  dailyRequests: number;
}

export interface ModelCostRow {
  model: LlmModelPricing;
  uncachedInputTokens: number;
  cachedInputTokens: number;
  perRequestUsd: number;
  dailyUsd: number;
  monthlyUsd: number;
  monthlyCacheSavingsUsd: number;
}

export function calculateModelCosts(
  input: CostCalculationInput,
  catalog: LlmModelPricing[] = LLM_PRICING_CATALOG,
): ModelCostRow[] {
  const safeInput = Math.max(0, Math.floor(input.inputTokens));
  const safeOutput = Math.max(0, Math.floor(input.outputTokens));
  const safeCacheRatio = Math.min(100, Math.max(0, input.cachedReadRatioPct)) / 100;
  const safeDailyReq = Math.max(0, Math.floor(input.dailyRequests));

  const cachedInputTokens = Math.round(safeInput * safeCacheRatio);
  const uncachedInputTokens = safeInput - cachedInputTokens;

  return catalog
    .map((model) => {
      const inputCost =
        (uncachedInputTokens / 1_000_000) * model.inputPerMillionUsd +
        (cachedInputTokens / 1_000_000) * model.cachedInputPerMillionUsd;
      const uncachedOnlyInputCost = (safeInput / 1_000_000) * model.inputPerMillionUsd;
      const outputCost = (safeOutput / 1_000_000) * model.outputPerMillionUsd;

      const perRequestUsd = inputCost + outputCost;
      const dailyUsd = perRequestUsd * safeDailyReq;
      const monthlyUsd = dailyUsd * 30;
      const monthlyCacheSavingsUsd = Math.max(0, (uncachedOnlyInputCost - inputCost) * safeDailyReq * 30);

      return {
        model,
        uncachedInputTokens,
        cachedInputTokens,
        perRequestUsd,
        dailyUsd,
        monthlyUsd,
        monthlyCacheSavingsUsd,
      };
    })
    .sort((a, b) => a.monthlyUsd - b.monthlyUsd);
}
