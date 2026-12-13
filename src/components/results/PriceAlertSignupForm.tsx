"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bell, Check, Loader2, ShieldCheck } from "lucide-react";
import { getProviderName } from "../../data/providers";
import {
  extractUniqueStackModelsFromWorkloads,
  priceAlertSignupRequestSchema,
  type PriceAlertClassification,
} from "../../schemas/priceAlert";
import type { Workload } from "../../types/workload";

interface PriceAlertServiceStatus {
  loaded: boolean;
  storageConfigured: boolean;
}

interface SavedAlertState {
  signupId: string;
  isDuplicate: boolean;
  monitoredModelCount: number;
  message: string;
}

function hashAlertKey(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export default function PriceAlertSignupForm({
  workloads,
  savingsClassification,
  isStale = false,
}: {
  workloads: Workload[];
  savingsClassification: PriceAlertClassification;
  isStale?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverErrorState, setServerErrorState] = useState<{
    stackKey: string;
    message: string;
  } | null>(null);
  const [savedAlertState, setSavedAlertState] = useState<{
    stackKey: string;
    data: SavedAlertState;
  } | null>(null);
  const [sessionNonce] = useState<string>(() => crypto.randomUUID());
  const [serviceStatus, setServiceStatus] = useState<PriceAlertServiceStatus>({
    loaded: false,
    storageConfigured: true,
  });

  const monitoredModels = useMemo(
    () => extractUniqueStackModelsFromWorkloads(workloads),
    [workloads]
  );

  const stackKey = useMemo(
    () =>
      JSON.stringify({
        models: monitoredModels,
        savingsClassification,
      }),
    [monitoredModels, savingsClassification]
  );

  const idempotencyKey = useMemo(
    () => `pa-${sessionNonce}-${hashAlertKey(stackKey)}`,
    [sessionNonce, stackKey]
  );

  const savedAlert =
    savedAlertState?.stackKey === stackKey ? savedAlertState.data : null;
  const serverError =
    serverErrorState?.stackKey === stackKey ? serverErrorState.message : null;

  useEffect(() => {
    let active = true;
    fetch("/api/price-alerts")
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setEmailError(null);
    setServerErrorState(null);

    if (isStale) {
      setServerErrorState({
        stackKey,
        message:
          "Your workloads changed since this estimate was calculated. Click Recalculate before signing up for alerts.",
      });
      return;
    }

    const payload = {
      email,
      models: monitoredModels,
      savingsClassification,
      idempotencyKey,
    };

    const parsed = priceAlertSignupRequestSchema.safeParse(payload);
    if (!parsed.success) {
      const emailIssue = parsed.error.issues.find((i) => i.path[0] === "email");
      if (emailIssue) {
        setEmailError(emailIssue.message);
      } else {
        setServerErrorState({
          stackKey,
          message:
            parsed.error.issues[0]?.message ??
            "Ensure your stack uses known provider models before signing up.",
        });
      }
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/price-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !data || !data.signupId) {
        if (data?.fieldErrors?.email) {
          setEmailError(String(data.fieldErrors.email));
        }
        setServerErrorState({
          stackKey,
          message:
            data?.error ||
            "We could not save your price-alert signup right now. No signup was recorded.",
        });
        return;
      }

      setSavedAlertState({
        stackKey,
        data: {
          signupId: String(data.signupId),
          isDuplicate: Boolean(data.isDuplicate),
          monitoredModelCount: Number(
            data.monitoredModelCount ?? monitoredModels.length
          ),
          message: String(
            data.message ||
              "Saved to the future price-alert list. Automated price monitoring and email alerts are not active yet."
          ),
        },
      });
    } catch {
      setServerErrorState({
        stackKey,
        message:
          "Network error while saving your signup. No signup was recorded; please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="price-alert-box"
      aria-labelledby="price-alert-signup-heading"
    >
      <div className="price-alert-head">
        <span className="pill pill-neutral">Future price-alert waitlist</span>
        <h4 id="price-alert-signup-heading">
          Tell me when prices drop for my stack
        </h4>
      </div>

      <p className="price-alert-disclosure">
        <strong>What will be stored and why:</strong> We store only your email
        address and the unique model IDs below so we know which models to watch.
        Token counts, prompt descriptions, and company details are{" "}
        <strong>not</strong> stored with this signup.
      </p>

      <p className="price-alert-honesty">
        <strong>Feature status:</strong> Automated background price monitoring
        and alert emails are <strong>not active yet</strong>. Submitting joins a
        saved list for that future alert feature—no automated email will be sent
        yet.
      </p>

      <div className="monitored-models-list" aria-label="Models to monitor">
        <span className="monitored-models-label">Monitored stack models:</span>
        {monitoredModels.map((item) => (
          <span
            key={`${item.provider}:${item.modelId}`}
            className="pill pill-model"
          >
            {getProviderName(item.provider)} / {item.modelId}
          </span>
        ))}
      </div>

      {serviceStatus.loaded && !serviceStatus.storageConfigured && (
        <div className="intake-alert warn" role="status">
          <AlertTriangle size={15} />
          <span>
            Price-alert signup is unavailable until Supabase storage is
            configured on the server. Cost analysis remains functional.
          </span>
        </div>
      )}

      {savedAlert ? (
        <div className="price-alert-success" role="status">
          <div className="save-report-success-head">
            <Check size={17} />
            <strong>
              {savedAlert.isDuplicate
                ? "Already on the future price-alert list"
                : "Added to the future price-alert list"}
            </strong>
          </div>
          <p>{savedAlert.message}</p>
          <small className="price-alert-privacy-foot">
            <ShieldCheck size={13} /> Stored privately (not shown on public
            reports) · Watching {savedAlert.monitoredModelCount}{" "}
            {savedAlert.monitoredModelCount === 1 ? "model" : "models"}.
          </small>
        </div>
      ) : (
        <form
          className="price-alert-form"
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="price-alert-input-row">
            <div className="field price-alert-email-field">
              <label htmlFor="price-alert-email">
                Email for future stack price alerts
              </label>
              <input
                id="price-alert-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={Boolean(emailError)}
                aria-describedby={
                  emailError ? "price-alert-email-err" : undefined
                }
              />
              {emailError && (
                <small id="price-alert-email-err" className="field-error">
                  {emailError}
                </small>
              )}
            </div>

            <button
              type="submit"
              className="button button-small price-alert-submit"
              disabled={submitting || isStale || monitoredModels.length === 0}
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="spin" /> Saving signup...
                </>
              ) : (
                <>
                  <Bell size={14} /> Tell me when prices drop
                </>
              )}
            </button>
          </div>

          {isStale && (
            <p role="status" className="field-error">
              Recalculate your updated workloads above before signing up.
            </p>
          )}

          {serverError && (
            <p role="alert" className="intake-error">
              {serverError}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
