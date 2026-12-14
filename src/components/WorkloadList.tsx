"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Plus, ShieldCheck } from "lucide-react";
import {
  computePricingSnapshotMetadata,
  loadDrafts,
  loadPreservedWorkloads,
  loadSavedAnalysisSnapshot,
  saveAnalysis,
  saveDrafts,
  saveWorkloads,
  type SavedAnalysisSnapshot,
} from "../lib/storage";
import { z } from "zod";
import {
  qualityRequirements,
  taskTypes,
  workloadSchema,
} from "../schemas/workload";
import type { Workload } from "../types/workload";
import WorkloadCard from "./WorkloadCard";
import AnalysisResults from "./AnalysisResults";
import NaturalLanguageIntake from "./NaturalLanguageIntake";

export type Draft = Omit<
  Workload,
  | "requestsPerMonth"
  | "averageInputTokens"
  | "averageOutputTokens"
  | "repeatedPrefixPercentage"
  | "batchEligiblePercentage"
> &
  Record<
    | "requestsPerMonth"
    | "averageInputTokens"
    | "averageOutputTokens"
    | "repeatedPrefixPercentage"
    | "batchEligiblePercentage",
    string
  >;

const toDraft = (w: Workload): Draft => ({
  ...w,
  requestsPerMonth: String(w.requestsPerMonth),
  averageInputTokens: String(w.averageInputTokens),
  averageOutputTokens: String(w.averageOutputTokens),
  repeatedPrefixPercentage: String(w.repeatedPrefixPercentage),
  batchEligiblePercentage: String(w.batchEligiblePercentage),
});

const stringOrNumber = z
  .union([z.string(), z.number()])
  .transform((value) => String(value));

const draftSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  provider: z.string(),
  model: z.string(),
  requestsPerMonth: stringOrNumber,
  averageInputTokens: stringOrNumber,
  averageOutputTokens: stringOrNumber,
  taskType: z.enum(taskTypes),
  qualityRequirement: z.enum(qualityRequirements),
  repeatedPrefixPercentage: stringOrNumber,
  batchEligiblePercentage: stringOrNumber,
  inferredFields: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((value) => value ?? undefined),
});

const numericKeys = [
  "requestsPerMonth",
  "averageInputTokens",
  "averageOutputTokens",
  "repeatedPrefixPercentage",
  "batchEligiblePercentage",
] as const;

export function parseDraft(d: Draft) {
  const value: Record<string, unknown> = { ...d };
  for (const key of numericKeys) {
    value[key] = d[key].trim() === "" ? undefined : Number(d[key]);
  }
  return workloadSchema.safeParse(value);
}

const createBlankDraft = (): Draft => ({
  id: crypto.randomUUID(),
  name: "",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: "",
  averageInputTokens: "",
  averageOutputTokens: "",
  taskType: "chat",
  qualityRequirement: "good_enough",
  repeatedPrefixPercentage: "0",
  batchEligiblePercentage: "0",
});

function parseSavedDrafts(raw: unknown): Draft[] | null {
  if (!Array.isArray(raw)) return null;
  const items: Draft[] = [];
  for (const entry of raw) {
    const parsed = draftSchema.safeParse(entry);
    if (parsed.success) {
      items.push(parsed.data);
    }
  }
  return items;
}

