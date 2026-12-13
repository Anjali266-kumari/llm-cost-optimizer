import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";
import type { ModelTiers, QualityTier } from "../../types/model";
import { getUtcTodayIso, isPricingCurrent } from "../../data/pricing";
import { baseCost } from "../cost-engine/baseCost";
import { meetsQuality } from "./quality";

export interface ModelRecommendation {
  provider: string;
  modelId: string;
  qualityTier: QualityTier;
  monthlyCost: number;
  annualCost: number;
  monthlySavingsVsCurrent: number;
  savingsPercentage: number;
  tradeoff: string;
  conditions?: string;
}

function buildTradeoff(
  w: Workload,
  p: ModelPricing,
  tier: QualityTier,
  monthlyCost: number,
  currentCost: number
): string {
  const notes: string[] = [];

  if (p.provider === w.provider && p.modelId === w.model) {
    notes.push("Current baseline model.");
  } else {
    if (p.provider !== w.provider) {
      notes.push("Cross-provider switch requires SDK and prompt validation.");
    }
    if (tier === "economy") {
      notes.push("Provisional economy tier; verify accuracy on complex edge cases.");
    } else if (tier === "strong") {
      notes.push("Provisional strong tier; validate against your task acceptance bar.");
    } else {
      notes.push("Provisional frontier tier; confirm latency and budget fit.");
    }
  }

  if (monthlyCost > currentCost) {
    notes.push("Higher estimated spend than current model.");
  }

  return notes.join(" ");
}

export function modelRecommendations(
  w: Workload,
  prices: ModelPricing[],
  tiers: ModelTiers[],
  currentCost: number,
  referenceDateIso: string = getUtcTodayIso()
): ModelRecommendation[] {
  return prices
    .filter((p) => isPricingCurrent(p, referenceDateIso))
    .flatMap((p) => {
      const tierEntry = tiers.find(
        (t) => (t.provider ? t.provider === p.provider : true) && t.modelId === p.modelId
      );
      const tier = tierEntry?.tiers[w.taskType];
      if (!tier || !meetsQuality(tier, w.qualityRequirement)) {
        return [];
      }

      const cost = baseCost(w, p).monthlyCost;
      const monthlySavingsVsCurrent = currentCost - cost;
      const savingsPercentage = currentCost
        ? (100 * monthlySavingsVsCurrent) / currentCost
        : 0;

      return [
        {
          provider: p.provider,
          modelId: p.modelId,
          qualityTier: tier,
          monthlyCost: cost,
          annualCost: cost * 12,
          monthlySavingsVsCurrent,
          savingsPercentage,
          tradeoff: buildTradeoff(w, p, tier, cost, currentCost),
          conditions: p.conditions,
        },
      ];
    })
    .sort((a, b) => a.monthlyCost - b.monthlyCost);
}
