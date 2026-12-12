import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";

export interface BaseCostResult {
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  inputCost: number;
  outputCost: number;
  monthlyCost: number;
  annualCost: number;
}

export function baseCost(w: Workload, p: ModelPricing): BaseCostResult {
  const monthlyInputTokens = w.requestsPerMonth * w.averageInputTokens;
  const monthlyOutputTokens = w.requestsPerMonth * w.averageOutputTokens;
  const inputCost = (monthlyInputTokens * p.inputPerMillion) / 1_000_000;
  const outputCost = (monthlyOutputTokens * p.outputPerMillion) / 1_000_000;
  const monthlyCost = inputCost + outputCost;

  return {
    monthlyInputTokens,
    monthlyOutputTokens,
    inputCost,
    outputCost,
    monthlyCost,
    annualCost: monthlyCost * 12,
  };
}
