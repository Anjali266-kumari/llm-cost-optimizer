import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { baseCost } from "../../src/lib/cost-engine/baseCost";
import { caching } from "../../src/lib/cost-engine/caching";
import { batching } from "../../src/lib/cost-engine/batching";
import { routing } from "../../src/lib/cost-engine/routing";
import { modelRecommendations } from "../../src/lib/recommendations/modelRecommendations";
import {
  optimizeAllWorkloads,
  optimizeWorkload,
} from "../../src/lib/cost-engine/optimizeWorkload";
import type { Workload } from "../../src/types/workload";
import type { ModelPricing } from "../../src/types/pricing";
import type { ModelTiers } from "../../src/types/model";

import {
  findModelPricing,
  getUtcTodayIso,
  isPricingCurrent,
} from "../../src/data/pricing";
import { isKnownProviderModel } from "../../src/data/providers";

// Synthetic test fixture prices — not researched provider rates.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});
const w: Workload = {
  id: "1",
  provider: "a",
  model: "large",
  requestsPerMonth: 100_000,
  averageInputTokens: 2000,
  averageOutputTokens: 500,
  taskType: "classification",
  qualityRequirement: "cheapest",
  repeatedPrefixPercentage: 60,
  batchEligiblePercentage: 40,
};

const large: ModelPricing = {
  provider: "a",
  modelId: "large",
  inputPerMillion: 10,
  outputPerMillion: 20,
  cachedInputPerMillion: 2,
  batchInputPerMillion: 5,
  batchOutputPerMillion: 10,
  sourceUrl: "test",
  checkedAt: "2026-12-13",
};

const medium: ModelPricing = {
  ...large,
  modelId: "medium",
  inputPerMillion: 5,
  outputPerMillion: 10,
  cachedInputPerMillion: 1,
  batchInputPerMillion: 2.5,
  batchOutputPerMillion: 5,
};

const cheap: ModelPricing = {
  ...large,
  modelId: "small",
  inputPerMillion: 2,
  outputPerMillion: 4,
  cachedInputPerMillion: 0.4,
  batchInputPerMillion: 1,
  batchOutputPerMillion: 2,
};

const budget: ModelPricing = {
  ...large,
  modelId: "tiny",
  inputPerMillion: 1,
  outputPerMillion: 2,
  cachedInputPerMillion: 0.2,
  batchInputPerMillion: 0.5,
  batchOutputPerMillion: 1,
};

const makeTier = (
  modelId: string,
  t: "frontier" | "strong" | "economy"
): ModelTiers => ({
  modelId,
  tiers: {
    chat: t,
    classification: t,
    summarization: t,
    code_generation: t,
    rag_qa: t,
    agentic: t,
  },
});

const tiers = [
  makeTier("large", "frontier"),
  makeTier("medium", "strong"),
  makeTier("small", "economy"),
  makeTier("tiny", "economy"),
];

