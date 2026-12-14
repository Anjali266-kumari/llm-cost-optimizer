import type { ModelPricing } from "../types/pricing";

/**
 * Centralized text-token list pricing registry in USD per 1M tokens.
 * Only models with verified official list pricing are included; models moved to
 * Enterprise/Contact Sales (such as llama-3.3-70b-versatile and
 * llama-3.1-8b-instant on Groq) or lacking official pricing trigger an
 * unavailable-pricing warning instead of fabricated estimates.
 */
export const pricing: ModelPricing[] = [
  {
    provider: "openai",
    modelId: "gpt-5.4",
    inputPerMillion: 2.5,
    outputPerMillion: 15,
    cachedInputPerMillion: 0.25,
    batchInputPerMillion: 1.25,
    batchOutputPerMillion: 7.5,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-5.4",
    checkedAt: "2026-12-13",
    conditions:
      "Standard text-token pricing for prompts <= 272k tokens (> 272k scales 2x input / 1.5x output for the full session). Batch uses OpenAI's 50% discount; regional data residency adds +10%; Priority/Flex tiers and non-text modalities are not modeled.",
  },
  {
    provider: "openai",
    modelId: "GPT-4o",
    inputPerMillion: 2.5,
    outputPerMillion: 10,
    cachedInputPerMillion: 1.25,
    batchInputPerMillion: 1.25,
    batchOutputPerMillion: 5,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o",
    checkedAt: "2026-12-13",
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
    checkedAt: "2026-12-13",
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
    checkedAt: "2026-12-13",
    conditions:
      "Cache writes incur 1.25x (5-min TTL) or 2.0x (1-hour TTL) base input charges not modeled here. Thinking tokens bill at output rate; US-only (1.1x) and Fast Mode premiums are not modeled.",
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
    checkedAt: "2026-12-13",
    conditions:
      "Cache writes incur 1.25x (5-min TTL) or 2.0x (1-hour TTL) base input charges not modeled here. Thinking tokens bill at output rate; US-only (1.1x) and Fast Mode premiums are not modeled.",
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
    checkedAt: "2026-12-13",
    conditions:
      "Applies to prompts <= 100k tokens; prompts > 100k tokens cost 5x ($0.50 input / $2.50 output / $0.05 cache read). Cache write surcharges and US-only (1.1x) multipliers are not modeled.",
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
    checkedAt: "2026-12-13",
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
    checkedAt: "2026-12-13",
    validThrough: "2026-12-31",
    conditions:
      "Introductory paid-tier pricing through 2026-12-31 (scheduled to double to $1.50 input / $7.50 output / $0.15 cached on 2027-01-01). Thinking tokens bill as output; explicit cache storage ($0.50/1M/hr intro) is not modeled.",
  },
  {
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
    inputPerMillion: 0.3,
    outputPerMillion: 2.5,
    cachedInputPerMillion: 0.03,
    batchInputPerMillion: 0.15,
    batchOutputPerMillion: 1.25,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedAt: "2026-12-13",
    conditions:
      "Standard Paid Tier rate across text/multimodal inputs. Thinking tokens bill as output; explicit cache storage ($1.00/1M/hr) is not modeled.",
  },
  {
    provider: "mistral",
    modelId: "mistral-large-latest",
    inputPerMillion: 0.7,
    outputPerMillion: 2.1,
    cachedInputPerMillion: 0.07,
    batchInputPerMillion: 0.35,
    batchOutputPerMillion: 1.05,
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    checkedAt: "2026-12-13",
    conditions:
      "Standard inference tier for Mistral Large 4. Regional EU/US endpoints add +10% (1.1x); custom Priority Tier rates are not modeled.",
  },
  {
    provider: "mistral",
    modelId: "mistral-small-latest",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    batchInputPerMillion: 0.075,
    batchOutputPerMillion: 0.3,
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    checkedAt: "2026-12-13",
    conditions:
      "Standard inference tier for Mistral Small 4 with Mistral Batch API 50% discount. Prompt caching is not listed on Mistral pricing; regional EU/US endpoints add +10% (1.1x) and custom Priority Tier rates are not modeled.",
  },
  {
    provider: "mistral",
    modelId: "ministral-3b-latest",
    inputPerMillion: 0.1,
    outputPerMillion: 0.1,
    batchInputPerMillion: 0.05,
    batchOutputPerMillion: 0.05,
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
    checkedAt: "2026-12-14",
    conditions:
      "Standard inference tier for Ministral 3 (3B, v25.12) with Mistral Batch API 50% discount. Prompt caching is not listed on Mistral pricing; regional EU/US endpoints add +10% (1.1x) and custom Priority Tier rates are not modeled.",
  },
  {
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    inputPerMillion: 1.32,
    outputPerMillion: 3.96,
    cachedInputPerMillion: 0.044,
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing/",
    checkedAt: "2026-12-13",
    conditions:
      "Uses conservative Peak-hour rates (weekdays 01:00-04:00 & 06:00-10:00 UTC, excluding Chinese public holidays). Off-peak hours are 50% lower ($0.66 input / $1.98 output / $0.022 cache hit). Batch pricing is unavailable.",
  },
  {
    provider: "deepseek",
    modelId: "deepseek-flash",
    inputPerMillion: 0.3,
    outputPerMillion: 1.2,
    cachedInputPerMillion: 0.006,
    sourceUrl: "https://api-docs.deepseek.com/quick_start/pricing/",
    checkedAt: "2026-12-13",
    conditions:
      "Uses conservative Peak-hour rates (weekdays 01:00-04:00 & 06:00-10:00 UTC, excluding Chinese public holidays). Off-peak hours are 50% lower ($0.15 input / $0.60 output / $0.003 cache hit). Batch pricing is unavailable.",
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    inputPerMillion: 0.33,
    outputPerMillion: 0.71,
    cachedInputPerMillion: 0.165,
    batchInputPerMillion: 0.165,
    batchOutputPerMillion: 0.355,
    sourceUrl: "https://console.groq.com/docs/models",
    checkedAt: "2026-12-13",
    conditions:
      "Self-serve Groq rates with 50% cached-input discount (prompt caching) and 50% Batch API discount; caching and batch discounts are modeled conservatively without stacking.",
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-20b",
    inputPerMillion: 0.17,
    outputPerMillion: 0.36,
    cachedInputPerMillion: 0.085,
    batchInputPerMillion: 0.085,
    batchOutputPerMillion: 0.18,
    sourceUrl: "https://console.groq.com/docs/models",
    checkedAt: "2026-12-13",
    conditions:
      "Self-serve Groq rates with 50% cached-input discount (prompt caching) and 50% Batch API discount; caching and batch discounts are modeled conservatively without stacking.",
  },
];

