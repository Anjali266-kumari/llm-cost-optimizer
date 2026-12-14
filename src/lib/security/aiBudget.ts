import {
  getUtcTodayIso,
  isPricingCurrent,
  pricing,
} from "../../data/pricing";
import type { ModelPricing } from "../../types/pricing";
import {
  callSupabaseRpc,
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";
import type { AiExtractorProviderId } from "../ai/types";

/**
 * Hard daily AI spend cap in integer microdollars ($5.00 USD / UTC day).
 * Resets strictly at 00:00:00 UTC each day.
 */
export const DAILY_AI_SPEND_CAP_MICRODOLLARS = 5_000_000;

/**
 * Conservative input token ceiling covering measured serialized request parts:
 * - User description <= 8,000 UTF-8 bytes
 * - System prompt (2,482 UTF-8 bytes) + prompt wrapper (139 bytes)
 * - Structured output JSON schema (1,551 bytes Gemini / 1,549 bytes OpenAI)
 * Total serialized payload bytes <= 12,172 bytes, leaving 3,828 tokens of
 * headroom for JSON framing and internal schema-grammar overhead.
 * Note: Because Gemini `:countTokens` excludes `responseSchema` while
 * `usageMetadata.promptTokenCount` includes schema-derived internal tokens
 * without a published worst-case multiplier, this ceiling is conservative
 * engineering headroom rather than a mathematical proof.
 */
export const MAX_EXTRACTION_INPUT_TOKENS_CEILING = 16_000;
export const MAX_DESCRIPTION_UTF8_BYTES = 8_000;

export const MAX_EXTRACTION_OUTPUT_TOKENS: Record<AiExtractorProviderId, number> =
  {
    gemini: 4_096,
    openai: 1_500,
  };

/**
 * Conservative worst-case text rates per 1M tokens for extraction models.
 * For models with promotional pricing (e.g. gemini-3.8-flash doubling on 2027-01-01)
 * or long-context tiers (gemini-3.1-pro-preview), uses the higher applicable rate.
 * Each ceiling carries a verified `checkedAt` date and fails closed (returns null)
 * once older than 90 UTC days (`OUTDATED_PRICING_DAYS`) or past `validThrough`,
 * preventing stale rates from silently under-reserving if provider prices rise.
 */
const EXTRACTION_RATE_CEILINGS: Record<string, ModelPricing> = {
  "google:gemini-3.5-flash-lite": {
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
    inputPerMillion: 0.3, // Standard Paid Tier ($0.30/$2.50; Free Tier is $0)
    outputPerMillion: 2.5,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing",
    checkedAt: "2026-12-14",
  },
  "google:gemini-3.8-flash": {
    provider: "google",
    modelId: "gemini-3.8-flash",
    inputPerMillion: 1.5, // Post-introductory standard rate ($1.50/$7.50)
    outputPerMillion: 7.5,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedAt: "2026-12-13",
  },
  "google:gemini-3.1-pro-preview": {
    provider: "google",
    modelId: "gemini-3.1-pro-preview",
    inputPerMillion: 4.0,
    outputPerMillion: 18.0,
    sourceUrl: "https://ai.google.dev/gemini-api/docs/pricing",
    checkedAt: "2026-12-13",
  },
  "openai:gpt-4o-mini": {
    provider: "openai",
    modelId: "gpt-4o-mini",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o-mini",
    checkedAt: "2026-12-13",
  },
  "openai:gpt-4o mini": {
    provider: "openai",
    modelId: "GPT-4o mini",
    inputPerMillion: 0.15,
    outputPerMillion: 0.6,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o-mini",
    checkedAt: "2026-12-13",
  },
  "openai:gpt-4o": {
    provider: "openai",
    modelId: "gpt-4o",
    inputPerMillion: 2.5,
    outputPerMillion: 10.0,
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o",
    checkedAt: "2026-12-13",
  },
};

export function getUtcDayKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Computes conservative maximum possible request cost in microdollars
 * BEFORE calling the AI provider. Returns null if the model has no verified,
 * current pricing ceiling so the caller fails closed.
 */
export function calculateMaxExtractionCostMicrodollars(
  providerId: AiExtractorProviderId,
  model: string,
  options: {
    now?: Date;
    pricingRegistry?: ModelPricing[];
  } = {}
): number | null {
  const todayIso = getUtcTodayIso(options.now);
  const registryProvider = providerId === "gemini" ? "google" : "openai";
  const normalizedModel = model.trim().toLowerCase();
  const ceiling = options.pricingRegistry
    ? undefined
    : EXTRACTION_RATE_CEILINGS[`${registryProvider}:${normalizedModel}`];

  let inputPerMillion: number;
  let outputPerMillion: number;

  if (ceiling) {
    if (!isPricingCurrent(ceiling, todayIso)) {
      return null;
    }
    inputPerMillion = ceiling.inputPerMillion;
    outputPerMillion = ceiling.outputPerMillion;
  } else {
    const registry = options.pricingRegistry ?? pricing;
    const priced = registry.find(
      (p) =>
        p.provider === registryProvider &&
        p.modelId.toLowerCase() === normalizedModel
    );
    if (!priced || !isPricingCurrent(priced, todayIso)) {
      return null;
    }
    inputPerMillion = priced.inputPerMillion;
    outputPerMillion = priced.outputPerMillion;
  }

  const maxOutputTokens = MAX_EXTRACTION_OUTPUT_TOKENS[providerId];
  // 1M tokens at $X/1M = X dollars = X * 1,000,000 microdollars -> 1 token = X microdollars!
  const exactMicrodollars =
    MAX_EXTRACTION_INPUT_TOKENS_CEILING * inputPerMillion +
    maxOutputTokens * outputPerMillion;

  if (!Number.isFinite(exactMicrodollars) || exactMicrodollars <= 0) {
    return null;
  }

  return Math.ceil(exactMicrodollars);
}

export type BudgetReservationResult =
  | {
      ok: true;
      dayUtc: string;
      reservedCostMicrodollars: number;
      totalReservedMicrodollars: number;
      remainingMicrodollars: number;
      backend: "supabase" | "dev_memory";
    }
  | {
      ok: false;
      status: 429 | 503;
      code: "daily_budget_exhausted" | "budget_unavailable";
      message: string;
    };

export interface BudgetOptions extends SupabaseCallOptions {
  now?: Date;
  nodeEnv?: string;
  allowDevFallback?: boolean;
  capMicrodollars?: number;
}

const devMemoryDailyBudget = new Map<string, number>();

export function resetDevMemoryDailyBudget(): void {
  devMemoryDailyBudget.clear();
}

/**
 * Atomically reserves conservative max request cost against the $5/day UTC cap
 * before invoking any AI provider. Fails closed when pricing or durable budget
 * storage is unavailable, and never releases reservations on upstream timeouts.
 */
export async function reserveDailyAiBudget(
  providerId: AiExtractorProviderId,
  model: string,
  options: BudgetOptions = {}
): Promise<BudgetReservationResult> {
  const maxCost = calculateMaxExtractionCostMicrodollars(providerId, model, {
    now: options.now,
  });
  if (maxCost === null) {
    return {
      ok: false,
      status: 503,
      code: "budget_unavailable",
      message:
        "AI extraction is disabled because a verified cost ceiling is unavailable for the configured model. Use manual entry below.",
    };
  }

  const cap = options.capMicrodollars ?? DAILY_AI_SPEND_CAP_MICRODOLLARS;
  const dayUtc = getUtcDayKey(options.now);
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const allowDevFallback =
    options.allowDevFallback ??
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true";

  const hasDb = Boolean(options.config) || isSupabaseConfigured();

  if (hasDb) {
    const rpcResult = await callSupabaseRpc<
      Array<{
        reserved: boolean;
        total_reserved_microdollars: number;
        remaining_microdollars: number;
      }>
    >(
      "reserve_ai_daily_budget",
      {
        p_day_utc: dayUtc,
        p_cost_microdollars: maxCost,
        p_cap_microdollars: cap,
      },
      options
    );

    if (!rpcResult.ok || !Array.isArray(rpcResult.data) || !rpcResult.data[0]) {
      return {
        ok: false,
        status: 503,
        code: "budget_unavailable",
        message:
          "AI extraction is disabled because the durable daily spend budget store is unreachable. Manual workload entry remains available.",
      };
    }

    const row = rpcResult.data[0];
    if (!row.reserved) {
      return {
        ok: false,
        status: 429,
        code: "daily_budget_exhausted",
        message:
          "Public AI extraction has reached its $5.00 daily safety cap (resets at 00:00 UTC). Please use manual workload entry below.",
      };
    }

    return {
      ok: true,
      dayUtc,
      reservedCostMicrodollars: maxCost,
      totalReservedMicrodollars: Number(row.total_reserved_microdollars),
      remainingMicrodollars: Number(row.remaining_microdollars),
      backend: "supabase",
    };
  }

  if (nodeEnv !== "production" && allowDevFallback) {
    const current = devMemoryDailyBudget.get(dayUtc) ?? 0;
    if (current + maxCost > cap) {
      return {
        ok: false,
        status: 429,
        code: "daily_budget_exhausted",
        message:
          "Public AI extraction has reached its $5.00 daily safety cap (resets at 00:00 UTC). Please use manual workload entry below.",
      };
    }
    const next = current + maxCost;
    devMemoryDailyBudget.set(dayUtc, next);
    return {
      ok: true,
      dayUtc,
      reservedCostMicrodollars: maxCost,
      totalReservedMicrodollars: next,
      remainingMicrodollars: cap - next,
      backend: "dev_memory",
    };
  }

  return {
    ok: false,
    status: 503,
    code: "budget_unavailable",
    message:
      "AI extraction is disabled until durable budget protection (Supabase) is configured on the server. Manual workload entry remains available.",
  };
}
