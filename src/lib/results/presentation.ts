import type {
  LeverSavings,
  PortfolioOptimizationResult,
  PricingSourceInfo,
  WorkloadOptimizationSuccess,
} from "../cost-engine/optimizeWorkload";

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function formatSavingsPercentage(
  savings: number,
  baseline: number
): string | null {
  if (!Number.isFinite(baseline) || baseline <= 0 || !Number.isFinite(savings)) {
    return null;
  }
  const pct = (savings / baseline) * 100;
  if (!Number.isFinite(pct)) return null;
  return `${pct.toFixed(1)}%`;
}

export type OpportunityState =
  | "empty_unpriced"
  | "partial_coverage"
  | "high_savings"
  | "low_or_efficient"
  | "moderate_savings";

export interface OpportunitySummary {
  state: OpportunityState;
  isAlreadyEfficient: boolean;
  nonMeterlineSavings: number;
}

const EPSILON = 0.005;

/**
 * Classifies portfolio threshold messaging strictly from complete results.
 * - OVER $1,000 means strictly greater than 1000.
 * - UNDER $50 means strictly less than 50 (or zero non-Meterline levers).
 */
export function classifyPortfolioOpportunity(
  result: PortfolioOptimizationResult
): OpportunitySummary {
  const nonMeterlineSavings =
    result.leverSavings.modelSwitch +
    result.leverSavings.caching +
    result.leverSavings.batching +
    result.leverSavings.routing;

  const isAlreadyEfficient =
    result.pricedCount > 0 && nonMeterlineSavings <= EPSILON;

  if (result.pricedCount === 0) {
    return {
      state: "empty_unpriced",
      isAlreadyEfficient: false,
      nonMeterlineSavings: 0,
    };
  }

  if (!result.complete) {
    return {
      state: "partial_coverage",
      isAlreadyEfficient,
      nonMeterlineSavings,
    };
  }

  if (result.totalMonthlySavings > 1000) {
    return {
      state: "high_savings",
      isAlreadyEfficient,
      nonMeterlineSavings,
    };
  }

  if (result.totalMonthlySavings < 50 || isAlreadyEfficient) {
    return {
      state: "low_or_efficient",
      isAlreadyEfficient,
      nonMeterlineSavings,
    };
  }

  return {
    state: "moderate_savings",
    isAlreadyEfficient,
    nonMeterlineSavings,
  };
}

export interface LeverChartRow {
  key: keyof LeverSavings;
  step: number;
  label: string;
  description: string;
  amount: number;
  barPercent: number;
  shareOfSavingsPercent: number;
  isHypothetical: boolean;
}

const leverMeta: Array<{
  key: keyof LeverSavings;
  step: number;
  label: string;
  description: string;
  isHypothetical: boolean;
}> = [
  {
    key: "modelSwitch",
    step: 1,
    label: "Model switch",
    description: "Cheapest eligible model meeting your quality tier",
    isHypothetical: false,
  },
  {
    key: "caching",
    step: 2,
    label: "Prompt caching",
    description: "Verified cache-read rate on repeated prefix tokens",
    isHypothetical: false,
  },
  {
    key: "batching",
    step: 3,
    label: "Batch processing",
    description: "Conservative non-stacked batch discount on async traffic",
    isHypothetical: false,
  },
  {
    key: "routing",
    step: 4,
    label: "Task routing",
    description: "Assumed easy-traffic split where defensible",
    isHypothetical: false,
  },
  {
    key: "meterline",
    step: 5,
    label: "Meterline discount (hypothetical 20%)",
    description: "Fictional assignment assumption on remaining spend",
    isHypothetical: true,
  },
];

export function buildLeverChartRows(
  leverSavings: LeverSavings,
  totalMonthlySavings: number
): LeverChartRow[] {
  const safeValues = leverMeta.map((meta) =>
    Math.max(0, Number.isFinite(leverSavings[meta.key]) ? leverSavings[meta.key] : 0)
  );
  const maxLever = Math.max(...safeValues, 0);
  const safeTotal = totalMonthlySavings > 0 ? totalMonthlySavings : 0;

  return leverMeta.map((meta, index) => {
    const amount = safeValues[index];
    return {
      key: meta.key,
      step: meta.step,
      label: meta.label,
      description: meta.description,
      amount,
      barPercent: maxLever > 0 ? (amount / maxLever) * 100 : 0,
      shareOfSavingsPercent: safeTotal > 0 ? (amount / safeTotal) * 100 : 0,
      isHypothetical: meta.isHypothetical,
    };
  });
}

export function collectUniquePricingSources(
  results: PortfolioOptimizationResult
): PricingSourceInfo[] {
  const map = new Map<string, PricingSourceInfo>();
  for (const item of results.workloads) {
    if (!item.ok) continue;
    for (const source of (item as WorkloadOptimizationSuccess).pricingSources ?? []) {
      map.set(`${source.provider}:${source.modelId}`, source);
    }
  }
  return Array.from(map.values());
}
