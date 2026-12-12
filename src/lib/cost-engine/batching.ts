import type { Workload } from "../../types/workload";
import type { ModelPricing } from "../../types/pricing";
import { baseCost } from "./baseCost";
import { caching } from "./caching";

export interface BatchingResult {
  supported: boolean;
  batchEligibleRequests: number;
  realtimeRequests: number;
  costBeforeBatch: number;
  costAfterBatch: number;
  savings: number;
}

/**
 * Conservative overlap model: batching and prompt caching are treated as
 * mutually exclusive on the batch-eligible share. Batching is applied only
 * when its cost beats the already-cached cost for that share.
 */
export function batching(w: Workload, p: ModelPricing): BatchingResult {
  const b = baseCost(w, p);
  const c = caching(w, p);
  const costBeforeBatch = c.optimizedInputCost + b.outputCost;
  const eligibleShare = w.batchEligiblePercentage / 100;
  const supported =
    p.batchInputPerMillion !== undefined && p.batchOutputPerMillion !== undefined;

  const batchFullCost = supported
    ? (b.monthlyInputTokens * p.batchInputPerMillion! +
        b.monthlyOutputTokens * p.batchOutputPerMillion!) /
      1_000_000
    : costBeforeBatch;

  const savings = supported
    ? Math.max(0, eligibleShare * (costBeforeBatch - batchFullCost))
    : 0;

  return {
    supported,
    batchEligibleRequests: w.requestsPerMonth * eligibleShare,
    realtimeRequests: w.requestsPerMonth * (1 - eligibleShare),
    costBeforeBatch,
    costAfterBatch: costBeforeBatch - savings,
    savings,
  };
}
