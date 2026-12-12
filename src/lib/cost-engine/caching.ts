import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";
import { baseCost } from "./baseCost";

export interface CachingResult {
  supported: boolean;
  cachedTokens: number;
  uncachedTokens: number;
  originalInputCost: number;
  optimizedInputCost: number;
  savings: number;
}

export function caching(w: Workload, p: ModelPricing): CachingResult {
  const b = baseCost(w, p);
  const supported =
    p.cachedInputPerMillion !== undefined &&
    p.cachedInputPerMillion <= p.inputPerMillion;

  const cachedTokens = supported
    ? (b.monthlyInputTokens * w.repeatedPrefixPercentage) / 100
    : 0;
  const uncachedTokens = b.monthlyInputTokens - cachedTokens;
  const effectiveCachedRate = supported
    ? (p.cachedInputPerMillion ?? p.inputPerMillion)
    : p.inputPerMillion;

  const optimizedInputCost =
    (uncachedTokens * p.inputPerMillion + cachedTokens * effectiveCachedRate) /
    1_000_000;

  return {
    supported,
    cachedTokens,
    uncachedTokens,
    originalInputCost: b.inputCost,
    optimizedInputCost,
    savings: b.inputCost - optimizedInputCost,
  };
}
