import { describe, expect, it } from "vitest";
import { workloadSchema } from "../src/schemas/workload";

const valid = {
  id: "1",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: 100,
  averageInputTokens: 200,
  averageOutputTokens: 50,
  taskType: "chat" as const,
  qualityRequirement: "good_enough" as const,
  repeatedPrefixPercentage: 60,
  batchEligiblePercentage: 30,
};

describe("workload validation", () => {
  it("accepts a valid workload", () => {
    expect(workloadSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts zero input and output tokens when requests are positive", () => {
    expect(
      workloadSchema.safeParse({
        ...valid,
        requestsPerMonth: 1,
        averageInputTokens: 0,
        averageOutputTokens: 0,
      }).success
    ).toBe(true);
  });

  it("rejects zero or negative requests", () => {
    expect(
      workloadSchema.safeParse({ ...valid, requestsPerMonth: 0 }).success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, requestsPerMonth: -1 }).success
    ).toBe(false);
  });

  it("rejects non-integer token or request counts", () => {
    expect(
      workloadSchema.safeParse({ ...valid, requestsPerMonth: 12.5 }).success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, averageInputTokens: 10.2 }).success
    ).toBe(false);
  });

  it("rejects negative token averages", () => {
    expect(
      workloadSchema.safeParse({ ...valid, averageInputTokens: -1 }).success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, averageOutputTokens: -5 }).success
    ).toBe(false);
  });

  it("rejects percentages outside 0-100", () => {
    expect(
      workloadSchema.safeParse({ ...valid, repeatedPrefixPercentage: 101 })
        .success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, batchEligiblePercentage: -1 })
        .success
    ).toBe(false);
  });

  it("rejects unsupported task types and quality requirements", () => {
    expect(
      workloadSchema.safeParse({ ...valid, taskType: "unknown" }).success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, qualityRequirement: "ultra" })
        .success
    ).toBe(false);
  });

  it("rejects incompatible provider/model pairs", () => {
    expect(
      workloadSchema.safeParse({ ...valid, provider: "anthropic" }).success
    ).toBe(false);
    expect(
      workloadSchema.safeParse({ ...valid, model: "nonexistent-model" }).success
    ).toBe(false);
  });
});
