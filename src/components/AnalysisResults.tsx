"use client";

import { AlertTriangle, ArrowUp, Mail, RefreshCw } from "lucide-react";
import type { Workload } from "../types/workload";
import { optimizeAllWorkloads } from "../lib/cost-engine/optimizeWorkload";
import ResultsOverview from "./results/ResultsOverview";
import OpportunityMessage from "./results/OpportunityMessage";
import SavingsBreakdown from "./results/SavingsBreakdown";
import WorkloadResultCard from "./results/WorkloadResultCard";
import ResultsAssumptions from "./results/ResultsAssumptions";
import SaveReportForm from "./results/SaveReportForm";

export default function AnalysisResults({
  workloads,
  isStale = false,
  isPricingOutdated = false,
  previousCalculatedDate = null,
  canRecalculate = true,
  onRecalculate,
}: {
  workloads: Workload[];
  isStale?: boolean;
  isPricingOutdated?: boolean;
  previousCalculatedDate?: string | null;
  canRecalculate?: boolean;
  onRecalculate?: () => void;
}) {
  const result = optimizeAllWorkloads(workloads);
  const allUnpriced = result.pricedCount === 0;

  return (
    <section
      className="analysis"
      aria-live="polite"
      aria-labelledby="results-heading"
    >
      <div className="results-top-row">
        <div>
          <div className="eyebrow">COST ANALYSIS · DETERMINISTIC ESTIMATE</div>
          <h2 id="results-heading">Optimization results</h2>
          <p className="analysis-note">
            Text-token list pricing in USD. Results are deterministic estimates
            and depend on your inputs, published list rates, and modeling
            assumptions.
          </p>
        </div>
        <div className="results-top-actions">
          <a className="button button-small" href="#save-report-section">
            <Mail size={13} /> Save and email my report
          </a>
          <a className="btn-secondary" href="#manual-workloads">
            <ArrowUp size={13} /> Edit workloads
          </a>
        </div>
      </div>

      {isStale && (
        <div className="stale-banner" role="status">
          <div>
            <AlertTriangle size={16} />
            <span>
              Your workloads changed since this estimate was calculated. Results
              below reflect your previous snapshot.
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

      {!isStale && isPricingOutdated && (
        <div className="stale-banner" role="status">
          <div>
            <AlertTriangle size={16} />
            <span>
              Provider pricing data or expiration status changed since your
              previous calculation
              {previousCalculatedDate ? ` (${previousCalculatedDate})` : ""}.
              Results below have been recalculated using current pricing and
              expiration checks.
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

      {allUnpriced ? (
        <article className="result-card empty-results-card" role="status">
          <div className="opportunity-icon">
            <AlertTriangle size={18} />
          </div>
          <div>
            <h3>No priced workloads available to calculate</h3>
            <p>
              None of your {workloads.length}{" "}
              {workloads.length === 1 ? "workload uses" : "workloads use"} a
              model with verified list pricing in Meterline&apos;s registry.
              Rather than showing misleading $0.00 totals or empty charts, select
              a model with verified pricing or review the individual notes
              below.
            </p>
          </div>
        </article>
      ) : (
        <>
          <ResultsOverview result={result} totalWorkloads={workloads.length} />

          <OpportunityMessage
            result={result}
            workloads={workloads}
            isStale={isStale}
          />

          <SavingsBreakdown
            leverSavings={result.leverSavings}
            totalMonthlySavings={result.totalMonthlySavings}
            pricedCount={result.pricedCount}
          />
        </>
      )}

      <div className="workload-results-header">
        <h3>Per-workload breakdown</h3>
        <p className="analysis-note">
          {result.complete
            ? `Showing all ${workloads.length} ${workloads.length === 1 ? "workload" : "workloads"}.`
            : `${result.pricedCount} priced and ${result.unpricedCount} unpriced ${workloads.length === 1 ? "workload" : "workloads"}.`}
        </p>
      </div>

      {result.workloads.map((item, index) => (
        <WorkloadResultCard
          key={item.workloadId}
          item={item}
          workload={workloads[index]}
          index={index}
        />
      ))}

      {!allUnpriced && (
        <ResultsAssumptions result={result} workloads={workloads} />
      )}

      <SaveReportForm
        workloads={workloads}
        result={result}
        isStale={isStale}
      />
    </section>
  );
}
