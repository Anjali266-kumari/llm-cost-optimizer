import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";
import type { ModelTiers } from "../../types/model";
import {
  getOutdatedPricingWarning,
  getUnavailablePricingReason,
  getUtcTodayIso,
  pricing,
} from "../../data/pricing";
import { modelTiers } from "../../data/modelTiers";
import { METERLINE_DISCOUNT_RATE } from "../../config/optimization";
import { baseCost } from "./baseCost";
import { caching } from "./caching";
import { batching } from "./batching";
import { routing } from "./routing";
import {
  modelRecommendations,
  type ModelRecommendation,
} from "../recommendations/modelRecommendations";
import { meetsQuality } from "../recommendations/quality";

export interface LeverSavings {
  modelSwitch: number;
  caching: number;
  batching: number;
  routing: number;
  meterline: number;
}

export interface PricingSourceInfo {
  provider: string;
  modelId: string;
  sourceUrl: string;
  checkedAt: string;
}

export interface WorkloadOptimizationSuccess {
  ok: true;
  workloadId: string;
  currentProvider: string;
  currentModelId: string;
  recommendedProvider: string;
  recommendedModelId: string;
  recommendationReason: string;
  current: { monthlyCost: number; annualCost: number };
  optimized: { monthlyCost: number; annualCost: number };
  savings: { monthly: number; annual: number; percentage: number };
  leverSavings: LeverSavings;
  topModelOptions: ModelRecommendation[];
  routingDetails: {
    applicable: boolean;
    easyTrafficPercentage: number;
    easyProvider?: string;
    easyModelId?: string;
  };
  pricingSources: PricingSourceInfo[];
  assumptions: string[];
  warnings: string[];
}

export interface WorkloadOptimizationFailure {
  ok: false;
  workloadId: string;
  warning: string;
}

export type WorkloadOptimizationResult =
  | WorkloadOptimizationSuccess
  | WorkloadOptimizationFailure;

export interface PortfolioOptimizationResult {
  workloads: WorkloadOptimizationResult[];
  totalCurrentMonthlyCost: number;
  totalOptimizedMonthlyCost: number;
  totalMonthlySavings: number;
  totalAnnualSavings: number;
  leverSavings: LeverSavings;
  complete: boolean;
  pricedCount: number;
  unpricedCount: number;
  warnings: string[];
}

