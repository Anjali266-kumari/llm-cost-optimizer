"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { providers } from "../data/providers";
import { findModelPricing } from "../data/pricing";
import {
  MAX_DESCRIPTION_LENGTH,
  type ExtractableFieldKey,
} from "../schemas/workloadExtraction";
import {
  createReviewCandidate,
  getUnconfirmedInferredFields,
  isCandidateReadyToAdd,
  reviewCandidateToDraft,
  validateReviewCandidate,
  type ParsedExtractionCandidate,
  type ReviewCandidate,
} from "../lib/ai/reviewMapping";
import type { Draft } from "./WorkloadList";
import type { QualityRequirement, TaskType } from "../types/workload";

const EXAMPLE_DESCRIPTION =
  "We use GPT-4o for customer support. We handle around 40,000 requests per month. Each request has about 2,000 input tokens and 500 output tokens. Our system prompt is repeated on most requests. Some requests can be processed overnight.";

const taskOptions: [TaskType, string][] = [
  ["chat", "Chat"],
  ["classification", "Classification / Extraction"],
  ["summarization", "Summarization"],
  ["code_generation", "Code Generation"],
  ["rag_qa", "RAG / Q&A"],
  ["agentic", "Agentic / Multi-step"],
];

const qualityOptions: [QualityRequirement, string][] = [
  ["frontier", "Must stay frontier"],
  ["good_enough", "Good enough is fine"],
  ["cheapest", "Cheapest that works"],
];

const fieldLabels: Record<ExtractableFieldKey, string> = {
  name: "Workload name",
  provider: "Provider",
  model: "Model",
  requestsPerMonth: "Requests per month",
  averageInputTokens: "Average input tokens",
  averageOutputTokens: "Average output tokens",
  taskType: "Task type",
  qualityRequirement: "Quality requirement",
  repeatedPrefixPercentage: "Repeated input (%)",
  batchEligiblePercentage: "Batch eligible (%)",
};

interface AiStatus {
  loaded: boolean;
  configured: boolean;
  disabledReason: string | null;
  providerId: "gemini" | "openai";
  provider: string;
  privacyTarget: string;
  isFreeTier: boolean;
  model: string;
}

