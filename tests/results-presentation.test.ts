import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  optimizeAllWorkloads,
  type PortfolioOptimizationResult,
} from "../src/lib/cost-engine/optimizeWorkload";
import {
  buildLeverChartRows,
  classifyPortfolioOpportunity,
  collectUniquePricingSources,
  formatCurrency,
  formatSavingsPercentage,
} from "../src/lib/results/presentation";
import ResultsOverview from "../src/components/results/ResultsOverview";
import OpportunityMessage from "../src/components/results/OpportunityMessage";
import SavingsBreakdown from "../src/components/results/SavingsBreakdown";
import ModelComparison from "../src/components/results/ModelComparison";
import AnalysisResults from "../src/components/AnalysisResults";
import type { Workload } from "../src/types/workload";
import type { ModelPricing } from "../src/types/pricing";
import type { ModelTiers } from "../src/types/model";

const sampleWorkload: Workload = {
  id: "w-1",
  name: "Support Assistant",
  provider: "a",
  model: "large",
  requestsPerMonth: 100_000,
  averageInputTokens: 2000,
  averageOutputTokens: 500,
  taskType: "chat",
  qualityRequirement: "cheapest",
  repeatedPrefixPercentage: 60,
  batchEligiblePercentage: 40,
};

const largePrice: ModelPricing = {
  provider: "a",
  modelId: "large",
  inputPerMillion: 10,
  outputPerMillion: 20,
  cachedInputPerMillion: 2,
  batchInputPerMillion: 5,
  batchOutputPerMillion: 10,
  sourceUrl: "https://example.com/large",
  checkedAt: "2026-12-11",
};

const smallPrice: ModelPricing = {
  provider: "a",
  modelId: "small",
  inputPerMillion: 2,
  outputPerMillion: 4,
  cachedInputPerMillion: 0.4,
  batchInputPerMillion: 1,
  batchOutputPerMillion: 2,
  sourceUrl: "https://example.com/small",
  checkedAt: "2026-12-11",
};

