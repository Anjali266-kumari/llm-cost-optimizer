import { workloadFieldsSchema, workloadSchema } from "../schemas/workload";
import type { Workload } from "../types/workload";

const KEY = "meterline-workloads-v1";
const DRAFTS_KEY = `${KEY}-drafts`;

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