export default function NaturalLanguageIntake({
  onAddDrafts,
}: {
  onAddDrafts: (newDrafts: Draft[]) => void;
}) {
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ReviewCandidate[]>([]);
  const [aiStatus, setAiStatus] = useState<AiStatus>({
    loaded: false,
    configured: false,
    disabledReason: null,
    providerId: "gemini",
    provider: "Google Gemini",
    privacyTarget: "Google",
    isFreeTier: true,
    model: "gemini-3.8-flash",
  });

  useEffect(() => {
    let active = true;
    fetch("/api/parse-workload")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setAiStatus({
          loaded: true,
          configured: Boolean(data.configured),
          disabledReason:
            typeof data.disabledReason === "string"
              ? data.disabledReason
              : null,
          providerId: data.providerId === "openai" ? "openai" : "gemini",
          provider: String(data.provider || "Google Gemini"),
          privacyTarget: String(data.privacyTarget || "Google"),
          isFreeTier: Boolean(data.isFreeTier ?? true),
          model: String(data.model || "gemini-3.8-flash"),
        });
      })
      .catch(() => {
        if (!active) return;
        setAiStatus((prev) => ({
          ...prev,
          loaded: true,
          configured: false,
          disabledReason:
            "AI extraction availability could not be verified. Manual entry below remains available.",
        }));
      });
    return () => {
      active = false;
    };
  }, []);

  const handleExtract = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = description.trim();
    if (!trimmed) {
      setError("Enter a plain-English workload description first, or use manual entry below.");
      return;
    }
    if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
      setError(
        `Description exceeds ${MAX_DESCRIPTION_LENGTH} characters. Shorten it or split into separate requests.`
      );
      return;
    }

    setLoading(true);
    setError(null);
    setReviewNotice(null);

    try {
      const response = await fetch("/api/parse-workload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: trimmed }),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload || !Array.isArray(payload.candidates)) {
        setError(
          payload?.error ||
            "We couldn't extract this workload. Please try again or use manual entry."
        );
        return;
      }

      const nextCandidates = (
        payload.candidates as ParsedExtractionCandidate[]
      ).map((item) => createReviewCandidate(item));

      setCandidates(nextCandidates);
    } catch {
      setError(
        "We couldn't extract this workload. Please try again or use manual entry."
      );
    } finally {
      setLoading(false);
    }
  };

  const updateCandidate = (
    id: string,
    updater: (current: ReviewCandidate) => ReviewCandidate
  ) => {
    setCandidates((prev) =>
      prev.map((item) => (item.id === id ? updater(item) : item))
    );
    setReviewNotice(null);
  };

  const confirmField = (
    candidate: ReviewCandidate,
    field: ExtractableFieldKey
  ): ExtractableFieldKey[] => {
    if (!candidate.inferredFields.includes(field)) {
      return candidate.confirmedInferredFields;
    }
    if (candidate.confirmedInferredFields.includes(field)) {
      return candidate.confirmedInferredFields;
    }
    return [...candidate.confirmedInferredFields, field];
  };

  const handleAddSingle = (candidate: ReviewCandidate) => {
    if (!isCandidateReadyToAdd(candidate)) {
      setReviewNotice(
        `Review "${candidate.name || "Candidate"}" first: fill all missing required fields and confirm any inferred fields.`
      );
      return;
    }

    const draft = reviewCandidateToDraft(candidate, crypto.randomUUID());
    onAddDrafts([draft]);
    setCandidates((prev) => prev.filter((item) => item.id !== candidate.id));
    setReviewNotice(
      `Added "${draft.name || "Workload"}" to your workload list. Review your list and click Calculate optimization when ready.`
    );
  };

  const handleAddAllValid = () => {
    const ready = candidates.filter(isCandidateReadyToAdd);
    const pending = candidates.filter((item) => !isCandidateReadyToAdd(item));

    if (ready.length === 0) {
      setReviewNotice(
        "No candidates are ready to add yet. Fill missing fields and confirm inferred values first."
      );
      return;
    }

    const draftsToAdd = ready.map((item) =>
      reviewCandidateToDraft(item, crypto.randomUUID())
    );
    onAddDrafts(draftsToAdd);
    setCandidates(pending);

    if (pending.length > 0) {
      setReviewNotice(
        `Added ${ready.length} valid ${ready.length === 1 ? "workload" : "workloads"}. ${pending.length} ${pending.length === 1 ? "candidate still needs" : "candidates still need"} missing values or inferred-field confirmation.`
      );
    } else {
      setReviewNotice(
        `Added all ${ready.length} ${ready.length === 1 ? "workload" : "workloads"} to your list. Click Calculate optimization below when ready.`
      );
    }
  };

  return (
    <section className="intake-card" aria-labelledby="intake-heading">
      <div className="intake-head">
        <div>
          <div className="eyebrow">
            <Sparkles size={11} style={{ display: "inline", marginRight: 5 }} />
            OPTIONAL AI INTAKE
          </div>
          <h3 id="intake-heading">Describe your workload</h3>
          <p>
            Tell us how you use LLMs. We&apos;ll extract the details for you to
            review.
          </p>
        </div>
        <a className="text-link" href="#manual-workloads">
          Skip to manual entry
        </a>
      </div>

      {aiStatus.loaded && !aiStatus.configured && (
        <div className="intake-alert warn" role="status">
          <AlertTriangle size={15} />
          <span>
            {aiStatus.disabledReason ||
              `AI extraction is unavailable because ${
                aiStatus.providerId === "gemini"
                  ? "GEMINI_API_KEY"
                  : "OPENAI_API_KEY"
              } or durable spend-cap storage is not configured on the server.`}{" "}
            Manual entry below works without backend credentials and keeps data
            in your browser.
          </span>
        </div>
      )}

      <form onSubmit={handleExtract}>
        <div className="field full">
          <div className="intake-label-row">
            <label htmlFor="nl-workload-description">
              Plain-English workload description
            </label>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setDescription(EXAMPLE_DESCRIPTION);
                setError(null);
              }}
            >
              Use example
            </button>
          </div>
          <textarea
            id="nl-workload-description"
            rows={4}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            placeholder={EXAMPLE_DESCRIPTION}
            onChange={(e) => setDescription(e.target.value)}
            aria-describedby="nl-intake-privacy"
          />
          <div className="intake-meta">
            <small id="nl-intake-privacy">
              Your description will be sent to {aiStatus.privacyTarget} (
              {aiStatus.provider} · {aiStatus.model}) for extraction. API
              credentials remain on the server, and no optimization runs until
              you review and confirm.
              {aiStatus.isFreeTier
                ? " On the Gemini API Free Tier, inputs and outputs may be reviewed by humans and used by Google to improve its products under Google's API terms. Do not submit sensitive, confidential, or personal information (use manual entry below instead)."
                : ""}
            </small>
            <span className="char-count">
              {description.length}/{MAX_DESCRIPTION_LENGTH}
            </span>
          </div>
        </div>

        {error && (
          <div role="alert" className="intake-error">
            <span>{error}</span>{" "}
            <a className="text-link" href="#manual-workloads">
              Enter workloads manually below
            </a>
          </div>
        )}

        <div className="intake-actions">
          <button
            type="submit"
            className="button"
            disabled={loading || !aiStatus.configured}
          >
            {loading ? (
              <>
                <Loader2 size={15} className="spin" /> Extracting workload
                details...
              </>
            ) : (
              <>
                <Sparkles size={15} /> Extract workload details
              </>
            )}
          </button>
          {candidates.length > 0 && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setCandidates([]);
                setReviewNotice(null);
              }}
            >
              <X size={14} /> Cancel review
            </button>
          )}
        </div>
      </form>

      {reviewNotice && (
        <p className="intake-notice" role="status">
          {reviewNotice}
        </p>
      )}

      {candidates.length > 0 && (
        <div className="review-panel" aria-label="Extracted workload review">
          <div className="review-header">
            <div>
              <h4>Review extracted workloads ({candidates.length})</h4>
              <p>
                Verify extracted values, fill missing numbers, and confirm
                inferred fields before adding to your workload list.
              </p>
            </div>
            <div className="review-bulk-actions">
              {candidates.length > 1 && (
                <button
                  type="button"
                  className="button button-small"
                  onClick={handleAddAllValid}
                >
                  <Plus size={14} /> Add all valid
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setCandidates([]);
                  setReviewNotice(null);
                }}
              >
                Return to manual entry
              </button>
            </div>
          </div>

          {candidates.map((candidate, idx) => {
            const validation = validateReviewCandidate(candidate);
            const unconfirmed = getUnconfirmedInferredFields(candidate);
            const readyToAdd = isCandidateReadyToAdd(candidate);
            const currentProvider = providers.find(
              (p) => p.id === candidate.provider
            );
            const modelInProvider = Boolean(
              currentProvider?.models.some((m) => m.id === candidate.model)
            );
            const modelPricing =
              candidate.provider && candidate.model
                ? findModelPricing(candidate.provider, candidate.model)
                : undefined;

            const validationErrors: Record<string, string> = {};
            if (!validation.success) {
              for (const issue of validation.error.issues) {
                const key = String(issue.path[0]);
                validationErrors[key] ??= issue.message.startsWith("Invalid input")
                  ? "Enter a required number"
                  : issue.message;
              }
            }

            const renderBadge = (field: ExtractableFieldKey) => {
              const isMissing =
                (field === "provider" && !candidate.provider) ||
                (field === "model" && !candidate.model) ||
                (field !== "name" &&
                  field !== "provider" &&
                  field !== "model" &&
                  String(candidate[field]).trim() === "");

              if (isMissing) {
                return <span className="pill pill-missing">Missing</span>;
              }
              if (unconfirmed.includes(field)) {
                return <span className="pill pill-inferred">Inferred</span>;
              }
              if (candidate.inferredFields.includes(field)) {
                return <span className="pill pill-confirmed">Confirmed</span>;
              }
              return null;
            };

            return (
              <article className="review-candidate" key={candidate.id}>
                <div className="review-candidate-head">
                  <div>
                    <span className="card-kicker">
                      EXTRACTED CANDIDATE {idx + 1}
                    </span>
                    <h5>{candidate.name.trim() || `Candidate ${idx + 1}`}</h5>
                  </div>
                  <div className="review-badges">
                    {readyToAdd ? (
                      <span className="pill pill-ready">
                        <CheckCircle2 size={12} /> Ready to add
                      </span>
                    ) : (
                      <span className="pill pill-missing">Needs review</span>
                    )}
                    <button
                      type="button"
                      className="remove"
                      onClick={() =>
                        setCandidates((prev) =>
                          prev.filter((item) => item.id !== candidate.id)
                        )
                      }
                    >
                      <Trash2 size={14} /> Remove
                    </button>
                  </div>
                </div>

                {candidate.modelMatch.warning && (
                  <div className="intake-alert warn">
                    <AlertTriangle size={15} />
                    <div>
                      <p>{candidate.modelMatch.warning}</p>
                      {candidate.modelMatch.candidates.length > 0 && (
                        <div className="candidate-chips">
                          {candidate.modelMatch.candidates.map((option) => (
                            <button
                              key={`${option.provider}-${option.modelId}`}
                              type="button"
                              className="chip-btn"
                              onClick={() =>
                                updateCandidate(candidate.id, (curr) => ({
                                  ...curr,
                                  provider: option.provider,
                                  model: option.modelId,
                                  confirmedInferredFields: confirmField(
                                    curr,
                                    "model"
                                  ),
                                }))
                              }
                            >
                              Use {option.displayName}
                              {!option.priced ? " (no pricing)" : ""}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {candidate.notes.length > 0 && (
                  <div className="review-notes">
                    <strong>Extraction notes:</strong>
                    <ul>
                      {candidate.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {unconfirmed.length > 0 && (
                  <div className="inferred-confirm-box">
                    <span>
                      <strong>Inferred fields to review:</strong>{" "}
                      {unconfirmed.map((f) => fieldLabels[f]).join(", ")} — edit
                      any field to change it, or confirm below.
                    </span>
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          confirmedInferredFields: [...curr.inferredFields],
                        }))
                      }
                    >
                      <Check size={12} /> Confirm inferred values
                    </button>
                  </div>
                )}

                <div className="form-grid">
                  <div className="field full">
                    <label htmlFor={`${candidate.id}-name`}>
                      Workload name {renderBadge("name")}
                    </label>
                    <input
                      id={`${candidate.id}-name`}
                      value={candidate.name}
                      placeholder="e.g. Customer support chatbot"
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          name: e.target.value,
                          confirmedInferredFields: confirmField(curr, "name"),
                        }))
                      }
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-provider`}>
                      Provider {renderBadge("provider")}
                    </label>
                    <select
                      id={`${candidate.id}-provider`}
                      value={candidate.provider}
                      aria-invalid={Boolean(validationErrors.provider)}
                      onChange={(e) => {
                        const nextProvider = providers.find(
                          (p) => p.id === e.target.value
                        );
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          provider: e.target.value,
                          model:
                            curr.provider && curr.provider !== e.target.value
                              ? nextProvider?.models[0]?.id || ""
                              : curr.model,
                          confirmedInferredFields: confirmField(
                            curr,
                            "provider"
                          ),
                        }));
                      }}
                    >
                      <option value="">Select provider...</option>
                      {providers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    {candidate.modelMatch.rawProviderText &&
                      !candidate.provider && (
                        <small className="warn">
                          Stated provider: &quot;
                          {candidate.modelMatch.rawProviderText}&quot;
                        </small>
                      )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-model`}>
                      Model {renderBadge("model")}
                    </label>
                    <select
                      id={`${candidate.id}-model`}
                      value={modelInProvider ? candidate.model : ""}
                      aria-invalid={Boolean(validationErrors.model)}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          model: e.target.value,
                          confirmedInferredFields: confirmField(curr, "model"),
                        }))
                      }
                    >
                      <option value="">
                        {candidate.modelMatch.rawModelText && !modelInProvider
                          ? `Select exact model (stated: "${candidate.modelMatch.rawModelText}")`
                          : "Select model..."}
                      </option>
                      {currentProvider?.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <small
                      className={
                        !candidate.model
                          ? "error"
                          : !modelPricing
                            ? "warn"
                            : ""
                      }
                    >
                      {!candidate.model
                        ? validationErrors.model || "Choose an exact model."
                        : modelPricing
                          ? `Verified list pricing: $${modelPricing.inputPerMillion}/1M input · $${modelPricing.outputPerMillion}/1M output`
                          : "Pricing unavailable for this model — it can be added, but will be excluded from cost totals."}
                    </small>
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-task`}>
                      Task type {renderBadge("taskType")}
                    </label>
                    <select
                      id={`${candidate.id}-task`}
                      value={candidate.taskType}
                      aria-invalid={Boolean(validationErrors.taskType)}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          taskType: e.target.value as TaskType | "",
                          confirmedInferredFields: confirmField(
                            curr,
                            "taskType"
                          ),
                        }))
                      }
                    >
                      <option value="">Select task type...</option>
                      {taskOptions.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-requests`}>
                      Requests per month {renderBadge("requestsPerMonth")}
                    </label>
                    <input
                      id={`${candidate.id}-requests`}
                      type="number"
                      min="1"
                      step="1"
                      value={candidate.requestsPerMonth}
                      placeholder="Enter exact monthly requests"
                      aria-invalid={Boolean(validationErrors.requestsPerMonth)}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          requestsPerMonth: e.target.value,
                          confirmedInferredFields: confirmField(
                            curr,
                            "requestsPerMonth"
                          ),
                        }))
                      }
                    />
                    {validationErrors.requestsPerMonth && (
                      <small className="error">
                        {validationErrors.requestsPerMonth}
                      </small>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-input-tokens`}>
                      Average input tokens {renderBadge("averageInputTokens")}
                    </label>
                    <input
                      id={`${candidate.id}-input-tokens`}
                      type="number"
                      min="0"
                      step="1"
                      value={candidate.averageInputTokens}
                      placeholder="Enter avg input tokens"
                      aria-invalid={Boolean(validationErrors.averageInputTokens)}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          averageInputTokens: e.target.value,
                          confirmedInferredFields: confirmField(
                            curr,
                            "averageInputTokens"
                          ),
                        }))
                      }
                    />
                    {validationErrors.averageInputTokens && (
                      <small className="error">
                        {validationErrors.averageInputTokens}
                      </small>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor={`${candidate.id}-output-tokens`}>
                      Average output tokens {renderBadge("averageOutputTokens")}
                    </label>
                    <input
                      id={`${candidate.id}-output-tokens`}
                      type="number"
                      min="0"
                      step="1"
                      value={candidate.averageOutputTokens}
                      placeholder="Enter avg output tokens"
                      aria-invalid={Boolean(
                        validationErrors.averageOutputTokens
                      )}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          averageOutputTokens: e.target.value,
                          confirmedInferredFields: confirmField(
                            curr,
                            "averageOutputTokens"
                          ),
                        }))
                      }
                    />
                    {validationErrors.averageOutputTokens && (
                      <small className="error">
                        {validationErrors.averageOutputTokens}
                      </small>
                    )}
                  </div>

                  <div className="half">
                    <div className="field">
                      <label htmlFor={`${candidate.id}-prefix`}>
                        Repeated input / shared context (%){" "}
                        {renderBadge("repeatedPrefixPercentage")}
                      </label>
                      <input
                        id={`${candidate.id}-prefix`}
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={candidate.repeatedPrefixPercentage}
                        placeholder="Required (0–100)"
                        aria-invalid={Boolean(
                          validationErrors.repeatedPrefixPercentage
                        )}
                        onChange={(e) =>
                          updateCandidate(candidate.id, (curr) => ({
                            ...curr,
                            repeatedPrefixPercentage: e.target.value,
                            confirmedInferredFields: confirmField(
                              curr,
                              "repeatedPrefixPercentage"
                            ),
                          }))
                        }
                      />
                      <small
                        className={
                          validationErrors.repeatedPrefixPercentage
                            ? "error"
                            : ""
                        }
                      >
                        {validationErrors.repeatedPrefixPercentage ||
                          "Enter an exact percentage (0 if none); vague terms are never auto-converted."}
                      </small>
                    </div>
                  </div>

                  <div className="half">
                    <div className="field">
                      <label htmlFor={`${candidate.id}-batch`}>
                        Requests that can wait up to 24 hours (%){" "}
                        {renderBadge("batchEligiblePercentage")}
                      </label>
                      <input
                        id={`${candidate.id}-batch`}
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        value={candidate.batchEligiblePercentage}
                        placeholder="Required (0–100)"
                        aria-invalid={Boolean(
                          validationErrors.batchEligiblePercentage
                        )}
                        onChange={(e) =>
                          updateCandidate(candidate.id, (curr) => ({
                            ...curr,
                            batchEligiblePercentage: e.target.value,
                            confirmedInferredFields: confirmField(
                              curr,
                              "batchEligiblePercentage"
                            ),
                          }))
                        }
                      />
                      <small
                        className={
                          validationErrors.batchEligiblePercentage
                            ? "error"
                            : ""
                        }
                      >
                        {validationErrors.batchEligiblePercentage ||
                          "Enter an exact percentage (0 if real-time only)."}
                      </small>
                    </div>
                  </div>

                  <div className="field full">
                    <label htmlFor={`${candidate.id}-quality`}>
                      Quality requirement {renderBadge("qualityRequirement")}
                    </label>
                    <select
                      id={`${candidate.id}-quality`}
                      value={candidate.qualityRequirement}
                      aria-invalid={Boolean(
                        validationErrors.qualityRequirement
                      )}
                      onChange={(e) =>
                        updateCandidate(candidate.id, (curr) => ({
                          ...curr,
                          qualityRequirement: e.target.value as
                            | QualityRequirement
                            | "",
                          confirmedInferredFields: confirmField(
                            curr,
                            "qualityRequirement"
                          ),
                        }))
                      }
                    >
                      <option value="">Select quality requirement...</option>
                      {qualityOptions.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="review-card-footer">
                  <button
                    type="button"
                    className="button button-small"
                    disabled={!readyToAdd}
                    onClick={() => handleAddSingle(candidate)}
                  >
                    <Plus size={14} /> Add to my workloads
                  </button>
                  {!readyToAdd && (
                    <span className="draft-note">
                      Complete missing fields and confirm inferred values before
                      adding.
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
