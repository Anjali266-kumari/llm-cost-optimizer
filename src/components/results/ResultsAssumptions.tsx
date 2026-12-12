import type { PortfolioOptimizationResult } from "../../lib/cost-engine/optimizeWorkload";
import type { Workload } from "../../types/workload";
import { getProviderName } from "../../data/providers";
import { collectUniquePricingSources } from "../../lib/results/presentation";

export default function ResultsAssumptions({
  result,
  workloads,
}: {
  result: PortfolioOptimizationResult;
  workloads: Workload[];
}) {
  const sources = collectUniquePricingSources(result);

  return (
    <section
      className="result-card assumptions-section"
      aria-labelledby="assumptions-heading"
    >
      <h3 id="assumptions-heading">
        Methodology, assumptions &amp; pricing sources
      </h3>
      <p className="method-callout">
        This estimate applies optimization steps in sequence to avoid counting
        the same savings twice.
      </p>

      <div className="assumptions-grid">
        <div>
          <h4>1. User-provided inputs</h4>
          <ul>
            <li>
              Monthly requests, average input tokens, and average output tokens
              across {workloads.length}{" "}
              {workloads.length === 1 ? "workload" : "workloads"}.
            </li>
            <li>
              Estimated repeated-prefix (%) and 24-hour batch-eligible (%)
              shares per workload.
            </li>
            <li>
              Selected task type and quality bar (<code>frontier</code>,{" "}
              <code>good_enough</code>, or <code>cheapest</code>).
            </li>
          </ul>
        </div>

        <div>
          <h4>2. Engine assumptions</h4>
          <ul>
            <li>
              <strong>Conservative cache/batch overlap:</strong> Batching and
              prompt caching are not stacked on the same traffic share; batching
              applies only where it beats cached cost.
            </li>
            <li>
              <strong>Routing split:</strong> Only classification/extraction
              assumes a 70% easy-traffic split; validate this on your own
              dataset.
            </li>
            <li>
              <strong>Provisional quality tiers:</strong> Tiers reflect
              engineering judgments, not benchmark guarantees.
            </li>
            <li>
              <strong>Meterline 20% discount:</strong> A fictional assignment
              assumption applied to remaining post-routing spend.
            </li>
          </ul>
        </div>

        <div>
          <h4>3. Pricing sources &amp; gaps</h4>
          {sources.length > 0 ? (
            <ul>
              {sources.map((source) => (
                <li key={`${source.provider}:${source.modelId}`}>
                  <strong>
                    {getProviderName(source.provider)} / {source.modelId}:
                  </strong>{" "}
                  <a
                    className="link-inline"
                    href={source.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Official pricing page
                  </a>{" "}
                  (checked {source.checkedAt})
                </li>
              ))}
            </ul>
          ) : (
            <p className="analysis-note">No verified prices applied.</p>
          )}
          {!result.complete && (
            <p className="analysis-note">
              <strong>Unavailable pricing:</strong> {result.unpricedCount}{" "}
              {result.unpricedCount === 1 ? "workload uses" : "workloads use"} a
              model without verified list pricing and{" "}
              {result.unpricedCount === 1 ? "is" : "are"} excluded from totals.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
