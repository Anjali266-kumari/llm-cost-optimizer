import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Globe,
  Layers3,
  ShieldAlert,
} from "lucide-react";
import type { PortfolioOptimizationResult } from "../../../lib/cost-engine/optimizeWorkload";
import {
  getAppBaseUrl,
  loadPublicReportById,
} from "../../../lib/reports/reportService";
import { buildPublicReportMetadataSummary } from "../../../lib/reports/publicReportHelpers";
import ResultsOverview from "../../../components/results/ResultsOverview";
import OpportunityMessage from "../../../components/results/OpportunityMessage";
import SavingsBreakdown from "../../../components/results/SavingsBreakdown";
import WorkloadResultCard from "../../../components/results/WorkloadResultCard";
import ResultsAssumptions from "../../../components/results/ResultsAssumptions";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ reportId: string }>;
}): Promise<Metadata> {
  const { reportId } = await params;
  const loaded = await loadPublicReportById(reportId);
  const meta = buildPublicReportMetadataSummary(loaded);
  const baseUrl = getAppBaseUrl();
  const reportUrl = `${baseUrl}/report/${encodeURIComponent(reportId)}`;

  return {
    metadataBase: new URL(baseUrl),
    title: meta.title,
    description: meta.description,
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: reportUrl,
      siteName: "Meterline",
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title: meta.title,
      description: meta.description,
    },
  };
}

function PublicReportHeader() {
  return (
    <header className="header">
      <div className="container nav">
        <Link className="brand" href="/">
          <span className="logo">
            <Layers3 size={17} />
          </span>
          Meterline <span className="beta">BETA</span>
        </Link>
        <nav aria-label="Primary navigation">
          <Link href="/#how">How it works</Link>
          <Link href="/#workloads">Calculator</Link>
          <Link href="/#about">Trust &amp; resources</Link>
        </nav>
        <Link className="button button-small" href="/">
          <ArrowLeft size={13} /> Run your own estimate
        </Link>
      </div>
    </header>
  );
}

export default async function PublicReportPage({
  params,
}: {
  params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  const loaded = await loadPublicReportById(reportId);

  if (loaded.status !== "found") {
    const isUnavailable = loaded.status === "unavailable";
    const isUnsupported = loaded.status === "unsupported_version";
    const errorMessage = isUnavailable
      ? "Saved public reports require Supabase backend configuration on the server. Local workload entry and cost analysis continue working on the main page."
      : isUnsupported
        ? `This saved report uses schema version ${loaded.schemaVersion}, which is not supported by this version of Meterline.`
        : "No saved optimization report matches this link. Check the URL or create a new estimate below.";

    return (
      <>
        <PublicReportHeader />
        <main className="section">
          <div className="container">
            <article className="report-error-card" role="status">
              <div className="opportunity-icon">
                <ShieldAlert size={20} />
              </div>
              <div>
                <div className="eyebrow">SAVED OPTIMIZATION REPORT</div>
                <h1>
                  {isUnavailable
                    ? "Report storage is not configured"
                    : isUnsupported
                      ? "Unsupported report schema version"
                      : "Report not found"}
                </h1>
                <p>{errorMessage}</p>
                <div className="report-error-actions">
                  <Link className="button" href="/#workloads">
                    Run a new cost analysis
                  </Link>
                  <Link className="btn-secondary" href="/">
                    Back to home
                  </Link>
                </div>
              </div>
            </article>
          </div>
        </main>
      </>
    );
  }

  const { report } = loaded;
  const result = report.results as PortfolioOptimizationResult;
  const allUnpriced = result.pricedCount === 0;
  const savedDate = report.createdAt.slice(0, 10);

  return (
    <>
      <PublicReportHeader />

      <main className="section">
        <div className="container public-report-shell">
          <div className="public-report-banner" role="note">
            <Globe size={16} />
            <div>
              <strong>Public report snapshot</strong> — Anyone with this link
              can view the models, workload volumes, estimated costs, savings
              breakdown, and assumptions below. Email, company, role, and
              spend-band lead details are excluded.
              <div className="public-report-dates">
                Saved on <strong>{savedDate}</strong> · Pricing reference date:{" "}
                <strong>{report.pricingCheckedAt}</strong> · Schema v
                {report.schemaVersion} (shown from stored snapshot, not
                silently recomputed).
              </div>
            </div>
          </div>

          <section className="analysis" aria-labelledby="public-report-title">
            <div className="results-top-row">
              <div>
                <div className="eyebrow">
                  SAVED DETERMINISTIC SNAPSHOT · {report.workloads.length}{" "}
                  {report.workloads.length === 1 ? "WORKLOAD" : "WORKLOADS"}
                </div>
                <h1 id="public-report-title" className="public-report-title">
                  LLM cost optimization report
                </h1>
                <p className="analysis-note">
                  Text-token list pricing in USD at snapshot time (
                  {report.pricingCheckedAt}). Results are deterministic
                  estimates based on reported inputs and documented assumptions.
                </p>
              </div>
              <Link className="btn-secondary" href="/#workloads">
                Analyze your own stack
              </Link>
            </div>

            {allUnpriced ? (
              <article className="result-card empty-results-card" role="status">
                <div className="opportunity-icon">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h2>No priced workloads in this snapshot</h2>
                  <p>
                    None of the {report.workloads.length}{" "}
                    {report.workloads.length === 1
                      ? "workload in this report uses"
                      : "workloads in this report use"}{" "}
                    a model with verified list pricing at the time this report
                    was saved.
                  </p>
                </div>
              </article>
            ) : (
              <>
                <ResultsOverview
                  result={result}
                  totalWorkloads={report.workloads.length}
                />

                <OpportunityMessage
                  result={result}
                  workloads={report.workloads}
                  allowPriceAlertSignup={false}
                  allowCallRequest={false}
                />

                <SavingsBreakdown
                  leverSavings={result.leverSavings}
                  totalMonthlySavings={result.totalMonthlySavings}
                  pricedCount={result.pricedCount}
                />
              </>
            )}

            <div className="workload-results-header">
              <h2>Per-workload breakdown</h2>
              <p className="analysis-note">
                {result.complete
                  ? `Showing all ${report.workloads.length} ${report.workloads.length === 1 ? "workload" : "workloads"}.`
                  : `${result.pricedCount} priced and ${result.unpricedCount} unpriced ${report.workloads.length === 1 ? "workload" : "workloads"}.`}
              </p>
            </div>

            {result.workloads.map((item, index) => (
              <WorkloadResultCard
                key={item.workloadId}
                item={item}
                workload={report.workloads[index]}
                index={index}
              />
            ))}

            {!allUnpriced && (
              <ResultsAssumptions result={result} workloads={report.workloads} />
            )}
          </section>
        </div>
      </main>
    </>
  );
}
