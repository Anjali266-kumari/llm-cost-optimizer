import { AlertTriangle, Bell, Layers3, Sparkles } from "lucide-react";
import type { PortfolioOptimizationResult } from "../../lib/cost-engine/optimizeWorkload";
import type { Workload } from "../../types/workload";
import {
  classifyPortfolioOpportunity,
  formatCurrency,
} from "../../lib/results/presentation";
import PriceAlertSignupForm from "./PriceAlertSignupForm";
import RequestCallForm from "./RequestCallForm";

export default function OpportunityMessage({
  result,
  workloads,
  allowPriceAlertSignup = true,
  allowCallRequest = true,
  isStale = false,
}: {
  result: PortfolioOptimizationResult;
  workloads: Workload[];
  allowPriceAlertSignup?: boolean;
  allowCallRequest?: boolean;
  isStale?: boolean;
}) {
  const summary = classifyPortfolioOpportunity(result);

  if (summary.state === "empty_unpriced") {
    return null;
  }

  if (summary.state === "partial_coverage") {
    const unpricedItems = result.workloads
      .map((item, idx) => ({ item, workload: workloads[idx], idx }))
      .filter((entry) => !entry.item.ok);

    return (
      <section
        className="opportunity-card opportunity-partial"
        role="status"
        aria-label="Partial pricing coverage notice"
      >
        <div className="opportunity-icon">
          <AlertTriangle size={18} />
        </div>
        <div>
          <h3>
            Partial results: {result.pricedCount} of {workloads.length}{" "}
            workloads priced
          </h3>
          <p>
            Totals above cover only the {result.pricedCount} priced{" "}
            {result.pricedCount === 1 ? "workload" : "workloads"} and do not
            represent your entire bill. Whole-portfolio savings guidance is
            withheld until all workloads have verified pricing.
          </p>
          <ul className="unpriced-links">
            {unpricedItems.map(({ item, workload, idx }) => (
              <li key={item.workloadId}>
                <span>
                  {workload?.name?.trim() || `Workload ${idx + 1}`} (
                  {workload?.model || "Unknown model"})
                </span>{" "}
                —{" "}
                <a
                  className="link-inline"
                  href={`#workload-card-${item.workloadId}`}
                >
                  Review or choose a priced model
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  if (summary.state === "high_savings") {
    return (
      <section
        className="opportunity-card opportunity-high"
        aria-label="High savings Meterline opportunity"
      >
        <div className="opportunity-icon">
          <Layers3 size={18} />
        </div>
        <div>
          <div className="eyebrow">HIGH SAVINGS POTENTIAL (&gt; $1,000 / MO)</div>
          <h3>
            {formatCurrency(result.totalMonthlySavings)}/month in estimated
            savings identified
          </h3>
          <p>
            Under these assumptions, model optimization plus Meterline&apos;s
            hypothetical 20% committed-capacity discount (
            {formatCurrency(result.leverSavings.meterline)}/month incremental
            reduction) could materially lower your bill. Note that the 20%
            Meterline discount is a fictional assignment assumption, not a
            guaranteed commercial offer.
          </p>
          <p className="opportunity-next">
            <strong>Suggested next steps:</strong> Validate the recommended
            models on a representative evaluation set and verify cache-hit and
            batch-eligible traffic shares before changing production routing.
          </p>
          {allowCallRequest &&
            (isStale ? (
              <p className="opportunity-stale-note" role="status">
                <strong>Results outdated:</strong> Recalculate above to check
                whether your updated portfolio qualifies to request a call.
              </p>
            ) : (
              <RequestCallForm
                result={result}
                workloads={workloads}
                isStale={isStale}
              />
            ))}
        </div>
      </section>
    );
  }

  if (summary.state === "low_or_efficient") {
    return (
      <section
        className="opportunity-card opportunity-low"
        aria-label="Low savings or already efficient notice"
      >
        <div className="opportunity-icon">
          <Bell size={18} />
        </div>
        <div>
          <div className="eyebrow">LEAN STACK ASSESSMENT</div>
          <h3>
            {summary.isAlreadyEfficient
              ? "Your current setup is already efficient under these assumptions"
              : "Identified savings are under $50/month"}
          </h3>
          <p>
            {summary.isAlreadyEfficient
              ? "No cheaper eligible models, caching, batching, or routing reductions improved on your current model baseline. The only modeled reduction shown above comes from the fictional 20% Meterline assignment assumption."
              : `Total estimated monthly savings (${formatCurrency(result.totalMonthlySavings)}/month) are modest under current volumes and assumptions, so switching providers immediately may not justify migration effort.`}
          </p>
          {allowPriceAlertSignup ? (
            <PriceAlertSignupForm
              workloads={workloads}
              savingsClassification={
                summary.isAlreadyEfficient ? "already_efficient" : "under_50"
              }
              isStale={isStale}
            />
          ) : (
            <div className="price-alerts-soon">
              <span className="pill pill-neutral">
                Future price-alert waitlist
              </span>
              <span>
                Run your own cost analysis on Meterline to join the future
                price-drop notification list for your stack (automated alerts
                are not active yet).
              </span>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      className="opportunity-card opportunity-moderate"
      aria-label="Optimization next steps"
    >
      <div className="opportunity-icon">
        <Sparkles size={18} />
      </div>
      <div>
        <div className="eyebrow">NEXT STEPS</div>
        <h3>
          {formatCurrency(result.totalMonthlySavings)}/month in estimated
          savings identified
        </h3>
        <p>
          Review the per-workload model options below, test the recommended
          candidate on representative prompts, and confirm your repeated-context
          and 24-hour batch shares before rolling out changes.
        </p>
      </div>
    </section>
  );
}