describe("cost engine", () => {
  it("calculates input and output costs independently with monthly and annual totals", () => {
    const b = baseCost(w, large);
    expect(b.monthlyInputTokens).toBe(200_000_000);
    expect(b.monthlyOutputTokens).toBe(50_000_000);
    expect(b.inputCost).toBe(2000);
    expect(b.outputCost).toBe(1000);
    expect(b.monthlyCost).toBe(3000);
    expect(b.annualCost).toBe(36_000);
  });

  it("handles zero and very large valid usage volumes", () => {
    const zeroTokens: Workload = {
      ...w,
      requestsPerMonth: 1,
      averageInputTokens: 0,
      averageOutputTokens: 0,
    };
    const zeroResult = optimizeWorkload(zeroTokens, [large, cheap], tiers);
    if (!zeroResult.ok) throw new Error("Expected priced result");
    expect(zeroResult.current.monthlyCost).toBe(0);
    expect(zeroResult.optimized.monthlyCost).toBe(0);
    expect(zeroResult.savings.percentage).toBe(0);

    const highVolume: Workload = {
      ...w,
      requestsPerMonth: 10_000_000,
      averageInputTokens: 4000,
      averageOutputTokens: 1000,
    };
    const highBase = baseCost(highVolume, large);
    expect(highBase.monthlyInputTokens).toBe(40_000_000_000);
    expect(highBase.inputCost).toBe(400_000);
    expect(highBase.outputCost).toBe(200_000);
    expect(highBase.annualCost).toBe(7_200_000);
  });

  it("calculates caching for 0%, 60%, and 100% repeated prefix", () => {
    const c60 = caching(w, large);
    expect(c60.supported).toBe(true);
    expect(c60.cachedTokens).toBe(120_000_000);
    expect(c60.uncachedTokens).toBe(80_000_000);
    expect(c60.optimizedInputCost).toBe(1040);
    expect(c60.savings).toBe(960);

    const c0 = caching({ ...w, repeatedPrefixPercentage: 0 }, large);
    expect(c0.savings).toBe(0);
    expect(c0.cachedTokens).toBe(0);

    const c100 = caching({ ...w, repeatedPrefixPercentage: 100 }, large);
    expect(c100.cachedTokens).toBe(200_000_000);
    expect(c100.optimizedInputCost).toBe(400);
    expect(c100.savings).toBe(1600);
  });

  it("returns zero savings when caching is unsupported", () => {
    const noCache: ModelPricing = {
      ...large,
      cachedInputPerMillion: undefined,
    };
    const c = caching(w, noCache);
    expect(c.supported).toBe(false);
    expect(c.savings).toBe(0);
    expect(c.optimizedInputCost).toBe(c.originalInputCost);
  });

  it("batches eligible traffic for 0%, 40%, and 100% without double counting cache", () => {
    const b40 = batching(w, large);
    expect(b40.supported).toBe(true);
    expect(b40.batchEligibleRequests).toBe(40_000);
    expect(b40.realtimeRequests).toBe(60_000);
    expect(b40.costBeforeBatch).toBe(2040);
    expect(b40.savings).toBeCloseTo(216);
    expect(b40.costAfterBatch).toBeCloseTo(1824);

    const b0 = batching({ ...w, batchEligiblePercentage: 0 }, large);
    expect(b0.savings).toBe(0);
    expect(b0.costAfterBatch).toBe(b0.costBeforeBatch);

    const b100 = batching({ ...w, batchEligiblePercentage: 100 }, large);
    expect(b100.batchEligibleRequests).toBe(100_000);
    expect(b100.costAfterBatch).toBeCloseTo(1500);
  });

  it("returns zero savings when batch pricing is unsupported", () => {
    const noBatch: ModelPricing = {
      ...large,
      batchInputPerMillion: undefined,
      batchOutputPerMillion: undefined,
    };
    const b = batching(w, noBatch);
    expect(b.supported).toBe(false);
    expect(b.savings).toBe(0);
    expect(b.costAfterBatch).toBe(b.costBeforeBatch);
  });

  it("filters candidates by frontier quality requirement", () => {
    const frontierOptions = modelRecommendations(
      { ...w, qualityRequirement: "frontier" },
      [large, medium, cheap],
      tiers,
      3000
    );
    expect(frontierOptions.map((o) => o.modelId)).toEqual(["large"]);
  });

  it("sorts eligible models by monthly cost and returns up to three in optimization", () => {
    const sorted = modelRecommendations(
      w,
      [large, medium, cheap, budget],
      tiers,
      3000
    );
    expect(sorted.map((o) => o.modelId)).toEqual([
      "tiny",
      "small",
      "medium",
      "large",
    ]);

    const result = optimizeWorkload(
      w,
      [large, medium, cheap, budget],
      tiers
    );
    if (!result.ok) throw new Error("Expected priced result");
    expect(result.topModelOptions).toHaveLength(3);
    expect(result.topModelOptions.map((o) => o.modelId)).toEqual([
      "tiny",
      "small",
      "medium",
    ]);
  });

  it("routes a weighted fraction of eligible requests and skips tasks without defensible split", () => {
    const r = routing(w, large, [large, cheap], tiers);
    expect(r.applicable).toBe(true);
    expect(r.easyTrafficPercentage).toBe(70);
    expect(r.costAfterRouting).toBeCloseTo(
      r.costBeforeRouting * 0.3 + batching(w, cheap).costAfterBatch * 0.7
    );

    const chatRouting = routing(
      { ...w, taskType: "chat" },
      large,
      [large, cheap],
      tiers
    );
    expect(chatRouting.applicable).toBe(false);
    expect(chatRouting.savings).toBe(0);
    expect(chatRouting.assumption.length).toBeGreaterThan(10);

    // Routing never routes to an economy model when qualityRequirement is frontier
    const frontierRouting = routing(
      { ...w, qualityRequirement: "frontier" },
      large,
      [large, cheap],
      tiers
    );
    expect(frontierRouting.applicable).toBe(false);
    expect(frontierRouting.savings).toBe(0);
  });

  it("never double counts savings across levers", () => {
    const r = optimizeWorkload(w, [large, cheap], tiers);
    if (!r.ok) throw new Error("Expected priced result");
    const totalFromLevers = Object.values(r.leverSavings).reduce(
      (a, b) => a + b,
      0
    );
    expect(totalFromLevers).toBeCloseTo(
      r.current.monthlyCost - r.optimized.monthlyCost
    );
    expect(r.optimized.monthlyCost).toBeGreaterThanOrEqual(0);
  });

  it("evaluates caching and batching on the selected model and preserves invariant when all 5 levers fire", () => {
    // baseCost(w): 200M input, 50M output
    // large: $3000 base
    // medium: $1500 base (wins modelSwitch), caching saves $480, batching saves $108
    // cacheSpecialist: $1540 base (higher baseCost than medium's $1500, so not picked by modelSwitch),
    // but $0.05 cached input makes its post-batch cost ($861.20) lower than medium ($912) so routing picks it!
    const cacheSpecialist: ModelPricing = {
      provider: "a",
      modelId: "cache-specialist",
      inputPerMillion: 5.2,
      outputPerMillion: 10,
      cachedInputPerMillion: 0.05,
      batchInputPerMillion: 2.6,
      batchOutputPerMillion: 5,
      sourceUrl: "test",
      checkedAt: "2026-12-13",
    };
    const allTiers = [...tiers, makeTier("cache-specialist", "strong")];

    const r = optimizeWorkload(w, [large, medium, cacheSpecialist], allTiers);
    if (!r.ok) throw new Error("Expected priced result");

    expect(r.recommendedModelId).toBe("medium");
    expect(r.leverSavings.modelSwitch).toBeCloseTo(1500);
    expect(r.leverSavings.caching).toBeCloseTo(caching(w, medium).savings);
    expect(r.leverSavings.batching).toBeCloseTo(batching(w, medium).savings);
    expect(r.leverSavings.routing).toBeGreaterThan(0);
    expect(r.leverSavings.meterline).toBeGreaterThan(0);

    const totalFromLevers = Object.values(r.leverSavings).reduce(
      (a, b) => a + b,
      0
    );
    expect(totalFromLevers).toBeCloseTo(
      r.current.monthlyCost - r.optimized.monthlyCost
    );
  });

  it("applies task-specific quality tiers when filtering recommendations", () => {
    const taskSpecificTiers: ModelTiers[] = [
      makeTier("large", "frontier"),
      {
        modelId: "small",
        tiers: {
          chat: "economy",
          classification: "strong",
          summarization: "economy",
          code_generation: "economy",
          rag_qa: "economy",
          agentic: "economy",
        },
      },
    ];

    const classificationRecs = modelRecommendations(
      { ...w, taskType: "classification", qualityRequirement: "good_enough" },
      [large, cheap],
      taskSpecificTiers,
      3000
    );
    expect(classificationRecs.map((o) => o.modelId)).toEqual(["small", "large"]);

    const codeRecs = modelRecommendations(
      { ...w, taskType: "code_generation", qualityRequirement: "good_enough" },
      [large, cheap],
      taskSpecificTiers,
      3000
    );
    expect(codeRecs.map((o) => o.modelId)).toEqual(["large"]);
  });

  it("handles current model already being cheapest", () => {
    const r = optimizeWorkload(
      { ...w, model: "tiny" },
      [large, cheap, budget],
      tiers,
      0
    );
    if (!r.ok) throw new Error("Expected priced result");
    expect(r.recommendedModelId).toBe("tiny");
    expect(r.leverSavings.modelSwitch).toBe(0);
    expect(r.leverSavings.routing).toBe(0);
    expect(
      r.warnings.some((warning) => warning.includes("No cheaper eligible model"))
    ).toBe(true);
  });

  it("sums multiple workloads and marks incomplete coverage when any price is missing", () => {
    const completePortfolio = optimizeAllWorkloads(
      [w, { ...w, id: "2" }],
      [large, cheap],
      tiers
    );
    expect(completePortfolio.complete).toBe(true);
    expect(completePortfolio.pricedCount).toBe(2);
    expect(completePortfolio.unpricedCount).toBe(0);
    expect(completePortfolio.totalCurrentMonthlyCost).toBe(6000);
    expect(completePortfolio.totalMonthlySavings).toBeCloseTo(
      completePortfolio.workloads.reduce(
        (sum, item) => sum + (item.ok ? item.savings.monthly : 0),
        0
      )
    );

    const unpriced: Workload = { ...w, id: "3", provider: "missing", model: "x" };
    const incompletePortfolio = optimizeAllWorkloads(
      [w, unpriced],
      [large, cheap],
      tiers
    );
    expect(incompletePortfolio.complete).toBe(false);
    expect(incompletePortfolio.pricedCount).toBe(1);
    expect(incompletePortfolio.unpricedCount).toBe(1);
    expect(incompletePortfolio.totalCurrentMonthlyCost).toBe(3000);
    expect(incompletePortfolio.warnings).toHaveLength(1);
  });

  it("handles missing prices and unsupported optimizations gracefully", () => {
    expect(optimizeWorkload(w, [], tiers).ok).toBe(false);

    const plain: ModelPricing = {
      ...large,
      cachedInputPerMillion: undefined,
      batchInputPerMillion: undefined,
      batchOutputPerMillion: undefined,
    };
    const r = optimizeWorkload({ ...w, taskType: "chat" }, [plain], tiers, 0);
    if (!r.ok) throw new Error("Expected priced result");
    expect(r.savings.monthly).toBe(0);
    expect(r.warnings.length).toBeGreaterThan(1);
  });

  it("excludes expired and outdated pricing from baseline, recommendations, and routing, and warns on missing quality tiers", () => {
    const missingTierResult = optimizeWorkload(
      { ...w, model: "large" },
      [large],
      [],
      0,
      "2026-12-13"
    );
    expect(missingTierResult.ok).toBe(true);
    if (missingTierResult.ok) {
      expect(
        missingTierResult.warnings.some((msg) =>
          msg.includes("Quality tier unavailable for a / large")
        )
      ).toBe(true);
    }

    // Outdated baseline pricing (>90 days) returns unavailable rather than calculating a misleading baseline
    const oldBaseline = optimizeWorkload(
      { ...w, model: "large" },
      [{ ...large, checkedAt: "2026-01-01" }],
      tiers,
      0,
      "2026-12-13"
    );
    expect(oldBaseline.ok).toBe(false);
    if (!oldBaseline.ok) {
      expect(oldBaseline.warning).toContain("Pricing unavailable");
      expect(oldBaseline.warning).toContain("outdated");
    }

    // Expired promotional baseline pricing returns unavailable rather than calculating stale rates
    const expiredBaseline = optimizeWorkload(
      { ...w, model: "large" },
      [{ ...large, validThrough: "2026-12-31" }],
      tiers,
      0,
      "2027-01-02"
    );
    expect(expiredBaseline.ok).toBe(false);
    if (!expiredBaseline.ok) {
      expect(expiredBaseline.warning).toContain("Pricing unavailable");
      expect(expiredBaseline.warning).toContain("expired after 2026-12-31");
    }

    // Expired or outdated alternative models must NEVER appear in recommendations or routing
    const currentBase = { ...large, checkedAt: "2026-12-13" };
    const expiredCheap = {
      ...cheap,
      checkedAt: "2026-12-13",
      validThrough: "2026-12-31",
    };
    const staleMedium = {
      ...medium,
      checkedAt: "2026-01-01",
    };

    const recsOnExpiredDate = modelRecommendations(
      w,
      [currentBase, expiredCheap, staleMedium],
      tiers,
      3000,
      "2027-01-02"
    );
    expect(recsOnExpiredDate.map((o) => o.modelId)).toEqual(["large"]);

    const routeResult = routing(
      w,
      currentBase,
      [currentBase, expiredCheap, staleMedium],
      tiers,
      "2027-01-02"
    );
    expect(routeResult.applicable).toBe(false);
    expect(routeResult.easyModelId).toBeUndefined();

    const optWithStaleAlternatives = optimizeWorkload(
      w,
      [currentBase, expiredCheap, staleMedium],
      tiers,
      0,
      "2027-01-02"
    );
    expect(optWithStaleAlternatives.ok).toBe(true);
    if (optWithStaleAlternatives.ok) {
      expect(optWithStaleAlternatives.recommendedModelId).toBe("large");
      expect(optWithStaleAlternatives.topModelOptions.map((o) => o.modelId)).toEqual([
        "large",
      ]);
    }

    // Production Groq legacy model stays preserved for saved workloads with Contact Sales warning
    const legacyGroq = optimizeWorkload({
      ...w,
      provider: "groq",
      model: "llama-3.3-70b-versatile",
    });
    expect(legacyGroq.ok).toBe(false);
    if (!legacyGroq.ok) {
      expect(legacyGroq.warning).toContain("Pricing unavailable");
      expect(legacyGroq.warning).toContain("Contact Sales");
    }

    // UTC boundary tests: validThrough is inclusive through 23:59:59 UTC and expires at 00:00:00 UTC
    const promoEntry: ModelPricing = {
      ...large,
      checkedAt: "2026-12-13",
      validThrough: "2026-12-31",
    };
    expect(
      isPricingCurrent(promoEntry, getUtcTodayIso(new Date("2026-12-31T23:59:59Z")))
    ).toBe(true);
    expect(
      isPricingCurrent(promoEntry, getUtcTodayIso(new Date("2027-01-01T00:00:00Z")))
    ).toBe(false);

    // 90-day boundary in UTC: 2026-12-13 -> 2027-03-13 is day 90 (valid); 2027-03-14 is day 91 (outdated)
    expect(
      isPricingCurrent(large, getUtcTodayIso(new Date("2027-03-13T23:59:59Z")))
    ).toBe(true);
    expect(
      isPricingCurrent(large, getUtcTodayIso(new Date("2027-03-14T00:00:00Z")))
    ).toBe(false);

    // Malformed checkedAt or validThrough fails closed cleanly
    expect(
      isPricingCurrent({ ...large, checkedAt: "2026-02-30" }, "2026-12-13")
    ).toBe(false);

    // Verified Groq 50% prompt-cache rates & preserved Contact-Sales models
    const groq120 = findModelPricing("groq", "openai/gpt-oss-120b");
    expect(groq120?.cachedInputPerMillion).toBeCloseTo(0.165);
    const groq20 = findModelPricing("groq", "openai/gpt-oss-20b");
    expect(groq20?.cachedInputPerMillion).toBeCloseTo(0.085);
    expect(findModelPricing("groq", "llama-3.3-70b-versatile")).toBeUndefined();
    expect(isKnownProviderModel("groq", "llama-3.3-70b-versatile")).toBe(true);
    expect(findModelPricing("mistral", "mistral-large-latest")?.sourceUrl).toBe(
      "https://docs.mistral.ai/inference/pricing"
    );

    // Verified Mistral Ministral 3 3B (non-deprecated GA edge model)
    const ministral3b = findModelPricing("mistral", "ministral-3b-latest");
    expect(isKnownProviderModel("mistral", "ministral-3b-latest")).toBe(true);
    expect(ministral3b?.inputPerMillion).toBe(0.1);
    expect(ministral3b?.outputPerMillion).toBe(0.1);
    expect(ministral3b?.batchInputPerMillion).toBe(0.05);
    expect(ministral3b?.batchOutputPerMillion).toBe(0.05);
    expect(ministral3b?.cachedInputPerMillion).toBeUndefined();
    const ministralRes = optimizeWorkload(
      {
        ...w,
        id: "ministral-3b-check",
        provider: "mistral",
        model: "ministral-3b-latest",
        qualityRequirement: "cheapest",
        repeatedPrefixPercentage: 0,
        batchEligiblePercentage: 50,
      },
      undefined,
      undefined,
      undefined,
      "2026-12-14"
    );
    expect(ministralRes.ok).toBe(true);
    if (ministralRes.ok) {
      expect(ministralRes.current.monthlyCost).toBeCloseTo(25);
      expect(ministralRes.leverSavings.batching).toBeCloseTo(6.25);
    }
  });
});
