import { describe, expect, it } from "vitest";
import {
  createReviewCandidate,
  isCandidateReadyToAdd,
  reviewCandidateToDraft,
  validateReviewCandidate,
  type ParsedExtractionCandidate,
} from "../../src/lib/ai/reviewMapping";
import { matchProviderAndModel } from "../../src/lib/ai/modelMatcher";
import { parseDraft, type Draft } from "../../src/components/WorkloadList";

function makeParsed(
  overrides: Partial<ParsedExtractionCandidate["extracted"]> = {}
): ParsedExtractionCandidate {
  const extracted: ParsedExtractionCandidate["extracted"] = {
    name: "Customer support",
    providerText: "OpenAI",
    modelText: "GPT-4o",
    requestsPerMonth: 40000,
    averageInputTokens: 2000,
    averageOutputTokens: 500,
    taskType: "chat",
    qualityRequirement: null,
    repeatedPrefixPercentage: null,
    batchEligiblePercentage: null,
    inferredFields: ["taskType"],
    missingFields: [
      "qualityRequirement",
      "repeatedPrefixPercentage",
      "batchEligiblePercentage",
    ],
    notes: [],
    ...overrides,
  };

  return {
    tempId: "cand-1",
    extracted,
    modelMatch: matchProviderAndModel(
      extracted.providerText,
      extracted.modelText
    ),
  };
}

describe("review mapping and workload integration", () => {
  it("keeps missing percentages blank instead of defaulting to 0", () => {
    const review = createReviewCandidate(makeParsed());
    expect(review.repeatedPrefixPercentage).toBe("");
    expect(review.batchEligiblePercentage).toBe("");
    expect(review.qualityRequirement).toBe("");
    expect(isCandidateReadyToAdd(review)).toBe(false);
    expect(validateReviewCandidate(review).success).toBe(false);
  });

  it("requires confirmation of inferred fields and blocks invalid candidates", () => {
    const parsed = makeParsed({
      qualityRequirement: "good_enough",
      repeatedPrefixPercentage: 60,
      batchEligiblePercentage: 25,
      inferredFields: ["taskType"],
      missingFields: [],
    });

    const review = createReviewCandidate(parsed);
    // Schema itself passes, but inferredFields still requires user confirmation.
    expect(validateReviewCandidate(review).success).toBe(true);
    expect(isCandidateReadyToAdd(review)).toBe(false);

    const confirmed = {
      ...review,
      confirmedInferredFields: [...review.inferredFields],
    };
    expect(isCandidateReadyToAdd(confirmed)).toBe(true);

    const draft = reviewCandidateToDraft(confirmed, "wl-new");
    expect(parseDraft(draft).success).toBe(true);
    expect(draft.inferredFields).toEqual(["taskType"]);
  });

  it("blocks ambiguous or unsupported models until user chooses a valid registry model", () => {
    const ambiguous = createReviewCandidate(
      makeParsed({
        providerText: "Anthropic",
        modelText: "Claude Sonnet",
        qualityRequirement: "good_enough",
        repeatedPrefixPercentage: 40,
        batchEligiblePercentage: 0,
        inferredFields: [],
        missingFields: [],
      })
    );

    expect(ambiguous.model).toBe("");
    expect(isCandidateReadyToAdd(ambiguous)).toBe(false);
    expect(() => reviewCandidateToDraft(ambiguous, "id-1")).toThrow();

    const resolved = {
      ...ambiguous,
      model: "claude-sonnet-5-5",
    };
    expect(isCandidateReadyToAdd(resolved)).toBe(true);
  });

  it("appends added workloads without overwriting existing ones and triggers stale detection", () => {
    const existingDraft: Draft = {
      id: "existing-1",
      name: "Existing Classifier",
      provider: "openai",
      model: "GPT-4o mini",
      requestsPerMonth: "10000",
      averageInputTokens: "500",
      averageOutputTokens: "100",
      taskType: "classification",
      qualityRequirement: "cheapest",
      repeatedPrefixPercentage: "0",
      batchEligiblePercentage: "0",
    };

    const existingParsed = parseDraft(existingDraft);
    if (!existingParsed.success) throw new Error("Expected valid existing draft");
    const previousAnalysis = [existingParsed.data];

    const readyReview = createReviewCandidate(
      makeParsed({
        qualityRequirement: "good_enough",
        repeatedPrefixPercentage: 60,
        batchEligiblePercentage: 30,
        inferredFields: [],
        missingFields: [],
      })
    );
    const addedDraft = reviewCandidateToDraft(readyReview, "added-2");

    const nextDrafts = [existingDraft, addedDraft];
    expect(nextDrafts).toHaveLength(2);
    expect(nextDrafts[0].id).toBe("existing-1");
    expect(nextDrafts[1].id).toBe("added-2");

    const nextValid = nextDrafts
      .map(parseDraft)
      .filter((r) => r.success)
      .map((r) => r.data);
    const isStale =
      JSON.stringify(previousAnalysis) !== JSON.stringify(nextValid);
    expect(isStale).toBe(true);
  });
});
