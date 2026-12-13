import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";
import type { ModelTiers } from "../../types/model";
import { getUtcTodayIso } from "../../data/pricing";
import {
  routingAssumptions,
  unsupportedRoutingReasons,
} from "../../config/optimization";
import { modelRecommendations } from "../recommendations/modelRecommendations";
import { batching } from "./batching";

export interface RoutingResult {
  applicable: boolean;
  easyTrafficPercentage: number;
  complexTrafficPercentage: number;
  easyProvider?: string;
  easyModelId?: string;
  strongProvider: string;
  strongModelId: string;
  costBeforeRouting: number;
  costAfterRouting: number;
  savings: number;
  assumption: string;
}

export function routing(
  w: Workload,
  current: ModelPricing,
  prices: ModelPricing[],
  tiers: ModelTiers[],
  referenceDateIso: string = getUtcTodayIso()
): RoutingResult {
  const before = batching(w, current).costAfterBatch;
  const assumptionConfig = routingAssumptions[w.taskType];

  const eligibleAfterBatch = modelRecommendations(
    w,
    prices,
    tiers,
    before,
    referenceDateIso
  )
    .map((candidate) =>
      prices.find(
        (p) => p.provider === candidate.provider && p.modelId === candidate.modelId
      )
    )
    .filter((p): p is ModelPricing => Boolean(p))
    .map((p) => ({ p, cost: batching(w, p).costAfterBatch }))
    .sort((a, b) => a.cost - b.cost);

  const cheapest = eligibleAfterBatch[0];
  const ratio =
    assumptionConfig && cheapest && cheapest.cost < before
      ? assumptionConfig.easyTrafficPercentage / 100
      : 0;

  const after = before * (1 - ratio) + (cheapest?.cost ?? before) * ratio;

  let assumption: string;
  if (assumptionConfig) {
    assumption =
      ratio > 0
        ? assumptionConfig.reason
        : `${assumptionConfig.reason} No cheaper eligible routing target is available beyond the selected model.`;
  } else {
    assumption = unsupportedRoutingReasons[w.taskType];
  }

  return {
    applicable: ratio > 0,
    easyTrafficPercentage: ratio * 100,
    complexTrafficPercentage: 100 - ratio * 100,
    easyProvider: ratio > 0 ? cheapest.p.provider : undefined,
    easyModelId: ratio > 0 ? cheapest.p.modelId : undefined,
    strongProvider: current.provider,
    strongModelId: current.modelId,
    costBeforeRouting: before,
    costAfterRouting: after,
    savings: before - after,
    assumption,
  };
}
