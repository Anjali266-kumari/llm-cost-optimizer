import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computePricingSnapshotMetadata,
  loadDrafts,
  loadPreservedWorkloads,
  loadSavedAnalysis,
  loadSavedAnalysisSnapshot,
  loadWorkloads,
  saveAnalysis,
  saveDrafts,
  saveWorkloads,
} from "../src/lib/storage";
import { pricing } from "../src/data/pricing";

const validWorkload = {
  id: "w-1",
  name: "Support bot",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: 1000,
  averageInputTokens: 500,
  averageOutputTokens: 200,
  taskType: "chat" as const,
  qualityRequirement: "good_enough" as const,
  repeatedPrefixPercentage: 50,
  batchEligiblePercentage: 20,
};

function mockWindowStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal("window", { localStorage });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("storage helpers", () => {
  it("safely returns defaults when running outside a browser", () => {
    expect(loadWorkloads()).toEqual([]);
    expect(loadPreservedWorkloads()).toEqual([]);
    expect(loadDrafts()).toBeNull();
    expect(saveWorkloads([validWorkload])).toBe(false);
    expect(saveDrafts([])).toBe(false);
  });

  it("handles malformed JSON and non-array payloads gracefully", () => {
    mockWindowStorage({
      "meterline-workloads-v1": "{not valid json",
      "meterline-workloads-v1-drafts": "{broken",
    });
    expect(loadWorkloads()).toEqual([]);
    expect(loadPreservedWorkloads()).toEqual([]);
    expect(loadDrafts()).toBeNull();

    mockWindowStorage({
      "meterline-workloads-v1": JSON.stringify({ unexpected: true }),
    });
    expect(loadWorkloads()).toEqual([]);
  });

  it("keeps valid items when another item in storage is invalid or legacy", () => {
    const legacyWorkload = {
      ...validWorkload,
      id: "w-legacy",
      provider: "anthropic",
      model: "Claude Sonnet",
    };

    mockWindowStorage({
      "meterline-workloads-v1": JSON.stringify([
        validWorkload,
        { id: "corrupt", requestsPerMonth: -10 },
        legacyWorkload,
      ]),
    });

    const strict = loadWorkloads();
    expect(strict).toHaveLength(1);
    expect(strict[0].id).toBe("w-1");

    const preserved = loadPreservedWorkloads();
    expect(preserved).toHaveLength(2);
    expect(preserved.map((item) => item.id)).toEqual(["w-1", "w-legacy"]);
  });

  it("returns false instead of throwing if localStorage.setItem fails", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("QuotaExceededError");
        },
      },
    });
    expect(saveWorkloads([validWorkload])).toBe(false);
    expect(saveDrafts([validWorkload])).toBe(false);
    expect(saveAnalysis([validWorkload])).toBe(false);
  });

  it("persists and restores analysis snapshots without contact fields and handles clearing or corruption", () => {
    expect(loadSavedAnalysis()).toBeNull();
    expect(saveAnalysis([validWorkload])).toBe(false);

    const store = mockWindowStorage();
    const pollutedWorkload = {
      ...validWorkload,
      email: "private@example.com",
      company: "Private Co",
      role: "CTO",
    };

    expect(saveAnalysis([pollutedWorkload as typeof validWorkload])).toBe(true);
    const rawSaved = store.get("meterline-workloads-v1-analysis") ?? "";
    expect(rawSaved).not.toContain("private@example.com");
    expect(rawSaved).not.toContain("Private Co");

    const loaded = loadSavedAnalysis();
    expect(loaded).toHaveLength(1);
    expect(loaded?.[0]).toEqual(validWorkload);

    expect(saveAnalysis(null)).toBe(true);
    expect(store.has("meterline-workloads-v1-analysis")).toBe(false);
    expect(loadSavedAnalysis()).toBeNull();

    store.set("meterline-workloads-v1-analysis", "{broken");
    expect(loadSavedAnalysis()).toBeNull();
  });

  it("changes pricingFingerprint when rates change or pricing expires, and marks legacy arrays as missing pricing metadata", () => {
    const dec14 = computePricingSnapshotMetadata("2026-12-14", pricing);
    const dec15 = computePricingSnapshotMetadata("2026-12-15", pricing);
    expect(dec14.pricingFingerprint).toBe(dec15.pricingFingerprint);

    // gemini-3.8-flash promo ends validThrough 2026-12-31
    const dec31 = computePricingSnapshotMetadata("2026-12-31", pricing);
    const jan01 = computePricingSnapshotMetadata("2027-01-01", pricing);
    expect(jan01.pricingFingerprint).not.toBe(dec31.pricingFingerprint);

    // 90-day freshness rollover on 2026-12-13 entries (2027-03-13 -> 2027-03-14)
    const day90 = computePricingSnapshotMetadata("2027-03-13", pricing);
    const day91 = computePricingSnapshotMetadata("2027-03-14", pricing);
    expect(day91.pricingFingerprint).not.toBe(day90.pricingFingerprint);

    // Rate change in registry flips fingerprint
    const modifiedPricing = pricing.map((entry, idx) =>
      idx === 0 ? { ...entry, inputPerMillion: entry.inputPerMillion + 1 } : entry
    );
    const updatedRates = computePricingSnapshotMetadata("2026-12-14", modifiedPricing);
    expect(updatedRates.pricingFingerprint).not.toBe(dec14.pricingFingerprint);

    // Legacy bare array format restores workloads with null pricing metadata so notice fires
    const store = mockWindowStorage({
      "meterline-workloads-v1-analysis": JSON.stringify([validWorkload]),
    });
    const legacySnapshot = loadSavedAnalysisSnapshot();
    expect(legacySnapshot?.workloads).toEqual([validWorkload]);
    expect(legacySnapshot?.calculatedDateIso).toBeNull();
    expect(legacySnapshot?.pricingFingerprint).toBeNull();

    expect(saveAnalysis([validWorkload], dec14)).toBe(true);
    const taggedSnapshot = loadSavedAnalysisSnapshot();
    expect(taggedSnapshot).toEqual({
      workloads: [validWorkload],
      calculatedDateIso: "2026-12-14",
      pricingFingerprint: dec14.pricingFingerprint,
    });
    expect(store.get("meterline-workloads-v1-analysis")).toContain(
      dec14.pricingFingerprint
    );
  });
});