const unavailablePricingReasons: Record<string, string> = {
  "groq:llama-3.3-70b-versatile":
    "Groq deprecated llama-3.3-70b-versatile for free/developer tiers on 2026-08-16 and restricts it to Enterprise / Contact Sales contracts; switch to openai/gpt-oss-120b or openai/gpt-oss-20b for current Groq self-serve pricing.",
  "groq:llama-3.1-8b-instant":
    "Groq deprecated llama-3.1-8b-instant for free/developer tiers on 2026-08-16 and restricts it to Enterprise / Contact Sales contracts; switch to openai/gpt-oss-20b for current Groq self-serve pricing.",
};

export function getUnavailablePricingReason(
  providerId: string,
  modelId: string
): string | undefined {
  return unavailablePricingReasons[`${providerId}:${modelId}`];
}

export const OUTDATED_PRICING_DAYS = 90;

const ISO_CALENDAR_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns the current UTC calendar date (YYYY-MM-DD). All validThrough and
 * checkedAt age comparisons use UTC midnight boundaries so results do not shift
 * unexpectedly across server/browser timezones.
 */
export function getUtcTodayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function parseUtcDateMidnightMs(isoDate: string): number | null {
  if (!ISO_CALENDAR_DATE_RE.test(isoDate)) return null;
  const parsed = new Date(`${isoDate}T00:00:00Z`);
  const ms = parsed.getTime();
  if (!Number.isFinite(ms)) return null;
  if (parsed.toISOString().slice(0, 10) !== isoDate) return null;
  return ms;
}

export function getOutdatedPricingWarning(
  entry: ModelPricing,
  referenceDateIso: string = getUtcTodayIso()
): string | null {
  const refMs = parseUtcDateMidnightMs(referenceDateIso);
  if (refMs === null) {
    return `Invalid reference date "${referenceDateIso}" for pricing freshness check.`;
  }

  const checkedMs = parseUtcDateMidnightMs(entry.checkedAt);
  if (checkedMs === null) {
    return `Pricing check date "${entry.checkedAt}" for ${entry.provider} / ${entry.modelId} is invalid and treated as unavailable until corrected.`;
  }

  if (entry.validThrough) {
    const validThroughMs = parseUtcDateMidnightMs(entry.validThrough);
    if (validThroughMs === null) {
      return `Promotional expiration date "${entry.validThrough}" for ${entry.provider} / ${entry.modelId} is invalid and treated as unavailable until corrected.`;
    }
    if (refMs > validThroughMs) {
      return `Promotional pricing for ${entry.provider} / ${entry.modelId} expired after ${entry.validThrough} (UTC); re-verify current provider pricing before calculating an estimate.`;
    }
  }

  const ageDays = Math.floor((refMs - checkedMs) / 86_400_000);
  if (ageDays > OUTDATED_PRICING_DAYS) {
    return `Pricing data for ${entry.provider} / ${entry.modelId} was last checked on ${entry.checkedAt} (${ageDays} UTC days ago, exceeding ${OUTDATED_PRICING_DAYS} days) and is treated as outdated until re-verified.`;
  }

  return null;
}

export function isPricingCurrent(
  entry: ModelPricing,
  referenceDateIso: string = getUtcTodayIso()
): boolean {
  return getOutdatedPricingWarning(entry, referenceDateIso) === null;
}

export function findModelPricing(
  providerId: string,
  modelId: string,
  registry: ModelPricing[] = pricing
): ModelPricing | undefined {
  return registry.find(
    (entry) => entry.provider === providerId && entry.modelId === modelId
  );
}
