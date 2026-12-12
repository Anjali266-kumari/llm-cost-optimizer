import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadDrafts,
  loadPreservedWorkloads,
  loadWorkloads,
  saveDrafts,
  saveWorkloads,
} from "../src/lib/storage";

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
  });
});
