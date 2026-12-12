"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import type { Workload } from "../types/workload";
import { optimizeAllWorkloads, type LeverSavings } from "../lib/cost-engine/optimizeWorkload";
import { getModelDisplayName, getProviderName } from "../data/providers";

const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);

const leverLabels: Record<keyof LeverSavings, string> = {
  modelSwitch: "Model switch",
  caching: "Prompt caching",
  batching: "Batch processing",
  routing: "Task routing",
  meterline: "Meterline discount (hypothetical 20%)",
};

export default function AnalysisResults({
  workloads,
  isStale = false,
  canRecalculate = true,
  onRecalculate,
}: {
  workloads: Workload[];
  isStale?: boolean;
  canRecalculate?: boolean;
  onRecalculate?: () => void;
}) {
  const result = optimizeAllWorkloads(workloads);

  return (
    <section className="analysis" aria-live="polite">
      <div className="eyebrow">DAY 2 · DETERMINISTIC ESTIMATE</div>
      <h2>Optimization estimate</h2>
      <p className="analysis-note">
        Text-token list pricing in USD. Results are deterministic estimates;
        validate pricing conditions, model quality, and cache/batch eligibility
        before changing production traffic.
      </p>

      {isStale && (
        <div className="stale-banner" role="status">
          <div>
            <AlertTriangle size={16} />
            <span>
              Your workloads changed since this estimate was calculated.
            </span>
          </div>
          {onRecalculate && (
            <button
              type="button"
              className="button button-small"
              disabled={!canRecalculate}
              onClick={onRecalculate}
            >
              <RefreshCw size={13} /> Recalculate
            </button>
          )}
        </div>
      )}

      {!result.complete && (
        <p className="error" role="alert">
          Incomplete portfolio coverage: {result.pricedCount} of{" "}
          {workloads.length} workloads have verified pricing. Totals below
          include priced workloads only.
        </p>
      )}

      <div className="stats" aria-label="Portfolio cost summary">
        <div>
          <span>CURRENT / MONTH</span>
          <strong>{formatCurrency(result.totalCurrentMonthlyCost)}</strong>
        </div>
        <div>
          <span>OPTIMIZED / MONTH</span>
          <strong>{formatCurrency(result.totalOptimizedMonthlyCost)}</strong>
        </div>
        <div>
          <span>MONTHLY SAVINGS</span>
          <strong>{formatCurrency(result.totalMonthlySavings)}</strong>
        </div>
        <div>
          <span>ANNUAL SAVINGS</span>
          <strong>{formatCurrency(result.totalAnnualSavings)}</strong>
        </div>
      </div>

      {result.pricedCount > 0 && (
        <article className="result-card">
          <h3>Portfolio savings breakdown</h3>
          <p className="analysis-note">
            Incremental savings ledger across {result.pricedCount} priced{" "}
            {result.pricedCount === 1 ? "workload" : "workloads"} (no double
            counting).
          </p>
          <ul className="ledger-list">
            {(Object.keys(leverLabels) as (keyof LeverSavings)[]).map(
              (key) => (
                <li key={key}>
                  <span>{leverLabels[key]}</span>
                  <strong>{formatCurrency(result.leverSavings[key])} / mo</strong>
                </li>
              )
            )}
          </ul>
        </article>
      )}

      {result.workloads.map((item, index) => {
        const workload = workloads[index];
        const title = workload?.name?.trim() || `Workload ${index + 1}`;

        return (
          <article className="result-card" key={item.workloadId}>
            <h3>{title}</h3>
            {!item.ok ? (
              <p className="error">{item.warning}</p>
            ) : (
              <>
                <p>
                  <strong>Current:</strong>{" "}
                  {getProviderName(item.currentProvider)} /{" "}
                  {getModelDisplayName(
                    item.currentProvider,
                    item.currentModelId
                  )}{" "}
                  → <strong>Recommended:</strong>{" "}
                  {getProviderName(item.recommendedProvider)} /{" "}
                  {getModelDisplayName(
                    item.recommendedProvider,
                    item.recommendedModelId
                  )}
                </p>
                <p>
                  {formatCurrency(item.current.monthlyCost)} →{" "}
                  {formatCurrency(item.optimized.monthlyCost)} per month ·{" "}
                  <strong>{formatCurrency(item.savings.monthly)} saved</strong>{" "}
                  ({item.savings.percentage.toFixed(1)}% ·{" "}
                  {formatCurrency(item.savings.annual)}/yr)
                </p>

                <h4>Savings breakdown</h4>
                <ul className="ledger-list">
                  {(Object.keys(leverLabels) as (keyof LeverSavings)[]).map(
                    (key) => (
                      <li key={key}>
                        <span>{leverLabels[key]}</span>
                        <strong>{formatCurrency(item.leverSavings[key])}</strong>
                      </li>
                    )
                  )}
                </ul>

                <h4>Top eligible models · list-price estimates</h4>
                {item.topModelOptions.length > 0 ? (
                  <ul>
                    {item.topModelOptions.map((option) => (
                      <li key={`${option.provider}-${option.modelId}`}>
                        <strong>
                          {getProviderName(option.provider)} / {option.modelId}
                        </strong>{" "}
                        · {option.qualityTier} ·{" "}
                        {formatCurrency(option.monthlyCost)}/month ·{" "}
                        {option.monthlySavingsVsCurrent >= 0
                          ? `${formatCurrency(option.monthlySavingsVsCurrent)} saved`
                          : `${formatCurrency(Math.abs(option.monthlySavingsVsCurrent))} more`}{" "}
                        versus current — <em>{option.tradeoff}</em>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    No eligible models with verified pricing and a matching
                    provisional quality tier.
                  </p>
                )}

                <h4>Assumptions</h4>
                <ul>
                  {item.assumptions.map((assumption) => (
                    <li key={assumption}>{assumption}</li>
                  ))}
                </ul>

                <h4>Warnings &amp; notes</h4>
                <ul>
                  {item.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
