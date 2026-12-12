import type { PortfolioOptimizationResult } from "../../lib/cost-engine/optimizeWorkload";
import {
  formatCurrency,
  formatSavingsPercentage,
} from "../../lib/results/presentation";

export default function ResultsOverview({
  result,
  totalWorkloads,
}: {
  result: PortfolioOptimizationResult;
  totalWorkloads: number;
}) {
  const savingsPercent = formatSavingsPercentage(
    result.totalMonthlySavings,
    result.totalCurrentMonthlyCost
  );

  return (
    <>
      <div
        className="results-kpi-grid"
        aria-label="Portfolio cost summary"
      >
        <div className="kpi-card">
          <span className="kpi-label">ESTIMATED CURRENT SPEND</span>
          <strong className="kpi-value">
            {formatCurrency(result.totalCurrentMonthlyCost)}
          </strong>
          <span className="kpi-sub">
            per month
            {!result.complete
              ? ` · ${result.pricedCount} of ${totalWorkloads} priced`
              : ""}
          </span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">ESTIMATED OPTIMIZED SPEND</span>
          <strong className="kpi-value">
            {formatCurrency(result.totalOptimizedMonthlyCost)}
          </strong>
          <span className="kpi-sub">
            per month (incl. hypothetical 20% Meterline assumption)
          </span>
        </div>

        <div className="kpi-card kpi-highlight">
          <span className="kpi-label">POTENTIAL MONTHLY SAVINGS</span>
          <div className="kpi-value-row">
            <strong className="kpi-value">
              {formatCurrency(result.totalMonthlySavings)}
            </strong>
            {savingsPercent && (
              <span className="kpi-pct-pill">{savingsPercent}</span>
            )}
          </div>
          <span className="kpi-sub">
            {result.totalCurrentMonthlyCost === 0
              ? "Zero baseline spend entered ($0.00)"
              : "estimated monthly reduction"}
          </span>
        </div>

        <div className="kpi-card kpi-highlight">
          <span className="kpi-label">POTENTIAL ANNUAL SAVINGS</span>
          <strong className="kpi-value">
            {formatCurrency(result.totalAnnualSavings)}
          </strong>
          <span className="kpi-sub">
            12-month projection at current volumes
          </span>
        </div>
      </div>

      <p className="results-disclaimer">
        Results depend on your token/request inputs, published provider list
        prices, and modeling assumptions. The 20% Meterline committed-capacity
        discount is a fictional assignment assumption, not a verified offer.
      </p>
    </>
  );
}
