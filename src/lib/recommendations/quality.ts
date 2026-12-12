import type { QualityTier } from "../../types/model";
import type { QualityRequirement } from "../../types/workload";

export function meetsQuality(
  tier: QualityTier,
  requirement: QualityRequirement
): boolean {
  if (requirement === "cheapest") return true;
  if (requirement === "frontier") return tier === "frontier";
  return tier === "frontier" || tier === "strong";
}
