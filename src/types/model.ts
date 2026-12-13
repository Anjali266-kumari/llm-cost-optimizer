import type { TaskType } from "./workload";

export interface Model {
  id: string;
  name: string;
  provider: string;
}

export interface Provider {
  id: string;
  name: string;
  models: Model[];
}

export type QualityTier = "frontier" | "strong" | "economy";

export type TierEvidenceStatus =
  | "benchmark_cited"
  | "provider_positioned"
  | "engineering_judgment";

export interface ModelTiers {
  provider?: string;
  modelId: string;
  tiers: Record<TaskType, QualityTier>;
  evidenceStatus?: TierEvidenceStatus;
  evidenceNote?: string;
  sourceUrls?: string[];
}
