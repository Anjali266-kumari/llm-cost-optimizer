"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import type { PortfolioOptimizationResult } from "../../lib/cost-engine/optimizeWorkload";
import {
  createReportRequestSchema,
  spendBandLabels,
  spendBands,
  type SpendBand,
} from "../../schemas/report";
import type { Workload } from "../../types/workload";

interface ServiceStatus {
  loaded: boolean;
  storageConfigured: boolean;
  emailConfigured: boolean;
}

interface SavedReportState {
  reportId: string;
  reportUrl: string;
  isDuplicate: boolean;
  emailStatus: "sent" | "failed" | "not_configured";
  message: string;
}

function hashSnapshotKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export default function SaveReportForm({
  workloads,
  result,
  isStale,
}: {
  workloads: Workload[];
  result: PortfolioOptimizationResult;
  isStale: boolean;
}) {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [monthlySpendBand, setMonthlySpendBand] = useState<"" | SpendBand>("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverErrorState, setServerErrorState] = useState<{
    snapshotKey: string;
    message: string;
  } | null>(null);
  const [savedReportState, setSavedReportState] = useState<{
    snapshotKey: string;
    data: SavedReportState;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [sessionNonce] = useState<string>(() => crypto.randomUUID());
  const [status, setStatus] = useState<ServiceStatus>({
    loaded: false,
    storageConfigured: true,
    emailConfigured: true,
  });

  const snapshotKey = useMemo(
    () =>
      JSON.stringify({
        workloads,
        current: result.totalCurrentMonthlyCost,
        optimized: result.totalOptimizedMonthlyCost,
        pricedCount: result.pricedCount,
        unpricedCount: result.unpricedCount,
      }),
    [
      workloads,
      result.totalCurrentMonthlyCost,
      result.totalOptimizedMonthlyCost,
      result.pricedCount,
      result.unpricedCount,
    ]
  );

  const idempotencyKey = useMemo(
    () => `${sessionNonce}-${hashSnapshotKey(snapshotKey)}`,
    [sessionNonce, snapshotKey]
  );

  const savedReport =
    savedReportState?.snapshotKey === snapshotKey ? savedReportState.data : null;
  const serverError =
    serverErrorState?.snapshotKey === snapshotKey
      ? serverErrorState.message
      : null;

  useEffect(() => {
    let active = true;
    fetch("/api/reports")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setStatus({
          loaded: true,
          storageConfigured: Boolean(data.storageConfigured),
          emailConfigured: Boolean(data.emailConfigured),
        });
      })
      .catch(() => {
        if (!active) return;
        setStatus((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async () => {
    if (!savedReport?.reportUrl) return;
    try {
      await navigator.clipboard.writeText(savedReport.reportUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; link stays clickable.
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setServerErrorState(null);
    setFieldErrors({});

    if (isStale) {
      setServerErrorState({
        snapshotKey,
        message:
          "Your workloads changed since this snapshot was calculated. Click Recalculate before saving a report.",
      });
      return;
    }

    const payload = {
      email,
      company: company.trim() || undefined,
      role: role.trim() || undefined,
      monthlySpendBand: monthlySpendBand || undefined,
      workloads,
      idempotencyKey,
      expectedSnapshot: {
        totalCurrentMonthlyCost: result.totalCurrentMonthlyCost,
        totalOptimizedMonthlyCost: result.totalOptimizedMonthlyCost,
        pricedCount: result.pricedCount,
        unpricedCount: result.unpricedCount,
      },
    };

    const parsed = createReportRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data || !data.reportId) {
        if (data?.fieldErrors && typeof data.fieldErrors === "object") {
          setFieldErrors(data.fieldErrors as Record<string, string>);
        }
        setServerErrorState({
          snapshotKey,
          message:
            data?.error ||
            "We could not save your report right now. Your local calculation remains available above.",
        });
        return;
      }

      setSavedReportState({
        snapshotKey,
        data: {
          reportId: String(data.reportId),
          reportUrl: String(data.reportUrl),
          isDuplicate: Boolean(data.isDuplicate),
          emailStatus:
            data.emailStatus === "sent" ||
            data.emailStatus === "failed" ||
            data.emailStatus === "not_configured"
              ? data.emailStatus
              : "not_configured",
          message: String(data.message || "Report saved."),
        },
      });
    } catch {
      setServerErrorState({
        snapshotKey,
        message:
          "Network error while saving your report. Please try again without leaving this page.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="save-report-section"
      className="save-report-card"
      aria-labelledby="save-report-heading"
    >
      <div className="save-report-head">
        <div>
          <div className="eyebrow">SHAREABLE REPORT & EMAIL</div>
          <h3 id="save-report-heading">Save and email my report</h3>
          <p className="analysis-note">
            Create a persistent link to this deterministic snapshot and
            optionally receive the URL by email.
          </p>
        </div>
      </div>

      {status.loaded && !status.storageConfigured && (
        <div className="intake-alert warn" role="status">
          <AlertTriangle size={15} />
          <span>
            Report saving is currently unavailable because Supabase backend
            storage is not configured on the server. Local workload editing and
            cost analysis remain fully functional.
          </span>
        </div>
      )}

      {status.loaded &&
        status.storageConfigured &&
        !status.emailConfigured && (
          <div className="intake-alert warn" role="status">
            <AlertTriangle size={15} />
            <span>
              Email delivery is not configured on this server (RESEND_API_KEY or
              REPORT_FROM_EMAIL missing). Saving will still generate a shareable
              report URL below.
            </span>
          </div>
        )}

      <div className="save-report-privacy" role="note">
        <ShieldCheck size={16} />
        <div>
          <strong>What becomes public vs. stays private:</strong>
          <ul>
            <li>
              Anyone with the unique link can view the saved public report (it
              is not login-gated).
            </li>
            <li>
              The public report includes model choices, workload volumes,
              estimated costs, savings breakdown, and assumptions.
            </li>
            <li>
              Your <strong>email</strong>, <strong>company</strong>,{" "}
              <strong>role</strong>, and <strong>monthly spend band</strong>{" "}
              are stored privately for lead follow-up and are never shown on the
              public report or its social preview image.
            </li>
            <li>
              If saving succeeds but email delivery fails, your report link will
              still be displayed here.
            </li>
          </ul>
        </div>
      </div>

      {savedReport ? (
        <div className="save-report-success" role="status">
          <div className="save-report-success-head">
            <Check size={18} />
            <strong>
              {savedReport.emailStatus === "sent"
                ? "Report saved and emailed"
                : "Report saved (email not sent)"}
            </strong>
          </div>
          <p>{savedReport.message}</p>

          <div className="report-url-box">
            <Link
              href={`/report/${savedReport.reportId}`}
              className="report-url-link"
            >
              {savedReport.reportUrl} <ExternalLink size={14} />
            </Link>
            <button
              type="button"
              className="btn-secondary button-small"
              onClick={handleCopy}
            >
              {copied ? (
                <>
                  <Check size={13} /> Copied
                </>
              ) : (
                <>
                  <Copy size={13} /> Copy link
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <form className="save-report-form" onSubmit={handleSubmit} noValidate>
          <div className="save-report-grid">
            <div className="field">
              <label htmlFor="save-report-email">
                Work email <span className="required-star">*</span>
              </label>
              <input
                id="save-report-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      delete next.email;
                      return next;
                    });
                  }
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={
                  fieldErrors.email ? "save-report-email-err" : undefined
                }
              />
              {fieldErrors.email && (
                <small id="save-report-email-err" className="field-error">
                  {fieldErrors.email}
                </small>
              )}
            </div>

            <div className="field">
              <label htmlFor="save-report-company">Company (optional)</label>
              <input
                id="save-report-company"
                name="company"
                type="text"
                autoComplete="organization"
                maxLength={120}
                placeholder="Acme AI"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                aria-invalid={Boolean(fieldErrors.company)}
                aria-describedby={
                  fieldErrors.company ? "save-report-company-err" : undefined
                }
              />
              {fieldErrors.company && (
                <small id="save-report-company-err" className="field-error">
                  {fieldErrors.company}
                </small>
              )}
            </div>

            <div className="field">
              <label htmlFor="save-report-role">Role (optional)</label>
              <input
                id="save-report-role"
                name="role"
                type="text"
                autoComplete="organization-title"
                maxLength={120}
                placeholder="CTO, Staff Engineer, AI Lead..."
                value={role}
                onChange={(e) => setRole(e.target.value)}
                aria-invalid={Boolean(fieldErrors.role)}
                aria-describedby={
                  fieldErrors.role ? "save-report-role-err" : undefined
                }
              />
              {fieldErrors.role && (
                <small id="save-report-role-err" className="field-error">
                  {fieldErrors.role}
                </small>
              )}
            </div>

            <div className="field">
              <label htmlFor="save-report-spend-band">
                Monthly LLM spend band (optional)
              </label>
              <select
                id="save-report-spend-band"
                name="monthlySpendBand"
                value={monthlySpendBand}
                onChange={(e) =>
                  setMonthlySpendBand(e.target.value as "" | SpendBand)
                }
              >
                <option value="">Select a spend band...</option>
                {spendBands.map((band) => (
                  <option key={band} value={band}>
                    {spendBandLabels[band]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {serverError && (
            <p role="alert" className="intake-error">
              {serverError}
            </p>
          )}

          {isStale && (
            <p role="status" className="field-error">
              Recalculate your updated workloads above before saving this
              report.
            </p>
          )}

          <div className="save-report-actions">
            <button
              type="submit"
              className="button"
              disabled={submitting || isStale}
            >
              {submitting ? (
                <>
                  <Loader2 size={15} className="spin" /> Saving and sending
                  report...
                </>
              ) : (
                <>
                  <Mail size={15} /> Save and email my report
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
