import type { ModelPricing } from "../types/pricing";

/**
 * Centralized text-token list pricing registry in USD per 1M tokens.
 * Only models with verified official pricing are included; models omitted
 * here (such as llama-3.1-8b-instant or legacy model labels) trigger an
 * unavailable-pricing warning instead of fabricated estimates.
 */
export const pricing: ModelPricing[] = [
  {
    provider: "openai",
    modelId: "GPT-4o",
    inputPerMillion: 2.5,
    outputPerMillion: 10,
    cachedInputPerMillion: 1.25,
    batchInputPerMillion: 1.25,
    batchOutputPerMillion: 5,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o",
    checkedAt: "2026-12-11",
    conditions:
      "Standard text-token list pricing. Batch uses OpenAI's published 50% discount; regional data zones, non-text modalities, and deprecated snapshot pricing are not modeled.",
  },
  {
    provider: "openai",
    modelId: "GPT-4o mini",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    cachedInputPerMillion: 0.075,
    batchInputPerMillion: 0.075,
    batchOutputPerMillion: 0.3,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o-mini",
    checkedAt: "2026-12-11",
    conditions:
      "Standard text-token list pricing. Batch uses OpenAI's published 50% discount; non-text modalities and regional data zones are not modeled.",
  },
  {
    provider: "anthropic",
    modelId: "claude-opus-5-5",
    inputPerMillion: 4,
    outputPerMillion: 20,
    cachedInputPerMillion: 0.2,
    batchInputPerMillion: 2,
    batchOutputPerMillion: 10,
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Cache writes incur 1.25x (5-min TTL) or 2.0x (1-hour TTL) base input charges not modeled here. Thinking tokens bill at output rate; Fast Mode premiums are not modeled.",
  },
  {
    provider: "anthropic",
    modelId: "claude-sonnet-5-5",
    inputPerMillion: 2,
    outputPerMillion: 10,
    cachedInputPerMillion: 0.1,
    batchInputPerMillion: 1,
    batchOutputPerMillion: 5,
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Cache writes incur 1.25x (5-min TTL) or 2.0x (1-hour TTL) base input charges not modeled here. Thinking tokens bill at output rate; Fast Mode premiums are not modeled.",
  },
  {
    provider: "anthropic",
    modelId: "claude-haiku-5-5",
    inputPerMillion: 0.1,
    outputPerMillion: 0.5,
    cachedInputPerMillion: 0.01,
    batchInputPerMillion: 0.05,
    batchOutputPerMillion: 0.25,
    sourceUrl: "https://platform.claude.com/docs/en/about-claude/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Applies to prompts <= 100k tokens; prompts > 100k tokens cost 5x ($0.50 input / $2.50 output / $0.05 cache read). Cache write surcharges are not modeled.",
  },
  {
    provider: "google",
    modelId: "gemini-3.1-pro-preview",
    inputPerMillion: 2,
    outputPerMillion: 12,
    cachedInputPerMillion: 0.2,
    batchInputPerMillion: 1,
    batchOutputPerMillion: 6,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Preview model. Rates apply to prompts <= 200k tokens (> 200k costs $4.00 input / $18.00 output / $0.40 cached). Thinking tokens bill as output; explicit cache storage ($4.50/1M/hr) is not modeled.",
  },
  {
    provider: "google",
    modelId: "gemini-3.8-flash",
    inputPerMillion: 0.75,
    outputPerMillion: 3.75,
    cachedInputPerMillion: 0.075,
    batchInputPerMillion: 0.375,
    batchOutputPerMillion: 1.875,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Introductory paid-tier pricing through 2026-12-31 (scheduled to double to $1.50 input / $7.50 output / $0.15 cached on 2027-01-01). Thinking tokens bill as output; explicit cache storage ($0.50/1M/hr) is not modeled.",
  },
  {
    provider: "mistral",
    modelId: "mistral-large-latest",
    inputPerMillion: 0.7,
    outputPerMillion: 2.1,
    cachedInputPerMillion: 0.07,
    batchInputPerMillion: 0.35,
    batchOutputPerMillion: 1.05,
    sourceUrl: "https://docs.mistral.ai",
    checkedAt: "2026-12-11",
    conditions:
      "Standard inference tier for Mistral Large 4. Regional EU data-processing endpoints add a +10% surcharge not modeled here.",
  },
  {
    provider: "mistral",
    modelId: "mistral-small-latest",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    sourceUrl: "https://docs.mistral.ai",
    checkedAt: "2026-12-11",
    conditions:
      "Standard inference tier for Mistral Small 4. Prompt caching is not listed for this model; regional endpoints add +10%. Batch eligibility for Small 4 was not separately confirmed.",
  },
  {
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    inputPerMillion: 1.32,
    outputPerMillion: 3.96,
    cachedInputPerMillion: 0.044,
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Uses conservative Peak-hour rates (weekdays 01:00-04:00 & 06:00-10:00 UTC). Off-peak hours are 50% lower ($0.66 input / $1.98 output / $0.022 cache hit).",
  },
  {
    provider: "deepseek",
    modelId: "deepseek-flash",
    inputPerMillion: 0.3,
    outputPerMillion: 1.2,
    cachedInputPerMillion: 0.006,
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Uses conservative Peak-hour rates (weekdays 01:00-04:00 & 06:00-10:00 UTC). Off-peak hours are 50% lower ($0.15 input / $0.60 output / $0.003 cache hit).",
  },
  {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    inputPerMillion: 0.59,
    outputPerMillion: 0.79,
    batchInputPerMillion: 0.295,
    batchOutputPerMillion: 0.395,
    sourceUrl: "https://groq.com/pricing",
    checkedAt: "2026-12-11",
    conditions:
      "Standard on-demand rates with Groq Batch API 50% discount. Prompt caching is not modeled; enterprise or dedicated tiers vary.",
  },
];

export function findModelPricing(
  providerId: string,
  modelId: string,
  registry: ModelPricing[] = pricing
): ModelPricing | undefined {
  return registry.find(
    (entry) => entry.provider === providerId && entry.modelId === modelId
  );
}
