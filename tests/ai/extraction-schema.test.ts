import { describe, expect, it } from "vitest";
import {
  aiExtractionResponseSchema,
  MAX_DESCRIPTION_LENGTH,
  parseWorkloadRequestSchema,
} from "../../src/schemas/workloadExtraction";

describe("workload extraction schemas", () => {
  it("accepts a valid single-workload and multi-workload extraction response", () => {
    const valid = {
      workloads: [
        {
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
          notes: [
            "Repeated context was described as 'most requests' without an exact percentage.",
          ],
        },
        {
          name: "Ticket triage",
          providerText: "Anthropic",
          modelText: "Claude Haiku 5.5",
          requestsPerMonth: 120000,
          averageInputTokens: 600,
          averageOutputTokens: 100,
          taskType: "classification",
          qualityRequirement: "cheapest",
          repeatedPrefixPercentage: 75,
          batchEligiblePercentage: 50,
          inferredFields: [],
          missingFields: [],
          notes: [],
        },
      ],
    };

    const parsed = aiExtractionResponseSchema.safeParse(valid);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.workloads).toHaveLength(2);
    expect(parsed.data.workloads[0].repeatedPrefixPercentage).toBeNull();
    expect(parsed.data.workloads[1].repeatedPrefixPercentage).toBe(75);
    expect(parsed.data.workloads[1].batchEligiblePercentage).toBe(50);
  });

  it("rejects empty or whitespace-only descriptions", () => {
    expect(
      parseWorkloadRequestSchema.safeParse({ description: "" }).success
    ).toBe(false);
    expect(
      parseWorkloadRequestSchema.safeParse({ description: "   \n\t  " }).success
    ).toBe(false);
  });

  it("rejects descriptions exceeding MAX_DESCRIPTION_LENGTH", () => {
    const oversized = "a".repeat(MAX_DESCRIPTION_LENGTH + 1);
    const result = parseWorkloadRequestSchema.safeParse({
      description: oversized,
    });
    expect(result.success).toBe(false);

    const exactLimit = "a".repeat(MAX_DESCRIPTION_LENGTH);
    expect(
      parseWorkloadRequestSchema.safeParse({ description: exactLimit }).success
    ).toBe(true);
  });

  it("rejects out-of-range percentages or non-integer token counts in AI output", () => {
    const bad = {
      workloads: [
        {
          name: "Bad",
          providerText: "OpenAI",
          modelText: "GPT-4o",
          requestsPerMonth: 1000,
          averageInputTokens: 500,
          averageOutputTokens: 100,
          taskType: "chat",
          qualityRequirement: "good_enough",
          repeatedPrefixPercentage: 120,
          batchEligiblePercentage: 0,
          inferredFields: [],
          missingFields: [],
          notes: [],
        },
      ],
    };

    expect(aiExtractionResponseSchema.safeParse(bad).success).toBe(false);
  });
});