const tiers: ModelTiers[] = [
  {
    provider: "a",
    modelId: "large",
    tiers: {
      chat: "frontier",
      classification: "frontier",
      summarization: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier",
    },
  },
  {
    provider: "a",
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

function makePortfolioResult(
  overrides: Partial<PortfolioOptimizationResult> = {}
): PortfolioOptimizationResult {
  return {
    workloads: [],
    totalCurrentMonthlyCost: 500,
    totalOptimizedMonthlyCost: 300,
    totalMonthlySavings: 200,
    totalAnnualSavings: 2400,
    leverSavings: {
      modelSwitch: 100,
      caching: 30,
      batching: 20,
      routing: 0,
      meterline: 50,
    },
    complete: true,
    pricedCount: 1,
    unpricedCount: 0,
    warnings: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("results presentation logic and components", () => {
  it("renders complete portfolio summary with engine values and fictional discount label", () => {
    const result = optimizeAllWorkloads(
      [sampleWorkload],
      [largePrice, smallPrice],
      tiers
    );
    const html = renderToStaticMarkup(
      createElement(ResultsOverview, { result, totalWorkloads: 1 })
    );

    expect(html).toContain(formatCurrency(result.totalCurrentMonthlyCost));
    expect(html).toContain(formatCurrency(result.totalOptimizedMonthlyCost));
    expect(html).toContain(formatCurrency(result.totalMonthlySavings));
    expect(html).toContain(formatCurrency(result.totalAnnualSavings));
    expect(html).toContain("fictional assignment assumption");
    expect(collectUniquePricingSources(result)).toHaveLength(2);
  });

  it("handles zero baseline safely without NaN or Infinity", () => {
    expect(formatSavingsPercentage(0, 0)).toBeNull();
    expect(formatSavingsPercentage(10, 0)).toBeNull();

    const zeroResult = optimizeAllWorkloads(
      [
        {
          ...sampleWorkload,
          averageInputTokens: 0,
          averageOutputTokens: 0,
        },
      ],
      [largePrice, smallPrice],
      tiers
    );
    const html = renderToStaticMarkup(
      createElement(ResultsOverview, { result: zeroResult, totalWorkloads: 1 })
    );
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("Infinity");
    expect(html).toContain("Zero baseline spend entered ($0.00)");
  });

  it("identifies partial coverage and suppresses whole-portfolio threshold messages", () => {
    const unpricedWorkload: Workload = {
      ...sampleWorkload,
      id: "w-unpriced",
      name: "Unpriced Llama",
      provider: "groq",
      model: "llama-3.1-8b-instant",
    };

    const partialHigh = makePortfolioResult({
      complete: false,
      pricedCount: 1,
      unpricedCount: 1,
      totalMonthlySavings: 5000,
      workloads: [
        {
          ok: false,
          workloadId: "w-unpriced",
          warning: "Pricing unavailable for groq / llama-3.1-8b-instant.",
        },
      ],
    });
    expect(classifyPortfolioOpportunity(partialHigh).state).toBe(
      "partial_coverage"
    );

    const partialLow = makePortfolioResult({
      complete: false,
      pricedCount: 1,
      unpricedCount: 1,
      totalMonthlySavings: 10,
      workloads: partialHigh.workloads,
    });
    expect(classifyPortfolioOpportunity(partialLow).state).toBe(
      "partial_coverage"
    );

    const html = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: partialHigh,
        workloads: [sampleWorkload, unpricedWorkload],
      })
    );
    expect(html).toContain("Partial results: 1 of 2 workloads priced");
    expect(html).toContain("#workload-card-w-unpriced");
    expect(html).not.toContain("HIGH SAVINGS POTENTIAL");
    expect(html).not.toContain('id="price-alert-email"');

    const partialLowHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: partialLow,
        workloads: [sampleWorkload, unpricedWorkload],
      })
    );
    expect(partialLowHtml).not.toContain('id="price-alert-email"');
    expect(partialLowHtml).not.toContain("Identified savings are under $50/month");
  });

  it("renders an informative empty state instead of $0.00 KPI cards when all workloads are unpriced", () => {
    const unpricedOnly: Workload = {
      ...sampleWorkload,
      id: "w-none",
      name: "Groq 8B",
      provider: "groq",
      model: "llama-3.1-8b-instant",
    };
    const html = renderToStaticMarkup(
      createElement(AnalysisResults, { workloads: [unpricedOnly] })
    );
    expect(html).toContain("No priced workloads available to calculate");
    expect(html).toContain("Excluded from portfolio totals (not treated as $0.00)");
    expect(html).not.toContain("ESTIMATED CURRENT SPEND");
    expect(html).not.toContain("Incremental savings by optimization lever");
  });

  it("builds savings chart rows directly from the sequential engine ledger", () => {
    const result = optimizeAllWorkloads(
      [sampleWorkload],
      [largePrice, smallPrice],
      tiers
    );
    const rows = buildLeverChartRows(
      result.leverSavings,
      result.totalMonthlySavings
    );

    expect(rows.map((r) => r.step)).toEqual([1, 2, 3, 4, 5]);
    expect(rows[0].amount).toBeCloseTo(result.leverSavings.modelSwitch);
    expect(rows[1].amount).toBeCloseTo(result.leverSavings.caching);
    expect(rows[2].amount).toBeCloseTo(result.leverSavings.batching);
    expect(rows[3].amount).toBeCloseTo(result.leverSavings.routing);
    expect(rows[4].amount).toBeCloseTo(result.leverSavings.meterline);
    expect(rows[4].isHypothetical).toBe(true);
    expect(rows[4].label).toContain("hypothetical 20%");

    const chartHtml = renderToStaticMarkup(
      createElement(SavingsBreakdown, {
        leverSavings: result.leverSavings,
        totalMonthlySavings: result.totalMonthlySavings,
        pricedCount: 1,
      })
    );
    expect(chartHtml).toContain(formatCurrency(result.leverSavings.modelSwitch));
    expect(chartHtml).toContain("Hypothetical");
  });

  it("handles fewer than three model options and does not label expensive options as savings", () => {
    const options = [
      {
        provider: "a",
        modelId: "small",
        qualityTier: "economy" as const,
        monthlyCost: 600,
        annualCost: 7200,
        monthlySavingsVsCurrent: 0,
        savingsPercentage: 0,
        tradeoff: "Current baseline model.",
      },
      {
        provider: "a",
        modelId: "large",
        qualityTier: "frontier" as const,
        monthlyCost: 3000,
        annualCost: 36000,
        monthlySavingsVsCurrent: -2400,
        savingsPercentage: -400,
        tradeoff: "Higher estimated spend than current model.",
      },
    ];

    const html = renderToStaticMarkup(
      createElement(ModelComparison, {
        options,
        currentProvider: "a",
        currentModelId: "small",
      })
    );
    expect(html).toContain("Current model");
    expect(html).toContain("Costs more");
    expect(html).toContain("+$2,400.00/mo more");
    expect(html).not.toContain("Save $2,400");
  });

  it("enforces exact $50 and $1,000 boundaries for complete portfolios", () => {
    expect(
      classifyPortfolioOpportunity(
        makePortfolioResult({ totalMonthlySavings: 49.99 })
      ).state
    ).toBe("low_or_efficient");

    expect(
      classifyPortfolioOpportunity(
        makePortfolioResult({ totalMonthlySavings: 50 })
      ).state
    ).toBe("moderate_savings");

    expect(
      classifyPortfolioOpportunity(
        makePortfolioResult({ totalMonthlySavings: 1000 })
      ).state
    ).toBe("moderate_savings");

    expect(
      classifyPortfolioOpportunity(
        makePortfolioResult({ totalMonthlySavings: 1000.01 })
      ).state
    ).toBe("high_savings");
  });

  it("treats zero non-Meterline savings as already efficient and renders honest future price-alert signup", () => {
    const efficientResult = makePortfolioResult({
      totalCurrentMonthlyCost: 400,
      totalOptimizedMonthlyCost: 320,
      totalMonthlySavings: 80,
      leverSavings: {
        modelSwitch: 0,
        caching: 0,
        batching: 0,
        routing: 0,
        meterline: 80,
      },
    });
    const classified = classifyPortfolioOpportunity(efficientResult);
    expect(classified.isAlreadyEfficient).toBe(true);
    expect(classified.state).toBe("low_or_efficient");

    const lowHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: efficientResult,
        workloads: [{ ...sampleWorkload, provider: "openai", model: "GPT-4o mini" }],
      })
    );
    expect(lowHtml).toContain("Tell me when prices drop for my stack");
    expect(lowHtml).toContain("Future price-alert waitlist");
    expect(lowHtml).toContain("Automated background price monitoring and alert emails are");
    expect(lowHtml).toContain("not active yet");
    expect(lowHtml).toContain('id="price-alert-email"');
    expect(lowHtml).toContain("OpenAI / GPT-4o mini");

    // Read-only public report mode must not expose interactive signup inputs
    const publicLowHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: efficientResult,
        workloads: [{ ...sampleWorkload, provider: "openai", model: "GPT-4o mini" }],
        allowPriceAlertSignup: false,
      })
    );
    expect(publicLowHtml).not.toContain("<input");

    const highHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: makePortfolioResult({
          totalMonthlySavings: 1200,
          leverSavings: {
            modelSwitch: 800,
            caching: 100,
            batching: 50,
            routing: 0,
            meterline: 250,
          },
        }),
        workloads: [sampleWorkload],
      })
    );
    expect(highHtml).toContain("fictional assignment assumption");
    expect(highHtml).toContain("Request a call");
    expect(highHtml).not.toContain("Book a call");
    expect(highHtml).not.toContain("Email us");

    // Stale high-savings results must hide "Request a call" until recalculated
    const staleHighHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: makePortfolioResult({
          totalMonthlySavings: 1200,
        }),
        workloads: [sampleWorkload],
        isStale: true,
      })
    );
    expect(staleHighHtml).not.toContain("Request a call");
    expect(staleHighHtml).toContain("Recalculate above");

    // Read-only public report mode must not show "Request a call"
    const publicHighHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: makePortfolioResult({
          totalMonthlySavings: 1200,
        }),
        workloads: [sampleWorkload],
        allowCallRequest: false,
      })
    );
    expect(publicHighHtml).not.toContain("Request a call");

    // Exact $1,000/month is not strictly greater than $1,000
    const boundaryHighHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: makePortfolioResult({
          totalMonthlySavings: 1000,
        }),
        workloads: [sampleWorkload],
      })
    );
    expect(boundaryHighHtml).not.toContain("Request a call");

    // Partial coverage > $1,000 must not show "Request a call"
    const partialHighHtml = renderToStaticMarkup(
      createElement(OpportunityMessage, {
        result: makePortfolioResult({
          totalMonthlySavings: 1500,
          complete: false,
          pricedCount: 1,
          unpricedCount: 1,
        }),
        workloads: [sampleWorkload],
      })
    );
    expect(partialHighHtml).not.toContain("Request a call");
  });

  it("renders stale banner when workloads changed since calculation", () => {
    const html = renderToStaticMarkup(
      createElement(AnalysisResults, {
        workloads: [{ ...sampleWorkload, provider: "openai", model: "GPT-4o" }],
        isStale: true,
        canRecalculate: true,
        onRecalculate: () => {},
      })
    );
    expect(html).toContain(
      "Your workloads changed since this estimate was calculated."
    );
    expect(html).toContain("Recalculate");
  });

  it("recalculates restored results with expired-price checks and surfaces pricing-change banner", () => {
    vi.setSystemTime(new Date("2027-01-02T12:00:00Z"));

    const html = renderToStaticMarkup(
      createElement(AnalysisResults, {
        workloads: [
          {
            ...sampleWorkload,
            provider: "google",
            model: "gemini-3.8-flash",
          },
        ],
        isStale: false,
        isPricingOutdated: true,
        previousCalculatedDate: "2026-12-14",
        canRecalculate: true,
        onRecalculate: () => {},
      })
    );

    expect(html).toContain(
      "Provider pricing data or expiration status changed since your previous calculation (2026-12-14)."
    );
    expect(html).toContain("Recalculate");
    // Expired gemini-3.8-flash promotional rate (validThrough 2026-12-31) must be blocked on 2027-01-02
    expect(html).toContain("No priced workloads available to calculate");
    expect(html).toContain("expired after 2026-12-31 (UTC)");
  });
});
