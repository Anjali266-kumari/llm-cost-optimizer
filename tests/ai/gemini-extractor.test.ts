import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GEMINI_MODEL,
  extractWorkloadsWithGemini,
  GEMINI_TIMEOUT_MS,
} from "../../src/lib/ai/geminiExtractor";
import {
  getActiveAiProvider,
  getAiProviderStatus,
} from "../../src/lib/ai/extractor";

const prevProvider = process.env.AI_EXTRACTION_PROVIDER;
const prevGeminiKey = process.env.GEMINI_API_KEY;
const prevGeminiModel = process.env.GEMINI_EXTRACTION_MODEL;
const prevOpenAiKey = process.env.OPENAI_API_KEY;
const prevSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const prevSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const prevPublicAi = process.env.ENABLE_PUBLIC_AI_EXTRACTION;

afterEach(() => {
  if (prevProvider === undefined) delete process.env.AI_EXTRACTION_PROVIDER;
  else process.env.AI_EXTRACTION_PROVIDER = prevProvider;

  if (prevGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = prevGeminiKey;

  if (prevGeminiModel === undefined) delete process.env.GEMINI_EXTRACTION_MODEL;
  else process.env.GEMINI_EXTRACTION_MODEL = prevGeminiModel;

  if (prevOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = prevOpenAiKey;

  if (prevSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupabaseUrl;

  if (prevSupabaseKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupabaseKey;

  if (prevPublicAi === undefined) delete process.env.ENABLE_PUBLIC_AI_EXTRACTION;
  else process.env.ENABLE_PUBLIC_AI_EXTRACTION = prevPublicAi;
});

describe("Gemini extractor and provider configuration", () => {
  it("defaults to Google Gemini, keeps public AI disabled until verified, and switches to OpenAI only when configured", () => {
    delete process.env.AI_EXTRACTION_PROVIDER;
    delete process.env.GEMINI_API_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.ENABLE_PUBLIC_AI_EXTRACTION;
    expect(getActiveAiProvider()).toBe("gemini");

    const unconfiguredStatus = getAiProviderStatus();
    expect(unconfiguredStatus.providerId).toBe("gemini");
    expect(unconfiguredStatus.privacyTarget).toBe("Google");
    expect(unconfiguredStatus.isFreeTier).toBe(true);
    expect(unconfiguredStatus.publicAiEnabled).toBe(false);
    expect(unconfiguredStatus.configured).toBe(false);
    expect(unconfiguredStatus.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(GEMINI_TIMEOUT_MS).toBeGreaterThanOrEqual(45_000);
    expect(GEMINI_TIMEOUT_MS).toBeLessThanOrEqual(60_000);

    // Key + Supabase without explicit ENABLE_PUBLIC_AI_EXTRACTION stays disabled.
    process.env.GEMINI_API_KEY = "dummy-gemini-key";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy-service-role-key";
    expect(getAiProviderStatus().keyConfigured).toBe(true);
    expect(getAiProviderStatus().budgetProtectionConfigured).toBe(true);
    expect(getAiProviderStatus().configured).toBe(false);

    // Once operator verifies billing isolation & enables ENABLE_PUBLIC_AI_EXTRACTION=true:
    process.env.ENABLE_PUBLIC_AI_EXTRACTION = "true";
    expect(getAiProviderStatus().configured).toBe(true);

    process.env.AI_EXTRACTION_PROVIDER = "openai";
    expect(getActiveAiProvider()).toBe("openai");
    expect(getAiProviderStatus().privacyTarget).toBe("OpenAI");
  });

  it("handles missing GEMINI_API_KEY gracefully", async () => {
    delete process.env.GEMINI_API_KEY;
    const result = await extractWorkloadsWithGemini(
      "We use GPT-4o for 10k requests/month.",
      { apiKey: "" }
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("not_configured");
    expect(result.status).toBe(503);
    expect(result.message).toContain("GEMINI_API_KEY");
  });

  it("handles Gemini free-tier 429 and RESOURCE_EXHAUSTED quota errors clearly", async () => {
    const quotaFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 429,
            message: "Quota exceeded for quota metric",
            status: "RESOURCE_EXHAUSTED",
          },
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );

    const result = await extractWorkloadsWithGemini(
      "We use GPT-4o for 10k requests/month.",
      { apiKey: "dummy-key", fetchFn: quotaFetch }
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe("rate_limited");
    expect(result.status).toBe(429);
    expect(result.message).toContain("free-tier quota");
    expect(result.message).toContain("manually below");
    expect(result.message).not.toContain("AI Studio");

    const prepayExhaustedFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 402,
            message: "Prepay credit balance exhausted",
            status: "FAILED_PRECONDITION",
          },
        }),
        { status: 402, headers: { "Content-Type": "application/json" } }
      );

    const billingRes = await extractWorkloadsWithGemini(
      "We use GPT-4o for 10k requests/month.",
      { apiKey: "dummy-key", fetchFn: prepayExhaustedFetch }
    );
    expect(billingRes.ok).toBe(false);
    if (!billingRes.ok) {
      expect(billingRes.code).toBe("billing_limit");
      expect(billingRes.status).toBe(503);
      expect(billingRes.message).toContain("manually below");
    }
  });

  it("handles Gemini timeouts and safety blocks gracefully", async () => {
    const abortFetch: typeof fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };

    const timeoutRes = await extractWorkloadsWithGemini("Test description", {
      apiKey: "dummy-key",
      fetchFn: abortFetch,
    });
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.code).toBe("timeout");
      expect(timeoutRes.status).toBe(504);
    }

    const safetyFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ finishReason: "SAFETY", content: { parts: [] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const safetyRes = await extractWorkloadsWithGemini("Test description", {
      apiKey: "dummy-key",
      fetchFn: safetyFetch,
    });
    expect(safetyRes.ok).toBe(false);
    if (!safetyRes.ok) {
      expect(safetyRes.code).toBe("invalid_response");
      expect(safetyRes.status).toBe(502);
    }

    const maxTokensFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "MAX_TOKENS",
              content: { parts: [{ text: "{\"workloads\": [" }] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const maxTokensRes = await extractWorkloadsWithGemini("Test description", {
      apiKey: "dummy-key",
      fetchFn: maxTokensFetch,
    });
    expect(maxTokensRes.ok).toBe(false);
    if (!maxTokensRes.ok) {
      expect(maxTokensRes.code).toBe("invalid_response");
      expect(maxTokensRes.status).toBe(502);
    }
  });

  it("distinguishes invalid key, unavailable model, and network failure", async () => {
    const badKeyFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 400,
            message: "API key not valid. Please pass a valid API key.",
            status: "INVALID_ARGUMENT",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );

    const badKeyRes = await extractWorkloadsWithGemini("Test", {
      apiKey: "bad-key",
      fetchFn: badKeyFetch,
    });
    expect(badKeyRes.ok).toBe(false);
    if (!badKeyRes.ok) {
      expect(badKeyRes.code).toBe("invalid_key");
      expect(badKeyRes.status).toBe(502);
      expect(badKeyRes.message).not.toContain("bad-key");
    }

    const notFoundFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 404,
            message: "Model is not found.",
            status: "NOT_FOUND",
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );

    const notFoundRes = await extractWorkloadsWithGemini("Test", {
      apiKey: "dummy-key",
      fetchFn: notFoundFetch,
    });
    expect(notFoundRes.ok).toBe(false);
    if (!notFoundRes.ok) {
      expect(notFoundRes.code).toBe("unavailable_model");
      expect(notFoundRes.status).toBe(502);
    }

    const netFetch: typeof fetch = async () => {
      throw new TypeError("fetch failed");
    };

    const netRes = await extractWorkloadsWithGemini("Test", {
      apiKey: "dummy-key",
      fetchFn: netFetch,
    });
    expect(netRes.ok).toBe(false);
    if (!netRes.ok) {
      expect(netRes.code).toBe("network_error");
      expect(netRes.status).toBe(502);
    }
  });

  it("ignores Gemini internal thought parts when parsing JSON output", async () => {
    const thinkingFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  { thought: true, text: "Reasoning about schema fields..." },
                  { text: JSON.stringify({ workloads: [] }) },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res = await extractWorkloadsWithGemini("Not an LLM workload.", {
      apiKey: "dummy-key",
      fetchFn: thinkingFetch,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.workloads).toEqual([]);
    }
  });

  it("sends structured output config via x-goog-api-key header and validates response", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: Record<string, unknown> = {};

    const successFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      capturedBody = JSON.parse(String(init?.body ?? "{}"));

      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      workloads: [
                        {
                          name: "Support bot",
                          providerText: "OpenAI",
                          modelText: "GPT-4o",
                          requestsPerMonth: 40000,
                          averageInputTokens: 2000,
                          averageOutputTokens: 500,
                          taskType: "chat",
                          qualityRequirement: null,
                          repeatedPrefixPercentage: null,
                          batchEligiblePercentage: null,
                          inferredFields: ["taskType"],
                          missingFields: [
                            "qualityRequirement",
                            "repeatedPrefixPercentage",
                            "batchEligiblePercentage",
                          ],
                          notes: [
                            "Repeated context was described as 'most requests' without a numeric percentage.",
                          ],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const result = await extractWorkloadsWithGemini(
      "We use GPT-4o for customer support with 40k requests/month.",
      { apiKey: "dummy-secret-for-test", fetchFn: successFetch }
    );

    expect(capturedUrl).toContain(
      `models/${DEFAULT_GEMINI_MODEL}:generateContent`
    );
    expect(capturedUrl).not.toContain("dummy-secret-for-test");
    expect(capturedHeaders["x-goog-api-key"]).toBe("dummy-secret-for-test");

    const genConfig = capturedBody.generationConfig as Record<string, unknown>;
    expect(genConfig.responseMimeType).toBe("application/json");
    expect(genConfig.responseSchema).toBeDefined();
    expect(genConfig.thinkingConfig).toEqual({ thinkingLevel: "LOW" });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.providerId).toBe("gemini");
    expect(result.provider).toBe("Google Gemini");
    expect(result.data.workloads[0].requestsPerMonth).toBe(40000);
    expect(result.data.workloads[0].repeatedPrefixPercentage).toBeNull();
  });

  it("supports gemini-3.5-flash-lite via GEMINI_EXTRACTION_MODEL with MINIMAL thinking and verified ceiling", async () => {
    process.env.GEMINI_EXTRACTION_MODEL = "gemini-3.5-flash-lite";
    process.env.GEMINI_API_KEY = "dummy-gemini-key";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy-service-role-key";
    process.env.ENABLE_PUBLIC_AI_EXTRACTION = "true";

    const status = getAiProviderStatus("gemini");
    expect(status.model).toBe("gemini-3.5-flash-lite");
    expect(status.costCeilingKnown).toBe(true);
    expect(status.configured).toBe(true);

    let capturedUrl = "";
    let capturedBody: Record<string, unknown> = {};
    const liteFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: JSON.stringify({ workloads: [] }) }] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const result = await extractWorkloadsWithGemini("Test flash-lite", {
      apiKey: "dummy-gemini-key",
      fetchFn: liteFetch,
    });

    expect(result.ok).toBe(true);
    expect(capturedUrl).toContain("models/gemini-3.5-flash-lite:generateContent");
    const genConfig = capturedBody.generationConfig as Record<string, unknown>;
    expect(genConfig.responseMimeType).toBe("application/json");
    expect(genConfig.responseSchema).toBeDefined();
    expect(genConfig.thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
  });
});
