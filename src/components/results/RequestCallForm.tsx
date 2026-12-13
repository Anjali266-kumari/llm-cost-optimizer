"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Loader2,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import type { PortfolioOptimizationResult } from "../../lib/cost-engine/optimizeWorkload";
import { formatCurrency } from "../../lib/results/presentation";
import {
  createCallRequestSchema,
  MAX_CALL_MESSAGE_LENGTH,
} from "../../schemas/callRequest";
import type { Workload } from "../../types/workload";

interface CallRequestServiceStatus {
  loaded: boolean;
  storageConfigured: boolean;
}

interface SavedCallRequestState {
  requestId: string;
  isDuplicate: boolean;
  estimatedMonthlySavings: number;
  estimatedAnnualSavings: number;
  message: string;
}

interface FieldErrors {
  email?: string;
  company?: string;
  role?: string;
  message?: string;
}

function hashRequestKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export default function RequestCallForm({
  result,
  workloads,
  isStale = false,
}: {
  result: PortfolioOptimizationResult;
  workloads: Workload[];
  isStale?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverErrorState, setServerErrorState] = useState<{
    snapshotKey: string;
    message: string;
  } | null>(null);
  const [savedState, setSavedState] = useState<{
    snapshotKey: string;
    data: SavedCallRequestState;
  } | null>(null);
  const [sessionNonce] = useState<string>(() => crypto.randomUUID());
  const [serviceStatus, setServiceStatus] = useState<CallRequestServiceStatus>({
    loaded: false,
    storageConfigured: true,
  });

  const snapshotKey = useMemo(
    () =>
      JSON.stringify({
        workloads,
        current: Math.round(result.totalCurrentMonthlyCost * 100),
        optimized: Math.round(result.totalOptimizedMonthlyCost * 100),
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
    () => `cr-${sessionNonce}-${hashRequestKey(snapshotKey)}`,
    [sessionNonce, snapshotKey]
  );

  const savedRequest =
    savedState?.snapshotKey === snapshotKey ? savedState.data : null;
  const serverError =
    serverErrorState?.snapshotKey === snapshotKey
      ? serverErrorState.message
      : null;

  useEffect(() => {
    let active = true;
    fetch("/api/call-requests")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setServiceStatus({
          loaded: true,
          storageConfigured: Boolean(data.storageConfigured),
        });
      })
      .catch(() => {
        if (!active) return;
        setServiceStatus((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  const clearFieldError = (field: keyof FieldErrors) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setServerErrorState(null);

    if (isStale) {
      setServerErrorState({
        snapshotKey,
        message:
          "Your workloads changed since this estimate was calculated. Click Recalculate before requesting a call.",
      });
      return;
    }

    const payload = {
      email,
      company,
      role,
      message,
      workloads,
      expectedSnapshot: {
        totalCurrentMonthlyCost: result.totalCurrentMonthlyCost,
        totalOptimizedMonthlyCost: result.totalOptimizedMonthlyCost,
        pricedCount: result.pricedCount,
        unpricedCount: result.unpricedCount,
      },
      idempotencyKey,
    };

    const parsed = createCallRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const nextFieldErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (
          key === "email" ||
          key === "company" ||
          key === "role" ||
          key === "message"
        ) {
          if (!nextFieldErrors[key]) {
            nextFieldErrors[key] = issue.message;
          }
        }
      }
      setFieldErrors(nextFieldErrors);

      const nonFieldIssue = parsed.error.issues.find(
        (i) =>
          i.path[0] !== "email" &&
          i.path[0] !== "company" &&
          i.path[0] !== "role" &&
          i.path[0] !== "message"
      );
      if (nonFieldIssue) {
        setServerErrorState({
          snapshotKey,
          message: nonFieldIssue.message,
        });
      }
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/call-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data || !data.requestId) {
        if (data?.fieldErrors && typeof data.fieldErrors === "object") {
          setFieldErrors({
            email: data.fieldErrors.email
              ? String(data.fieldErrors.email)
              : undefined,
            company: data.fieldErrors.company
              ? String(data.fieldErrors.company)
              : undefined,
            role: data.fieldErrors.role
              ? String(data.fieldErrors.role)
              : undefined,
            message: data.fieldErrors.message
              ? String(data.fieldErrors.message)
              : undefined,
          });
        }
        setServerErrorState({
          snapshotKey,
          message:
            data?.error ||
            "We could not record your call request right now. No request was saved.",
        });
        return;
      }

      setSavedState({
        snapshotKey,
        data: {
          requestId: String(data.requestId),
          isDuplicate: Boolean(data.isDuplicate),
          estimatedMonthlySavings: Number(
            data.estimatedMonthlySavings ?? result.totalMonthlySavings
          ),
          estimatedAnnualSavings: Number(
            data.estimatedAnnualSavings ?? result.totalAnnualSavings
          ),
          message: String(
            data.message ||
              "Call request recorded. This does not automatically book a meeting, and Meterline is a fictional assignment company."
          ),
        },
      });
    } catch {
      setServerErrorState({
        snapshotKey,
        message:
          "Network error while sending your call request. No request was recorded; please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (savedRequest) {
    return (
      <div className="request-call-box">
        <div className="request-call-success" role="status">
          <div className="save-report-success-head">
            <Check size={17} />
            <strong>
              {savedRequest.isDuplicate
                ? "Call request already recorded"
                : "Call request recorded"}
            </strong>
          </div>
          <p>{savedRequest.message}</p>
          <small className="request-call-privacy-foot">
            <ShieldCheck size={13} /> Verified estimate:{" "}
            {formatCurrency(savedRequest.estimatedMonthlySavings)}/mo (
            {formatCurrency(savedRequest.estimatedAnnualSavings)}/yr) · Stored
            privately (never shown on public reports).
          </small>
        </div>
      </div>
    );
  }

  return (
    <div className="request-call-box">
      <div className="request-call-trigger-row">
        <button
          type="button"
          className="button button-small"
          aria-expanded={expanded}
          aria-controls="request-call-panel"
          onClick={() => setExpanded((prev) => !prev)}
          disabled={isStale}
        >
          <PhoneCall size={14} />
          {expanded ? "Hide call request form" : "Request a call"}
        </button>
        <span className="request-call-trigger-hint">
          Records a call request privately for estimates over $1,000/month. Does
          not schedule a meeting.
        </span>
      </div>

      {expanded && (
        <div
          id="request-call-panel"
          className="request-call-panel"
          aria-labelledby="request-call-heading"
        >
          <div className="request-call-head">
            <h4 id="request-call-heading">Request a call</h4>
            <span className="pill pill-neutral">Manual request only</span>
          </div>

          <p className="request-call-honesty">
            <strong>Important:</strong> Submitting this form records a request
            only—it does <strong>not</strong> automatically book a meeting or
            send calendar invites. Meterline is a fictional assignment company,
            so no live follow-up occurs unless a follow-up workflow is configured
            separately.
          </p>

          <p className="request-call-disclosure">
            <strong>Privacy:</strong> Your email, optional company, role,
            message, and server-verified savings estimate are stored privately
            and are never displayed on public report links or Open Graph
            previews.
          </p>

          {serviceStatus.loaded && !serviceStatus.storageConfigured && (
            <div className="intake-alert warn" role="status">
              <AlertTriangle size={15} />
              <span>
                Call requests are unavailable until Supabase storage is
                configured on the server. Cost analysis remains functional.
              </span>
            </div>
          )}

          <form
            className="request-call-form"
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="request-call-grid">
              <div className="field">
                <label htmlFor="request-call-email">
                  Work email <span className="req-mark">*</span>
                </label>
                <input
                  id="request-call-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? "request-call-email-err" : undefined
                  }
                />
                {fieldErrors.email && (
                  <small id="request-call-email-err" className="field-error">
                    {fieldErrors.email}
                  </small>
                )}
              </div>

              <div className="field">
                <label htmlFor="request-call-company">Company (optional)</label>
                <input
                  id="request-call-company"
                  name="company"
                  type="text"
                  autoComplete="organization"
                  maxLength={120}
                  placeholder="Acme AI"
                  value={company}
                  onChange={(e) => {
                    setCompany(e.target.value);
                    clearFieldError("company");
                  }}
                  aria-invalid={Boolean(fieldErrors.company)}
                  aria-describedby={
                    fieldErrors.company ? "request-call-company-err" : undefined
                  }
                />
                {fieldErrors.company && (
                  <small id="request-call-company-err" className="field-error">
                    {fieldErrors.company}
                  </small>
                )}
              </div>

              <div className="field">
                <label htmlFor="request-call-role">Role (optional)</label>
                <input
                  id="request-call-role"
                  name="role"
                  type="text"
                  autoComplete="organization-title"
                  maxLength={120}
                  placeholder="Head of Engineering"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    clearFieldError("role");
                  }}
                  aria-invalid={Boolean(fieldErrors.role)}
                  aria-describedby={
                    fieldErrors.role ? "request-call-role-err" : undefined
                  }
                />
                {fieldErrors.role && (
                  <small id="request-call-role-err" className="field-error">
                    {fieldErrors.role}
                  </small>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="request-call-message">
                Short message (optional, max {MAX_CALL_MESSAGE_LENGTH}{" "}
                characters)
              </label>
              <textarea
                id="request-call-message"
                name="message"
                rows={3}
                maxLength={MAX_CALL_MESSAGE_LENGTH}
                placeholder="Share latency constraints, model evaluation priorities, or questions about your estimate."
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  clearFieldError("message");
                }}
                aria-invalid={Boolean(fieldErrors.message)}
                aria-describedby={
                  fieldErrors.message ? "request-call-message-err" : undefined
                }
              />
              {fieldErrors.message && (
                <small id="request-call-message-err" className="field-error">
                  {fieldErrors.message}
                </small>
              )}
            </div>

            {serverError && (
              <p role="alert" className="intake-error">
                {serverError}
              </p>
            )}

            <div className="request-call-actions">
              <button
                type="submit"
                className="button button-small"
                disabled={submitting || isStale}
              >
                {submitting ? (
                  <>
                    <Loader2 size={14} className="spin" /> Recording request...
                  </>
                ) : (
                  <>
                    <PhoneCall size={14} /> Submit call request
                  </>
                )}
              </button>
              <button
                type="button"
                className="button-secondary button-small"
                onClick={() => setExpanded(false)}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