export default function WorkloadList() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [analysis, setAnalysis] = useState<SavedAnalysisSnapshot | null>(null);

  // Hydrate browser-only storage after initial mount to avoid SSR mismatches.
  useEffect(() => {
    const savedDrafts = parseSavedDrafts(loadDrafts());
    const preservedWorkloads = loadPreservedWorkloads();
    if (savedDrafts !== null && (savedDrafts.length > 0 || preservedWorkloads.length === 0)) {
      const seenIds = new Set(savedDrafts.map((item) => item.id));
      const missingPreserved = preservedWorkloads
        .filter((item) => !seenIds.has(item.id))
        .map(toDraft);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDrafts([...savedDrafts, ...missingPreserved]);
    } else {
      setDrafts(preservedWorkloads.map(toDraft));
    }
    const savedAnalysis = loadSavedAnalysisSnapshot();
    if (savedAnalysis) {
      setAnalysis(savedAnalysis);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const valid = drafts
      .map(parseDraft)
      .filter((result) => result.success)
      .map((result) => result.data);
    const workloadsSaved = saveWorkloads(valid);
    const draftsSaved = saveDrafts(drafts);
    const analysisSaved = analysis
      ? saveAnalysis(analysis.workloads, {
          calculatedDateIso:
            analysis.calculatedDateIso ??
            computePricingSnapshotMetadata().calculatedDateIso,
          pricingFingerprint: analysis.pricingFingerprint ?? "",
        })
      : saveAnalysis(null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStorageError(!workloadsSaved || !draftsSaved || !analysisSaved);
  }, [drafts, analysis, ready]);

  const valid = drafts
    .map(parseDraft)
    .filter((result) => result.success)
    .map((result) => result.data);

  const sum = (fn: (w: Workload) => number) =>
    valid.reduce((total, item) => total + fn(item), 0);

  const currentPricingMetadata = computePricingSnapshotMetadata();
  const isStale =
    analysis !== null &&
    JSON.stringify(analysis.workloads) !== JSON.stringify(valid);
  const isPricingOutdated =
    analysis !== null &&
    analysis.pricingFingerprint !== currentPricingMetadata.pricingFingerprint;

  const calculateSnapshot = () => {
    setAnalysis({
      workloads: valid,
      ...computePricingSnapshotMetadata(),
    });
  };

  return (
    <section className="workloads section" id="workloads">
      <div className="container">
        <div className="workload-heading">
          <div>
            <div className="eyebrow">YOUR WORKLOADS</div>
            <h2>Describe your LLM workloads</h2>
            <p>
              Use optional plain-English AI extraction or enter each workload
              manually below. Manual entries stay in browser storage.
            </p>
          </div>
          <button
            type="button"
            className="button"
            onClick={() => setDrafts((prev) => [...prev, createBlankDraft()])}
          >
            <Plus size={15} /> Add another workload
          </button>
        </div>

        <NaturalLanguageIntake
          onAddDrafts={(newDrafts) =>
            setDrafts((prev) => [...prev, ...newDrafts])
          }
        />

        <div id="manual-workloads" className="manual-anchor" />

        <div className="stats" aria-label="Monthly usage summary">
          <div>
            <span>VALID WORKLOADS</span>
            <strong>{valid.length}</strong>
          </div>
          <div>
            <span>MONTHLY REQUESTS</span>
            <strong>{sum((w) => w.requestsPerMonth).toLocaleString()}</strong>
          </div>
          <div>
            <span>INPUT TOKENS / MONTH</span>
            <strong>
              {sum(
                (w) => w.requestsPerMonth * w.averageInputTokens
              ).toLocaleString()}
            </strong>
          </div>
          <div>
            <span>OUTPUT TOKENS / MONTH</span>
            <strong>
              {sum(
                (w) => w.requestsPerMonth * w.averageOutputTokens
              ).toLocaleString()}
            </strong>
          </div>
        </div>

        {storageError && (
          <p role="alert" className="error">
            Browser storage is unavailable. Your changes may not survive a
            refresh.
          </p>
        )}

        {ready && drafts.length === 0 && (
          <div className="empty">
            <div className="empty-icon">
              <Plus size={20} />
            </div>
            <h3>Start with your first workload</h3>
            <p>
              Add an AI feature or workflow to inspect monthly volume and
              optimization opportunities.
            </p>
            <button
              type="button"
              className="button"
              onClick={() => setDrafts([createBlankDraft()])}
            >
              <Plus size={15} /> Add a workload
            </button>
          </div>
        )}

        <div className="cards">
          {drafts.map((draft, index) => (
            <WorkloadCard
              key={draft.id}
              draft={draft}
              index={index}
              onChange={(next) =>
                setDrafts((items) =>
                  items.map((item) => (item.id === draft.id ? next : item))
                )
              }
              onRemove={() =>
                setDrafts((items) =>
                  items.filter((item) => item.id !== draft.id)
                )
              }
            />
          ))}
        </div>

        {drafts.length > 0 && (
          <button
            type="button"
            className="add-bottom"
            onClick={() => setDrafts((prev) => [...prev, createBlankDraft()])}
          >
            <Plus size={16} /> Add another workload
          </button>
        )}

        <div className="summary">
          <div>
            <ShieldCheck size={18} />
            <div>
              <strong>Ready for deterministic optimization?</strong>
              <p>
                {valid.length > 0
                  ? "Calculate baseline spend and savings across verified model prices."
                  : "Complete at least one valid workload to calculate cost optimization."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="calculate"
            disabled={valid.length === 0}
            onClick={calculateSnapshot}
          >
            Calculate optimization <ArrowRight size={15} />
          </button>
        </div>

        {analysis && (
          <AnalysisResults
            workloads={analysis.workloads}
            isStale={isStale}
            isPricingOutdated={isPricingOutdated}
            previousCalculatedDate={analysis.calculatedDateIso}
            canRecalculate={valid.length > 0}
            onRecalculate={calculateSnapshot}
          />
        )}
      </div>
    </section>
  );
}
