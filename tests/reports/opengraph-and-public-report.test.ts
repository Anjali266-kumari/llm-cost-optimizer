import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { optimizeAllWorkloads } from "../../src/lib/cost-engine/optimizeWorkload";
import {
  buildOpenGraphImageSummary,
  buildPublicReportMetadataSummary,
} from "../../src/lib/reports/publicReportHelpers";
import { REPORT_SCHEMA_VERSION } from "../../src/schemas/report";
import type { Workload } from "../../src/types/workload";

const pricedWorkload: Workload = {
  id: "w-og-1",
  name: "Customer Assistant",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: 100_000,
  averageInputTokens: 2_000,
  averageOutputTokens: 500,
  taskType: "chat",
  qualityRequirement: "good_enough",
  repeatedPrefixPercentage: 40,
  batchEligiblePercentage: 20,
};

const unpricedWorkload: Workload = {
  id: "w-og-2",
  name: "Unpriced Edge Model",
  provider: "groq",
  model: "llama-3.1-8b-instant",
  requestsPerMonth: 20_000,
  averageInputTokens: 1_000,
  averageOutputTokens: 250,
  taskType: "chat",
  qualityRequirement: "cheapest",
  repeatedPrefixPercentage: 0,
  batchEligiblePercentage: 0,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("public report metadata & Open Graph summary helpers", () => {
  it("shows Potential annual savings from validated snapshot when coverage is complete", () => {
    const results = optimizeAllWorkloads([pricedWorkload]);
    const loaded = {
      status: "found" as const,
      report: {
        id: "validReportId1234567",
        schemaVersion: REPORT_SCHEMA_VERSION,
        workloads: [pricedWorkload],
        results,
        pricingCheckedAt: "2026-12-11",
        createdAt: "2026-12-12T12:00:00.000Z",
      },
    };

    const og = buildOpenGraphImageSummary(loaded);
    expect(og.isCompleteCoverage).toBe(true);
    expect(og.eyebrow).toBe("POTENTIAL ANNUAL SAVINGS");
    expect(og.headline).toMatch(/^\$/);
    expect(og.subtitle).toContain("1 workload");

    const meta = buildPublicReportMetadataSummary(loaded);
    expect(meta.title).toContain("Potential Annual Savings");
    expect(meta.description).not.toContain("@");
  });

  it("handles partial and zero-priced coverage neutrally without misleading savings", () => {
    const partialResults = optimizeAllWorkloads([
      pricedWorkload,
      unpricedWorkload,
    ]);
    const partialOg = buildOpenGraphImageSummary({
      status: "found",
      report: {
        id: "partialReportId12345",
        schemaVersion: REPORT_SCHEMA_VERSION,
        workloads: [pricedWorkload, unpricedWorkload],
        results: partialResults,
        pricingCheckedAt: "2026-12-11",
        createdAt: "2026-12-12T12:00:00.000Z",
      },
    });
    expect(partialOg.isCompleteCoverage).toBe(false);
    expect(partialOg.headline).toBe("Incomplete pricing coverage");
    expect(partialOg.subtitle).toContain("1 of 2 workloads priced");

    const zeroPricedResults = optimizeAllWorkloads([unpricedWorkload]);
    const zeroOg = buildOpenGraphImageSummary({
      status: "found",
      report: {
        id: "unpricedReportId1234",
        schemaVersion: REPORT_SCHEMA_VERSION,
        workloads: [unpricedWorkload],
        results: zeroPricedResults,
        pricingCheckedAt: "2026-12-11",
        createdAt: "2026-12-12T12:00:00.000Z",
      },
    });
    expect(zeroOg.isCompleteCoverage).toBe(false);
    expect(zeroOg.subtitle).toContain("0 of 1 workload");
  });

  it("returns neutral unavailable summary for missing or invalid reports", () => {
    const og = buildOpenGraphImageSummary({ status: "not_found" });
    expect(og.isCompleteCoverage).toBe(false);
    expect(og.headline).toBe("Saved report unavailable");

    const meta = buildPublicReportMetadataSummary({ status: "invalid_id" });
    expect(meta.title).toContain("Report Unavailable");
  });
});