export function optimizeWorkload(
  w: Workload,
  prices: ModelPricing[] = pricing,
  tiers: ModelTiers[] = modelTiers,
  discount: number = METERLINE_DISCOUNT_RATE,
  referenceDateIso: string = getUtcTodayIso()
): WorkloadOptimizationResult {
  const original = prices.find(
    (p) => p.provider === w.provider && p.modelId === w.model
  );

  if (!original) {
    const detail = getUnavailablePricingReason(w.provider, w.model);
    return {
      ok: false,
      workloadId: w.id,
      warning: detail
        ? `Pricing unavailable for ${w.provider} / ${w.model}; no estimate calculated. ${detail}`
        : `Pricing unavailable for ${w.provider} / ${w.model}; no estimate calculated.`,
    };
  }

  const staleWarning = getOutdatedPricingWarning(original, referenceDateIso);
  if (staleWarning) {
    return {
      ok: false,
      workloadId: w.id,
      warning: `Pricing unavailable for ${w.provider} / ${w.model}; no estimate calculated. ${staleWarning}`,
    };
  }

  const effectiveDiscount = Math.min(1, Math.max(0, discount));
  const current = baseCost(w, original);
  const options = modelRecommendations(
    w,
    prices,
    tiers,
    current.monthlyCost,
    referenceDateIso
  );
  const chosen = options.find((o) => o.monthlyCost < current.monthlyCost);
  const selected = chosen
    ? prices.find(
        (p) => p.provider === chosen.provider && p.modelId === chosen.modelId
      )!
    : original;

  const switched = baseCost(w, selected);
  const cache = caching(w, selected);
  const batch = batching(w, selected);
  const route = routing(w, selected, prices, tiers, referenceDateIso);
  const finalCost = Math.max(
    0,
    route.costAfterRouting * (1 - effectiveDiscount)
  );

  const leverSavings: LeverSavings = {
    modelSwitch: current.monthlyCost - switched.monthlyCost,
    caching: cache.savings,
    batching: batch.savings,
    routing: route.savings,
    meterline: route.costAfterRouting - finalCost,
  };

  const monthlySavings = current.monthlyCost - finalCost;

  const currentTierEntry = tiers.find(
    (t) =>
      (t.provider ? t.provider === original.provider : true) &&
      t.modelId === original.modelId
  );
  const currentTier = currentTierEntry?.tiers[w.taskType];

  const warnings: string[] = [];
  if (!cache.supported) {
    warnings.push("Caching pricing unavailable for this model.");
  }
  if (!batch.supported) {
    warnings.push("Batch pricing unavailable for this model.");
  }
  if (!chosen) {
    warnings.push(
      options.length === 0
        ? "No eligible model with verified pricing and a matching provisional quality tier is available; keeping current model as baseline."
        : "No cheaper eligible model is available in the verified registry."
    );
  }
  if (!currentTier) {
    warnings.push(
      `Quality tier unavailable for ${original.provider} / ${original.modelId} (${w.taskType}); baseline costs use verified pricing, while model recommendations cannot verify tier parity without guessing.`
    );
  } else if (!meetsQuality(currentTier, w.qualityRequirement)) {
    warnings.push(
      `Current model (${original.modelId}) is rated '${currentTier}' for this task, below your '${w.qualityRequirement}' requirement.`
    );
  }
  if (original.conditions) {
    warnings.push(`Current model pricing conditions: ${original.conditions}`);
  }
  if (selected.modelId !== original.modelId && selected.conditions) {
    warnings.push(`Recommended model pricing conditions: ${selected.conditions}`);
  }
  if (currentTierEntry?.evidenceNote) {
    warnings.push(`Quality placement note (${original.modelId}): ${currentTierEntry.evidenceNote}`);
  }
  warnings.push(
    "Quality tiers are provisional product judgments, not benchmark-verified recommendations."
  );

  const recommendationReason = chosen
    ? "Lowest estimated list cost among eligible models that meet the selected provisional quality tier."
    : options.length === 0
      ? "Keeping current model as baseline because no other eligible model has verified pricing and a matching provisional quality tier."
      : "No cheaper eligible model was found in the verified registry; keeping current model as baseline.";

  const pricingSourcesMap = new Map<string, PricingSourceInfo>();
  for (const entry of [original, selected]) {
    pricingSourcesMap.set(`${entry.provider}:${entry.modelId}`, {
      provider: entry.provider,
      modelId: entry.modelId,
      sourceUrl: entry.sourceUrl,
      checkedAt: entry.checkedAt,
    });
  }
  if (route.applicable && route.easyProvider && route.easyModelId) {
    const easyPricing = prices.find(
      (p) => p.provider === route.easyProvider && p.modelId === route.easyModelId
    );
    if (easyPricing) {
      pricingSourcesMap.set(`${easyPricing.provider}:${easyPricing.modelId}`, {
        provider: easyPricing.provider,
        modelId: easyPricing.modelId,
        sourceUrl: easyPricing.sourceUrl,
        checkedAt: easyPricing.checkedAt,
      });
    }
  }

  return {
    ok: true,
    workloadId: w.id,
    currentProvider: w.provider,
    currentModelId: w.model,
    recommendedProvider: selected.provider,
    recommendedModelId: selected.modelId,
    recommendationReason,
    current: {
      monthlyCost: current.monthlyCost,
      annualCost: current.annualCost,
    },
    optimized: {
      monthlyCost: finalCost,
      annualCost: finalCost * 12,
    },
    savings: {
      monthly: monthlySavings,
      annual: monthlySavings * 12,
      percentage: current.monthlyCost
        ? (monthlySavings / current.monthlyCost) * 100
        : 0,
    },
    leverSavings,
    topModelOptions: options.slice(0, 3),
    routingDetails: {
      applicable: route.applicable,
      easyTrafficPercentage: route.easyTrafficPercentage,
      easyProvider: route.easyProvider,
      easyModelId: route.easyModelId,
    },
    pricingSources: Array.from(pricingSourcesMap.values()),
    assumptions: [
      `${w.repeatedPrefixPercentage}% of input tokens are assumed to be cache hits; actual cache hit rates, minimum token thresholds, and cache-write fees vary by provider.`,
      `${w.batchEligiblePercentage}% of requests can wait up to 24 hours for batching; batch and cache savings are modeled conservatively without stacking on the same traffic.`,
      route.assumption,
      `Meterline discount is a hypothetical ${effectiveDiscount * 100}% assignment assumption applied to remaining cost; not a verified commercial offer.`,
      "The same input/output token volumes are assumed across candidate models; validate quality, tokenizer differences, and context limits.",
    ],
    warnings,
  };
}

export function optimizeAllWorkloads(
  workloads: Workload[],
  prices: ModelPricing[] = pricing,
  tiers: ModelTiers[] = modelTiers,
  discount: number = METERLINE_DISCOUNT_RATE,
  referenceDateIso: string = getUtcTodayIso()
): PortfolioOptimizationResult {
  const workloadsResult = workloads.map((w) =>
    optimizeWorkload(w, prices, tiers, discount, referenceDateIso)
  );
  const priced = workloadsResult.filter(
    (r): r is WorkloadOptimizationSuccess => r.ok
  );
  const unpriced = workloadsResult.filter(
    (r): r is WorkloadOptimizationFailure => !r.ok
  );

  const totalCurrentMonthlyCost = priced.reduce(
    (sum, r) => sum + r.current.monthlyCost,
    0
  );
  const totalOptimizedMonthlyCost = priced.reduce(
    (sum, r) => sum + r.optimized.monthlyCost,
    0
  );

  const leverSavings: LeverSavings = {
    modelSwitch: 0,
    caching: 0,
    batching: 0,
    routing: 0,
    meterline: 0,
  };

  for (const r of priced) {
    for (const key of Object.keys(leverSavings) as (keyof LeverSavings)[]) {
      leverSavings[key] += r.leverSavings[key];
    }
  }

  const totalMonthlySavings =
    totalCurrentMonthlyCost - totalOptimizedMonthlyCost;

  return {
    workloads: workloadsResult,
    totalCurrentMonthlyCost,
    totalOptimizedMonthlyCost,
    totalMonthlySavings,
    totalAnnualSavings: totalMonthlySavings * 12,
    leverSavings,
    complete: unpriced.length === 0,
    pricedCount: priced.length,
    unpricedCount: unpriced.length,
    warnings: unpriced.map((item) => item.warning),
  };
}
