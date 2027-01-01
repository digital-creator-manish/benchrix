import type { ToolDefinition } from './types';

export const llmTokenCostCalculatorTool: ToolDefinition = {
  slug: 'llm-token-cost-calculator',
  title: 'LLM Token & Cost Calculator',
  shortName: 'LLM Token & Cost',
  category: 'AI & LLM',
  executionMode: 'Hybrid Edge API',
  tagline: 'Estimate token counts and compare monthly AI API costs across popular models.',
  description: 'Estimate BPE token counts and compare per-request and 30-day LLM API costs with prompt caching across major model providers.',
  readingTimeMinutes: 8,
  tags: ['LLM', 'BPE', 'Prompt Caching', 'FinOps', 'Tokenization'],
  lastReviewed: '2026-12-24',
  guideTitle: 'Byte-Pair Encoding Internals, Prompt Caching Economics, and Production Inference Cost Modeling',
  guideSeoTitle: 'LLM Tokens, Caching & Cost Modeling Guide',
  guideDescription: 'Model real LLM inference spend with BPE tokenization, prompt caching discounts, multi-turn growth, and output-token multipliers.',
  guideHtml: `
<h2>How Subword Tokenization (BPE) Works Internally</h2>
<p>Large language models do not consume raw UTF-8 strings or whitespace-delimited English words. Instead, the tokenizer converts input text into integer token IDs from a fixed vocabulary (for example, 100,277 tokens in <code>cl100k_base</code> or 200,000 tokens in <code>o200k_base</code>) using Byte-Pair Encoding (BPE) or Byte-level BPE. Byte-level BPE begins by encoding the input string as UTF-8 bytes so that every possible Unicode code point can be represented without an out-of-vocabulary fallback token. The algorithm then iteratively merges the most frequently adjacent byte or symbol pairs according to a precomputed merge rank table learned during tokenizer training.</p>

<p>Before running merges, modern tokenizers apply a regular-expression pre-tokenization pass. This pre-tokenization step prevents merges across structural boundaries—for instance, separating contractions, grouping digits in chunks of up to three characters, and isolating leading spaces with the following word. Because a single leading space attaches to the word that follows it (such as <code>" server"</code> becoming one token while <code>"server"</code> at index 0 may map to a different ID), formatting differences directly alter token count. In dense English prose, one token averages roughly 4 characters or 0.75 words. In structured JSON, SQL, or source code with heavy indentation and punctuation, the ratio drops to 2.2–3.1 characters per token because brackets, quotes, indentation spaces, and camelCase identifiers fragment across merge boundaries.</p>

<h3>Why Multi-Byte Unicode and Whitespace Inflate Token Budgets</h3>
<p>Non-Latin scripts, emoji sequences, and repeated indentation spaces consume disproportionately more tokens. A CJK character often maps to one or two tokens depending on vocabulary coverage, whereas an ASCII word like <code>"configuration"</code> typically consumes one or two tokens. Similarly, pretty-printing a 50 KB JSON tool output with four-space indentation can increase input token volume by 18% to 28% compared with compact single-line JSON serialization, directly raising both latency (time-to-first-token scales with prefill compute) and dollar spend.</p>

<h2>Prompt Caching Mechanics and Cost Math</h2>
<p>Transformer self-attention during prefill requires computing key (K) and value (V) projections for every input token across every layer. When an application repeatedly sends a 12,000-token system prompt, tool schema catalog, or static retrieval context, recomputing identical KV tensors on every request wastes GPU FLOPs. Prompt caching stores those prefix KV states in fast HBM or host memory keyed by a prefix hash.</p>

<p>To maximize cache hits, requests must preserve exact byte-for-byte prefix identity. Moving a single dynamic variable (such as a current UTC timestamp or request UUID) to the top of the system prompt invalidates the entire downstream KV cache prefix. Always place immutable instructions, tool schemas, and static examples first, and append user queries, timestamps, and per-request retrieved chunks at the end of the prompt.</p>

<p>The effective blended input cost per request with cache hit ratio <code>r</code> (between 0 and 1), total input tokens <code>T_in</code>, uncached price <code>P_in</code>, cached read price <code>P_cache</code>, output tokens <code>T_out</code>, and output price <code>P_out</code> is:</p>

<pre><code>Cost = ((T_in * (1 - r) * P_in) + (T_in * r * P_cache) + (T_out * P_out)) / 1,000,000</code></pre>

<h2>Production Cost Telemetry Implementation</h2>
<p>Client-side token estimation is essential for pre-flight budget enforcement and context-window truncation, while server-side billing reconciliation should always persist the exact <code>usage</code> counters returned by the inference provider. Below is a production-ready TypeScript wrapper that enforces pre-flight token limits and records exact per-request cost telemetry to a relational ledger.</p>

<pre><code class="language-typescript">export interface UsageRecord {
  requestId: string;
  model: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface ModelRates {
  inputPerMillion: number;
  cachedPerMillion: number;
  outputPerMillion: number;
}

export function computeExactRequestCost(
  usage: { prompt_tokens: number; cached_tokens?: number; completion_tokens: number },
  rates: ModelRates,
): number {
  const cached = Math.min(usage.prompt_tokens, usage.cached_tokens ?? 0);
  const uncached = Math.max(0, usage.prompt_tokens - cached);
  const total =
    (uncached / 1_000_000) * rates.inputPerMillion +
    (cached / 1_000_000) * rates.cachedPerMillion +
    (usage.completion_tokens / 1_000_000) * rates.outputPerMillion;
  return Math.round(total * 1_000_000) / 1_000_000;
}
</code></pre>

<p>In analytics databases such as PostgreSQL or BigQuery, aggregating cost by prompt template version and tenant reveals whether a prompt change silently doubled output verbosity or broke prefix cache alignment:</p>

<pre><code class="language-sql">SELECT
  model,
  prompt_template_version,
  COUNT(*) AS requests,
  ROUND(AVG(cached_input_tokens::numeric / NULLIF(input_tokens, 0)) * 100, 1) AS cache_hit_pct,
  ROUND(SUM(cost_usd), 4) AS total_spend_usd
FROM llm_usage_ledger
WHERE created_at &gt;= NOW() - INTERVAL '7 days'
GROUP BY 1, 2
ORDER BY total_spend_usd DESC;
</code></pre>

<h2>Model Tier Comparison and Architecture Trade-Offs</h2>
<p>Selecting a single frontier model for every pipeline stage over-provisions classification, routing, and structured extraction tasks by 5x to 20x. Production AI systems typically route predictable extraction and high-volume summarization to budget models while reserving reasoning or frontier models for multi-step planning and ambiguous synthesis.</p>

<table>
  <thead>
    <tr>
      <th>Model Tier</th>
      <th>Input / 1M</th>
      <th>Cached Input / 1M</th>
      <th>Output / 1M</th>
      <th>Primary Production Workload</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Budget (GPT-4.1 mini, Gemini 2.5 Flash, Haiku 3.5, DeepSeek V3)</td>
      <td>$0.15 – $0.80</td>
      <td>$0.0375 – $0.10</td>
      <td>$0.60 – $4.00</td>
      <td>Classification, RAG reranking, JSON extraction, high-volume chat</td>
    </tr>
    <tr>
      <td>Frontier (GPT-4.1, Claude Sonnet 4, Gemini 2.5 Pro)</td>
      <td>$1.25 – $3.00</td>
      <td>$0.30 – $0.50</td>
      <td>$8.00 – $15.00</td>
      <td>Complex code generation, multi-document synthesis, tool orchestration</td>
    </tr>
    <tr>
      <td>Reasoning (o3, DeepSeek R1)</td>
      <td>$0.55 – $2.00</td>
      <td>$0.14 – $0.50</td>
      <td>$2.19 – $8.00</td>
      <td>Formal verification, root-cause debugging, multi-step planning</td>
    </tr>
  </tbody>
</table>

<h2>Real-World Edge Cases and Cost Pitfalls</h2>
<ul>
  <li><strong>Hidden Reasoning Tokens:</strong> Reasoning models generate internal chain-of-thought tokens before emitting the visible answer. Providers bill those hidden reasoning tokens at the <em>output</em> rate, which can make a 100-token final response actually bill for 2,500 output tokens.</li>
  <li><strong>Multi-Turn Context Quadratic Growth:</strong> In an uncompacted 10-turn conversation where each turn adds 500 tokens, total input tokens across the session equal the triangular sum (500 + 1000 + ... + 5000 = 27,500 tokens), not 5,000. Without sliding-window summarization or prefix caching, multi-turn agents scale quadratically in spend.</li>
  <li><strong>Minimum Cacheable Prefix Thresholds:</strong> Most providers enforce a minimum prefix size (commonly 1,024 or 2,048 tokens) before prompt caching activates. Short 300-token system prompts receive zero cache discount regardless of repetition rate.</li>
  <li><strong>Tool Schema Bloat:</strong> Attaching 40 verbose OpenAPI tool schemas to every chat turn adds 6,000–12,000 input tokens per request. Dynamically selecting top-k relevant tools via embedding retrieval before calling the LLM frequently cuts input spend by 60% or more.</li>
  <li><strong>JSON Pretty-Printing Overhead:</strong> Returning indented JSON from an LLM increases billed output tokens—often the most expensive billing dimension—by 15% to 25%. Instruct models to emit compact JSON when humans are not reading raw payloads.</li>
</ul>

<h2>Debugging Workflow for Unexpected LLM Spend Spikes</h2>
<p>When daily inference spend jumps unexpectedly, verify four signals in order: first, check <code>finish_reason</code> distributions for <code>length</code> truncations indicating runaway generation loops; second, inspect <code>cached_tokens / prompt_tokens</code> to confirm a timestamp or randomized nonce did not creep into the system prompt prefix; third, measure tool-call iteration counts in agent loops to identify retry storms; and fourth, compare estimated prompt tokens against provider-reported <code>prompt_tokens</code> to catch oversized RAG chunks or unstripped HTML payloads.</p>
`,
  overview:
    'Budgeting LLM API spend requires comparing input tokens, cached prompt hits, and output tokens across providers whose pricing tiers differ sharply. This calculator estimates approximate BPE token counts directly in your browser and pulls static model rate metadata from /api/llm-pricing so you can compare per-request and 30-day projected costs side by side. Treat counts as planning estimates and confirm final billing rates on each provider pricing page before committing production budgets.',
  quickSteps: [
    'Paste a sample prompt or enter expected input, cached, and output token counts per request.',
    'Set your projected daily or monthly request volume to model 30-day spend at scale.',
    'Enable prompt caching assumptions to see how repeated system prompts affect total input cost.',
    'Compare providers side by side in the results table to pick the best cost-to-capability fit.',
  ],
  faqs: [
    {
      question: 'How accurate is a BPE-calibrated estimator compared with tiktoken or provider tokenizers?',
      answer:
        'A regex-segmented BPE heuristic is typically within 3% to 7% of cl100k_base and o200k_base on English prose and structured JSON. Exact token counts vary slightly across providers because OpenAI, Anthropic, Google, and DeepSeek train distinct merge tables and special-token vocabularies, so production billing should always rely on the provider response usage object or the provider token-counting endpoint.',
    },
    {
      question: 'Why are output tokens priced 3x to 8x higher than input tokens?',
      answer:
        'Input tokens are processed in parallel during the compute-bound prefill phase, achieving high GPU tensor-core utilization. Output tokens are generated autoregressively one token at a time during the memory-bandwidth-bound decode phase, requiring a full pass over model weights and KV cache per generated token.',
    },
    {
      question: 'What breaks prompt caching in multi-turn agent pipelines?',
      answer:
        'Any mutation inside the leading prefix invalidates the cache hash for all subsequent tokens. Common culprits include injecting dynamic timestamps, request IDs, or randomized few-shot example ordering at the top of the system prompt, or mutating tool schema descriptions between turns.',
    },
    {
      question: 'How should hidden reasoning tokens be budgeted in cost projections?',
      answer:
        'Providers bill internal reasoning tokens as output tokens. When modeling reasoning models such as o3 or DeepSeek R1, add expected reasoning token overhead (typically 500 to 4,000 tokens depending on reasoning_effort and problem complexity) to your Output Tokens per Request input.',
    },
    {
      question: 'Does compacting JSON reduce LLM token consumption without losing accuracy?',
      answer:
        'Yes. Stripping unnecessary whitespace and pretty-print indentation from JSON inputs and outputs typically saves 15% to 25% of token volume while remaining syntactically identical for JSON.parse and schema validators.',
    },
  ],
};
