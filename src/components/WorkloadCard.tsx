"use client";

import { useState } from "react";
import { CircleDot, Trash2 } from "lucide-react";
import { providers } from "../data/providers";
import { findModelPricing } from "../data/pricing";
import { parseDraft, type Draft } from "./WorkloadList";

const tasks: [Draft["taskType"], string][] = [
  ["chat", "Chat"],
  ["classification", "Classification / Extraction"],
  ["summarization", "Summarization"],
  ["code_generation", "Code Generation"],
  ["rag_qa", "RAG / Q&A"],
  ["agentic", "Agentic / Multi-step"],
];

const qualities: [Draft["qualityRequirement"], string, string][] = [
  ["frontier", "Must stay frontier", "Frontier-tier models only"],
  ["good_enough", "Good enough is fine", "Frontier or strong models"],
  ["cheapest", "Cheapest that works", "Include economy models"],
];

type NumericFieldKey =
  | "requestsPerMonth"
  | "averageInputTokens"
  | "averageOutputTokens"
  | "repeatedPrefixPercentage"
  | "batchEligiblePercentage";

export default function WorkloadCard({
  draft,
  index,
  onChange,
  onRemove,
}: {
  draft: Draft;
  index: number;
  onChange: (d: Draft) => void;
  onRemove: () => void;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const parsed = parseDraft(draft);
  const errors: Record<string, string> = {};

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      errors[key] ??= issue.message.startsWith("Invalid input")
        ? "Please enter a valid number"
        : issue.message;
    }
  }

  const currentProvider = providers.find((p) => p.id === draft.provider);
  const modelInProvider = Boolean(
    currentProvider?.models.some((m) => m.id === draft.model)
  );
  const modelPricing = findModelPricing(draft.provider, draft.model);

  const update = (key: keyof Draft, value: string) =>
    onChange({ ...draft, [key]: value });

  const blur = (key: string) => setTouched((t) => ({ ...t, [key]: true }));

  const shouldShowError = (key: NumericFieldKey) =>
    Boolean(errors[key] && (touched[key] || draft[key].trim() !== ""));

  const renderNumericField = (
    key: NumericFieldKey,
    label: string,
    placeholder: string,
    help: string
  ) => {
    const showError = shouldShowError(key);
    return (
      <div className="field">
        <label htmlFor={`${draft.id}-${key}`}>{label}</label>
        <input
          id={`${draft.id}-${key}`}
          type="number"
          min="0"
          max={key.includes("Percentage") ? 100 : undefined}
          step={key.includes("Percentage") ? "any" : "1"}
          value={draft[key]}
          placeholder={placeholder}
          onChange={(e) => update(key, e.target.value)}
          onBlur={() => blur(key)}
          aria-invalid={showError}
          aria-describedby={`${draft.id}-${key}-help`}
        />
        <small
          id={`${draft.id}-${key}-help`}
          className={showError ? "error" : ""}
        >
          {showError ? errors[key] : help}
        </small>
      </div>
    );
  };

  return (
    <article
      id={`workload-card-${draft.id}`}
      className="workload-card"
    >
      <div className="card-title">
        <div>
          <span className="card-icon">
            <CircleDot size={16} />
          </span>
          <div>
            <span className="card-kicker">WORKLOAD {index + 1}</span>
            <h3>{draft.name?.trim() || `Workload ${index + 1}`}</h3>
          </div>
        </div>
        <button
          type="button"
          className="remove"
          onClick={onRemove}
          aria-label={`Remove workload ${index + 1}`}
        >
          <Trash2 size={14} /> Remove
        </button>
      </div>

      <div className="form-grid">
        <div className="field full">
          <label htmlFor={`${draft.id}-name`}>
            Workload name <span>OPTIONAL</span>
          </label>
          <input
            id={`${draft.id}-name`}
            value={draft.name || ""}
            placeholder="e.g. Customer support chatbot"
            onChange={(e) => update("name", e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor={`${draft.id}-provider`}>Provider</label>
          <select
            id={`${draft.id}-provider`}
            value={draft.provider}
            onChange={(e) => {
              const nextProvider = providers.find(
                (p) => p.id === e.target.value
              );
              onChange({
                ...draft,
                provider: e.target.value,
                model: nextProvider?.models[0]?.id || "",
              });
            }}
          >
            {!currentProvider && draft.provider && (
              <option value={draft.provider}>
                {draft.provider} (Saved / unavailable)
              </option>
            )}
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={`${draft.id}-model`}>Model</label>
          <select
            id={`${draft.id}-model`}
            value={draft.model}
            aria-invalid={!modelInProvider || Boolean(errors.model)}
            aria-describedby={`${draft.id}-model-help`}
            onChange={(e) => update("model", e.target.value)}
          >
            {!modelInProvider && draft.model && (
              <option value={draft.model}>
                {draft.model} (Legacy / unavailable)
              </option>
            )}
            {currentProvider?.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <small
            id={`${draft.id}-model-help`}
            className={!modelInProvider ? "warn" : ""}
          >
            {!modelInProvider
              ? `Saved model "${draft.model}" is no longer in the active catalog and has no verified pricing. Keep it for reference or pick a current model.`
              : modelPricing
                ? `Verified list pricing: $${modelPricing.inputPerMillion}/1M input · $${modelPricing.outputPerMillion}/1M output`
                : "Pricing unavailable for this model — it stays saved, but is excluded from cost totals."}
          </small>
        </div>

        <div className="field">
          <label htmlFor={`${draft.id}-task`}>Task type</label>
          <select
            id={`${draft.id}-task`}
            value={draft.taskType}
            onChange={(e) => update("taskType", e.target.value)}
          >
            {tasks.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {renderNumericField(
          "requestsPerMonth",
          "Requests per month",
          "40000",
          "Whole number greater than 0."
        )}
        {renderNumericField(
          "averageInputTokens",
          "Average input tokens",
          "2000",
          "Average prompt/context tokens per request."
        )}
        {renderNumericField(
          "averageOutputTokens",
          "Average output tokens",
          "500",
          "Average generated tokens per request."
        )}

        <div className="half">
          {renderNumericField(
            "repeatedPrefixPercentage",
            "Repeated input / shared context (%)",
            "60",
            "Share of input tokens repeated across requests (0–100%)."
          )}
        </div>
        <div className="half">
          {renderNumericField(
            "batchEligiblePercentage",
            "Requests that can wait up to 24 hours (%)",
            "30",
            "Share of requests suitable for async batch processing (0–100%)."
          )}
        </div>

        <fieldset className="quality full">
          <legend>Quality requirement</legend>
          <div>
            {qualities.map(([value, label, description]) => (
              <label
                key={value}
                className={draft.qualityRequirement === value ? "selected" : ""}
              >
                <input
                  type="radio"
                  name={`${draft.id}-quality`}
                  checked={draft.qualityRequirement === value}
                  onChange={() => update("qualityRequirement", value)}
                />
                <span>
                  {label}
                  <small>{description}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {!parsed.success && (
        <p className="draft-note">
          {!modelInProvider
            ? "Choose an active model above or keep this saved draft as a reference."
            : "Complete all fields with valid values to include this workload in the summary and optimization."}
        </p>
      )}
    </article>
  );
}
