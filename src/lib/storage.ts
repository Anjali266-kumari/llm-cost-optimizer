import { getUtcTodayIso, isPricingCurrent, pricing } from "../data/pricing";
import { workloadFieldsSchema, workloadSchema } from "../schemas/workload";
import type { ModelPricing } from "../types/pricing";
import type { Workload } from "../types/workload";

const KEY = "meterline-workloads-v1";
const DRAFTS_KEY = `${KEY}-drafts`;
const ANALYSIS_KEY = `${KEY}-analysis`;

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJson(key: string): unknown {
  if (!hasLocalStorage()) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): boolean {
  if (!hasLocalStorage()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads validated Workload[] from browser storage.
 * Ignores malformed JSON, non-array payloads, or invalid items without throwing.
 */
export function loadWorkloads(): Workload[] {
  const parsed = readJson(KEY);
  if (!Array.isArray(parsed)) return [];
  const valid: Workload[] = [];
  for (const item of parsed) {
    const result = workloadSchema.safeParse(item);
    if (result.success) {
      valid.push(result.data);
    }
  }
  return valid;
}

/**
 * Loads saved workloads including any with legacy/removed model names so
 * existing user data is preserved and surfaced with a warning instead of dropped.
 */
export function loadPreservedWorkloads(): Workload[] {
  const parsed = readJson(KEY);
  if (!Array.isArray(parsed)) return [];
  const items: Workload[] = [];
  for (const item of parsed) {
    const result = workloadFieldsSchema.safeParse(item);
    if (result.success) {
      items.push(result.data);
    }
  }
  return items;
}

export function saveWorkloads(items: Workload[]): boolean {
  return writeJson(KEY, items);
}

/**
 * Keeps incomplete form entries separately from validated Workload[] data.
 */
export function loadDrafts(): unknown {
  return readJson(DRAFTS_KEY);
}

export function saveDrafts(drafts: unknown): boolean {
  return writeJson(DRAFTS_KEY, drafts);
}

export interface PricingSnapshotMetadata {
  calculatedDateIso: string;
  pricingFingerprint: string;
}

export interface SavedAnalysisSnapshot {
  workloads: Workload[];
  calculatedDateIso: string | null;
  pricingFingerprint: string | null;
}

function hashDeterministic(value: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0xdeadbeef;
  for (let i = 0; i < value.length; i++) {
    const ch = value.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}

/**
 * Produces a deterministic, non-PII fingerprint of the active pricing registry
 * and each entry's UTC expiration status (`isPricingCurrent`) on the given date.
 * Any rate change, model addition/removal, `validThrough` rollover, or 90-day
 * expiration flips the fingerprint so restored snapshots surface the change.
 */
export function computePricingSnapshotMetadata(
  referenceDateIso: string = getUtcTodayIso(),
  registry: ModelPricing[] = pricing
): PricingSnapshotMetadata {
  const canonical = registry.map((entry) => [
    entry.provider,
    entry.modelId,
    entry.inputPerMillion,
    entry.outputPerMillion,
    entry.cachedInputPerMillion ?? null,
    entry.batchInputPerMillion ?? null,
    entry.batchOutputPerMillion ?? null,
    entry.checkedAt,
    entry.validThrough ?? null,
    isPricingCurrent(entry, referenceDateIso),
  ]);
  return {
    calculatedDateIso: referenceDateIso,
    pricingFingerprint: hashDeterministic(JSON.stringify(canonical)),
  };
}

function sanitizeWorkloads(items: unknown[]): Workload[] {
  const sanitized: Workload[] = [];
  for (const item of items) {
    const result = workloadFieldsSchema.safeParse(item);
    if (result.success) {
      sanitized.push(result.data);
    }
  }
  return sanitized;
}

/**
 * Restores the last calculated Workload[] snapshot together with its pricing
 * fingerprint and UTC calculation date (strictly stripped of any non-workload PII).
 * Also supports legacy bare Workload[] payloads, leaving metadata null so the UI
 * flags pricing verification status as unknown/recalculated.
 */
export function loadSavedAnalysisSnapshot(): SavedAnalysisSnapshot | null {
  const parsed = readJson(ANALYSIS_KEY);
  if (Array.isArray(parsed)) {
    const workloads = sanitizeWorkloads(parsed);
    return workloads.length > 0
      ? { workloads, calculatedDateIso: null, pricingFingerprint: null }
      : null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.workloads)) return null;
  const workloads = sanitizeWorkloads(record.workloads);
  if (workloads.length === 0) return null;
  return {
    workloads,
    calculatedDateIso:
      typeof record.calculatedDateIso === "string"
        ? record.calculatedDateIso
        : null,
    pricingFingerprint:
      typeof record.pricingFingerprint === "string"
        ? record.pricingFingerprint
        : null,
  };
}

export function loadSavedAnalysis(): Workload[] | null {
  return loadSavedAnalysisSnapshot()?.workloads ?? null;
}

export function saveAnalysis(
  items: Workload[] | null,
  metadata: PricingSnapshotMetadata = computePricingSnapshotMetadata()
): boolean {
  if (!hasLocalStorage()) return false;
  if (!items || items.length === 0) {
    try {
      window.localStorage.removeItem(ANALYSIS_KEY);
      return true;
    } catch {
      return false;
    }
  }
  const sanitized = sanitizeWorkloads(items);
  if (sanitized.length === 0) {
    try {
      window.localStorage.removeItem(ANALYSIS_KEY);
      return true;
    } catch {
      return false;
    }
  }
  return writeJson(ANALYSIS_KEY, {
    workloads: sanitized,
    calculatedDateIso: metadata.calculatedDateIso,
    pricingFingerprint: metadata.pricingFingerprint,
  });
}
