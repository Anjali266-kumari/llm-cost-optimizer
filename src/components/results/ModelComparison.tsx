import type { ModelRecommendation } from "../../lib/recommendations/modelRecommendations";
import { getProviderName } from "../../data/providers";
import { formatCurrency } from "../../lib/results/presentation";

export default function ModelComparison({
  options,
  currentProvider,
  currentModelId,
}: {
  options: ModelRecommendation[];
  currentProvider: string;
  currentModelId: string;
}) {
  if (options.length === 0) {
    return (
      <p className="comparison-empty">
        No eligible models with verified pricing and a matching provisional
        quality tier are available in the registry.
      </p>
    );
  }

  return (
    <div className="model-comparison-list" role="list">
      {options.slice(0, 3).map((option) => {
        const isCurrent =
          option.provider === currentProvider &&
          option.modelId === currentModelId;
        const isCheaper = !isCurrent && option.monthlySavingsVsCurrent > 0.005;
        const isMoreExpensive =
          !isCurrent && option.monthlySavingsVsCurrent < -0.005;

        let diffLabel: string;
        let diffClass: string;
        let badgeLabel: string;
        let badgeClass: string;

        if (isCurrent) {
          diffLabel = "$0.00/mo (current baseline)";
          diffClass = "diff-neutral";
          badgeLabel = "Current model";
          badgeClass = "pill-neutral";
        } else if (isCheaper) {
          diffLabel = `Save ${formatCurrency(option.monthlySavingsVsCurrent)}/mo`;
          diffClass = "diff-savings";
          badgeLabel = "Lower cost";
          badgeClass = "pill-ready";
        } else if (isMoreExpensive) {
          diffLabel = `+${formatCurrency(Math.abs(option.monthlySavingsVsCurrent))}/mo more`;
          diffClass = "diff-higher";
          badgeLabel = "Costs more";
          badgeClass = "pill-missing";
        } else {
          diffLabel = "$0.00/mo difference";
          diffClass = "diff-neutral";
          badgeLabel = "Same list cost";
          badgeClass = "pill-neutral";
        }

        return (
          <div
            className={`comparison-row ${isCurrent ? "is-current" : ""}`}
            key={`${option.provider}-${option.modelId}`}
            role="listitem"
          >
            <div className="comparison-main">
              <div className="comparison-title">
                <strong>
                  {getProviderName(option.provider)} / {option.modelId}
                </strong>
                <span className="pill pill-tier">{option.qualityTier}</span>
                <span className={`pill ${badgeClass}`}>{badgeLabel}</span>
              </div>
              <p className="comparison-tradeoff">{option.tradeoff}</p>
            </div>
            <div className="comparison-metrics">
              <strong className="comparison-price">
                {formatCurrency(option.monthlyCost)} / mo
              </strong>
              <span className={`comparison-diff ${diffClass}`}>
                {diffLabel}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
