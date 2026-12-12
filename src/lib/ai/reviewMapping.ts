import { workloadSchema } from "../../schemas/workload";
import type {
  ExtractableFieldKey,
  ExtractedWorkloadCandidate,
} from "../../schemas/workloadExtraction";
import type { QualityRequirement, TaskType } from "../../types/workload";
import type { Draft } from "../../components/WorkloadList";
import type { ModelMatchResult } from "./modelMatcher";

export interface ParsedExtractionCandidate {
  tempId: string;
  extracted: ExtractedWorkloadCandidate;
  modelMatch: ModelMatchResult;
}

export interface ReviewCandidate {
  id: string;
  name: string;
  provider: string;
  model: string;
  requestsPerMonth: string;
  averageInputTokens: string;
  averageOutputTokens: string;
  taskType: TaskType | "";
  qualityRequirement: QualityRequirement | "";
  repeatedPrefixPercentage: string;
  batchEligiblePercentage: string;
  inferredFields: ExtractableFieldKey[];
  confirmedInferredFields: ExtractableFieldKey[];
  missingFields: ExtractableFieldKey[];
  notes: string[];
  modelMatch: ModelMatchResult;
}

export function createReviewCandidate(
  parsed: ParsedExtractionCandidate,
  id: string = parsed.tempId
): ReviewCandidate {
  const { extracted, modelMatch } = parsed;
  const missingSet = new Set<ExtractableFieldKey>(extracted.missingFields);

  if (!modelMatch.provider) missingSet.add("provider");
  if (!modelMatch.model) missingSet.add("model");
  if (extracted.requestsPerMonth === null) missingSet.add("requestsPerMonth");
  if (extracted.averageInputTokens === null) missingSet.add("averageInputTokens");
  if (extracted.averageOutputTokens === null) missingSet.add("averageOutputTokens");
  if (extracted.taskType === null) missingSet.add("taskType");
  if (extracted.qualityRequirement === null) missingSet.add("qualityRequirement");
  if (extracted.repeatedPrefixPercentage === null) {
    missingSet.add("repeatedPrefixPercentage");
  }
  if (extracted.batchEligiblePercentage === null) {
    missingSet.add("batchEligiblePercentage");
  }

  return {
    id,
    name: extracted.name ?? "",
    provider: modelMatch.provider ?? "",
    model: modelMatch.model ?? "",
    requestsPerMonth:
      extracted.requestsPerMonth !== null
        ? String(extracted.requestsPerMonth)
        : "",
    averageInputTokens:
      extracted.averageInputTokens !== null
        ? String(extracted.averageInputTokens)
        : "",
    averageOutputTokens:
      extracted.averageOutputTokens !== null
        ? String(extracted.averageOutputTokens)
        : "",
    taskType: extracted.taskType ?? "",
    qualityRequirement: extracted.qualityRequirement ?? "",
    repeatedPrefixPercentage:
      extracted.repeatedPrefixPercentage !== null
        ? String(extracted.repeatedPrefixPercentage)
        : "",
    batchEligiblePercentage:
      extracted.batchEligiblePercentage !== null
        ? String(extracted.batchEligiblePercentage)
        : "",
    inferredFields: [...new Set(extracted.inferredFields)],
    confirmedInferredFields: [],
    missingFields: Array.from(missingSet),
    notes: extracted.notes,
    modelMatch,
  };
}

export function getUnconfirmedInferredFields(
  candidate: ReviewCandidate
): ExtractableFieldKey[] {
  return candidate.inferredFields.filter(
    (field) => !candidate.confirmedInferredFields.includes(field)
  );
}

export function validateReviewCandidate(
  candidate: ReviewCandidate
): ReturnType<typeof workloadSchema.safeParse> {
  const numeric = (value: string) =>
    value.trim() === "" ? undefined : Number(value);

  const payload: Record<string, unknown> = {
    id: candidate.id,
    name: candidate.name.trim() || undefined,
    provider: candidate.provider,
    model: candidate.model,
    requestsPerMonth: numeric(candidate.requestsPerMonth),
    averageInputTokens: numeric(candidate.averageInputTokens),
    averageOutputTokens: numeric(candidate.averageOutputTokens),
    taskType: candidate.taskType || undefined,
    qualityRequirement: candidate.qualityRequirement || undefined,
    repeatedPrefixPercentage: numeric(candidate.repeatedPrefixPercentage),
    batchEligiblePercentage: numeric(candidate.batchEligiblePercentage),
    inferredFields:
      candidate.inferredFields.length > 0 ? candidate.inferredFields : undefined,
  };

  return workloadSchema.safeParse(payload);
}

export function isCandidateReadyToAdd(candidate: ReviewCandidate): boolean {
  if (getUnconfirmedInferredFields(candidate).length > 0) {
    return false;
  }
  return validateReviewCandidate(candidate).success;
}

export function reviewCandidateToDraft(
  candidate: ReviewCandidate,
  newId: string
): Draft {
  const parsed = validateReviewCandidate(candidate);
  if (!parsed.success) {
    throw new Error("Cannot convert an incomplete or invalid candidate to Draft.");
  }

  const workload = parsed.data;
  return {
    id: newId,
    name: workload.name ?? "",
    provider: workload.provider,
    model: workload.model,
    requestsPerMonth: String(workload.requestsPerMonth),
    averageInputTokens: String(workload.averageInputTokens),
    averageOutputTokens: String(workload.averageOutputTokens),
    taskType: workload.taskType,
    qualityRequirement: workload.qualityRequirement,
    repeatedPrefixPercentage: String(workload.repeatedPrefixPercentage),
    batchEligiblePercentage: String(workload.batchEligiblePercentage),
    inferredFields: workload.inferredFields,
  };
}
