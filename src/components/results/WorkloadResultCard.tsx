import { AlertTriangle, ArrowRight } from "lucide-react";
import type {
  LeverSavings,
  WorkloadOptimizationResult,
} from "../../lib/cost-engine/optimizeWorkload";
import type { Workload } from "../../types/workload";
import { getModelDisplayName, getProviderName } from "../../data/providers";
import {
  formatCurrency,
  formatSavingsPercentage,
} from "../../lib/results/presentation";
import ModelComparison from "./ModelComparison";

const leverLabels: Record<keyof LeverSavings, string> = {
  modelSwitch: "Model switch",
  caching: "Prompt caching",
  batching: "Batch processing",
  routing: "Task routing",
  meterline: "Meterline (hypothetical 20%)",
};

export default function WorkloadResultCard({
  item,
  workload,
  index,
}: {
  item: WorkloadOptimizationResult;
  workload?: Workload;
  index: number;
}) {
  const title = workload?.name?.trim() || `Workload ${index + 1}`;

  if (!item.ok) {
    return (
      <article className="result-card result-card-unpriced">
        <div className="workload-result-head">
          <div>
            <span className="card-kicker">WORKLOAD {index + 1}</span>
            <h3>{title}</h3>
          </div>
          <span className="pill pill-missing">Pricing unavailable</span>
        </div>

        <p className="unpriced-msg">
          <AlertTriangle size={15} />
          <span>
            {workload
              ? `${getProviderName(workload.provider)} / ${getModelDisplayName(workload.provider, workload.model)}: `
              : ""}
            {item.warning} Excluded from portfolio totals (not treated as
            $0.00).
          </span>
        </p>

        <a className="link-inline" href={`#workload-card-${item.workloadId}`}>
          Edit this workload <ArrowRight size={13} />
        </a>
      </article>
    );
  }

  const sameModel =
    item.currentProvider === item.recommendedProvider &&
    item.currentModelId === item.recommendedModelId;
  const pctLabel = formatSavingsPercentage(
    item.savings.monthly,
    item.current.monthlyCost
  );

  return (
    <article className="result-card">
      <div className="workload-result-head">
        <div>
          <span className="card-kicker">WORKLOAD {index + 1}</span>
          <h3>{title}</h3>
        </div>
        <div className="workload-savings-badge">
          <strong>{formatCurrency(item.savings.monthly)} / mo saved</strong>
          <span>
            {pctLabel ? `${pctLabel} · ` : ""}
            {formatCurrency(item.savings.annual)}/yr
          </span>
        </div>
      </div>

      <div className="workload-comparison-strip">
        <div>
          <span className="strip-label">CURRENT MODEL</span>
          <strong>
            {getProviderName(item.currentProvider)} /{" "}
            {getModelDisplayName(item.currentProvider, item.currentModelId)}
          </strong>
          <span className="strip-cost">
            {formatCurrency(item.current.monthlyCost)} / mo
          </span>
        </div>
        <span className="strip-arrow" aria-hidden="true">
          <ArrowRight size={16} />
        </span>
        <div>
          <span className="strip-label">
            {sameModel ? "BASELINE KEPT" : "RECOMMENDED MODEL"}
          </span>
          <strong>
            {getProviderName(item.recommendedProvider)} /{" "}
            {getModelDisplayName(
              item.recommendedProvider,
              item.recommendedModelId
            )}
          </strong>
          <span className="strip-cost strip-cost-opt">
            {formatCurrency(item.optimized.monthlyCost)} / mo (optimized)
          </span>
        </div>
      </div>

      <p className="recommendation-reason">{item.recommendationReason}</p>

      <h4>Incremental savings ledger</h4>
      <ul className="ledger-list">
        {(Object.keys(leverLabels) as (keyof LeverSavings)[]).map((key) => (
          <li key={key}>
            <span>{leverLabels[key]}</span>
            <strong>{formatCurrency(item.leverSavings[key])}</strong>
          </li>
        ))}
      </ul>

      <h4>Eligible model comparison (up to 3 options)</h4>
      <ModelComparison
        options={item.topModelOptions}
        currentProvider={item.currentProvider}
        currentModelId={item.currentModelId}
      />

      <details className="workload-details">
        <summary>
          Assumptions &amp; warnings ({item.assumptions.length} assumptions ·{" "}
          {item.warnings.length} notes)
        </summary>
        <div className="details-body">
          <h5>Assumptions</h5>
          <ul>
            {item.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
          <h5>Warnings &amp; pricing notes</h5>
          <ul>
            {item.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      </details>
    </article>
  );
}
