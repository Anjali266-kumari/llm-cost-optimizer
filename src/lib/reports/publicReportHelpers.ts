import type { LoadPublicReportResult } from "./reportService";
import { formatCurrency } from "../results/presentation";

export interface OpenGraphSummaryData {
  eyebrow: string;
  headline: string;
  subtitle: string;
  badgeText: string;
  isCompleteCoverage: boolean;
}

/**
 * Derives Open Graph card copy strictly from validated public snapshot results.
 * Never consumes client query strings or private lead attributes.
 */
export function buildOpenGraphImageSummary(
  loadResult: LoadPublicReportResult
): OpenGraphSummaryData {
  if (loadResult.status !== "found") {
    return {
      eyebrow: "METERLINE · LLM COST OPTIMIZER",
      headline: "Saved report unavailable",
      subtitle:
        "This report link is invalid, expired, or backend storage is unconfigured.",
      badgeText: "Deterministic LLM Cost Analysis",
      isCompleteCoverage: false,
    };
  }

  const { report } = loadResult;
  const totalCount = report.workloads.length;
  const { pricedCount, complete, totalAnnualSavings, totalMonthlySavings } =
    report.results;

  if (!complete || pricedCount === 0) {
    return {
      eyebrow: "METERLINE · PUBLIC OPTIMIZATION REPORT",
      headline: "Incomplete pricing coverage",
      subtitle:
        pricedCount === 0
          ? `0 of ${totalCount} ${totalCount === 1 ? "workload has" : "workloads have"} verified pricing.`
          : `${pricedCount} of ${totalCount} workloads priced — full savings unavailable until all models have verified list rates.`,
      badgeText: `Pricing snapshot · ${report.pricingCheckedAt}`,
      isCompleteCoverage: false,
    };
  }

  return {
    eyebrow: "POTENTIAL ANNUAL SAVINGS",
    headline: formatCurrency(totalAnnualSavings),
    subtitle: `${formatCurrency(totalMonthlySavings)}/month potential savings across ${totalCount} ${totalCount === 1 ? "workload" : "workloads"}`,
    badgeText: `Deterministic snapshot · ${report.pricingCheckedAt}`,
    isCompleteCoverage: true,
  };
}

export interface ReportPageMetadataSummary {
  title: string;
  description: string;
}

/**
 * Generates safe page metadata containing zero lead PII (never email, company, role,
 * or spend band).
 */
export function buildPublicReportMetadataSummary(
  loadResult: LoadPublicReportResult
): ReportPageMetadataSummary {
  if (loadResult.status !== "found") {
    return {
      title: "Report Unavailable — Meterline",
      description:
        "Deterministic LLM cost optimization report viewer by Meterline.",
    };
  }

  const { report } = loadResult;
  const totalCount = report.workloads.length;
  if (!report.results.complete || report.results.pricedCount === 0) {
    return {
      title: `Optimization Report (${report.results.pricedCount}/${totalCount} Workloads Priced) — Meterline`,
      description: `Public Meterline LLM cost optimization snapshot with partial pricing coverage (${report.results.pricedCount} of ${totalCount} workloads priced).`,
    };
  }

  return {
    title: `${formatCurrency(report.results.totalAnnualSavings)} Potential Annual Savings — Meterline`,
    description: `Public Meterline optimization snapshot showing ${formatCurrency(report.results.totalMonthlySavings)}/month (${formatCurrency(report.results.totalAnnualSavings)}/year) in estimated potential savings across ${totalCount} ${totalCount === 1 ? "workload" : "workloads"}.`,
  };
}
