import { beforeEach, describe, expect, it } from "vitest";
import { MAX_DESCRIPTION_LENGTH } from "../../src/schemas/workloadExtraction";
import {
  computeRemainingDeadlineMs,
  handleParseWorkloadPost,
  MAX_PARSE_WORKLOAD_BODY_BYTES,
  PARSE_WORKLOAD_DEADLINE_MS,
  PARSE_WORKLOAD_MAX_DURATION_MS,
} from "../../src/lib/ai/parseWorkloadHandler";
import { maxDuration as routeMaxDuration } from "../../src/app/api/parse-workload/route";
import { SUPABASE_TIMEOUT_MS } from "../../src/lib/supabase/server";
import { resetDevMemoryRateLimits } from "../../src/lib/security/rateLimit";
import { resetDevMemoryDailyBudget } from "../../src/lib/security/aiBudget";

function jsonRequest(body: unknown, ip = "198.51.100.10") {
  return new Request("http://localhost:3000/api/parse-workload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const testGuards = {
  publicAiEnabled: true,
  rateLimitOptions: {
    allowDevFallback: true,
    nodeEnv: "test",
    trustedPlatform: "reverse_proxy" as const,
  },
  budgetOptions: { allowDevFallback: true, nodeEnv: "test" },
};

beforeEach(() => {
  resetDevMemoryRateLimits();
  resetDevMemoryDailyBudget();
});

describe("parse-workload API handler", () => {
  it("keeps public AI extraction disabled with 503 ai_disabled when ENABLE_PUBLIC_AI_EXTRACTION is not true", async () => {
    const prevFlag = process.env.ENABLE_PUBLIC_AI_EXTRACTION;
    delete process.env.ENABLE_PUBLIC_AI_EXTRACTION;
    let fetchCalled = false;
    const mockFetch: typeof fetch = async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    };

    try {
      const res = await handleParseWorkloadPost(
        jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
        {
          provider: "gemini",
          apiKey: "test-key",
          fetchFn: mockFetch,
          rateLimitOptions: testGuards.rateLimitOptions,
          budgetOptions: testGuards.budgetOptions,
        }
      );
      expect(res.status).toBe(503);
      expect(fetchCalled).toBe(false);
      expect((await res.json()).code).toBe("ai_disabled");
    } finally {
      if (prevFlag !== undefined) {
        process.env.ENABLE_PUBLIC_AI_EXTRACTION = prevFlag;
      }
    }
  });
  it("fails closed with 503 when durable guard storage is unavailable and dev opt-in is disabled", async () => {
    let fetchCalled = false;
    const mockFetch: typeof fetch = async () => {
      fetchCalled = true;
      return new Response("{}", { status: 200 });
    };

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
      {
        provider: "gemini",
        apiKey: "test-key",
        fetchFn: mockFetch,
        rateLimitOptions: { allowDevFallback: false, nodeEnv: "production" },
        budgetOptions: { allowDevFallback: false, nodeEnv: "production" },
      }
    );

    expect(res.status).toBe(503);
    expect(fetchCalled).toBe(false);
    const data = await res.json();
    expect(data.code).toBe("rate_limit_unavailable");
  });

  it("enforces IP rate limiting and daily $5/day budget cap without calling the upstream AI provider", async () => {
    let providerCalls = 0;
    const mockFetch: typeof fetch = async () => {
      providerCalls += 1;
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

    // Budget cap smaller than a single request ceiling rejects cleanly (429) without calling provider.
    const exhaustedRes = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
      {
        provider: "gemini",
        apiKey: "test-key",
        fetchFn: mockFetch,
        publicAiEnabled: true,
        rateLimitOptions: { allowDevFallback: true, nodeEnv: "test" },
        budgetOptions: {
          allowDevFallback: true,
          nodeEnv: "test",
          capMicrodollars: 1_000,
        },
      }
    );
    expect(exhaustedRes.status).toBe(429);
    expect((await exhaustedRes.json()).code).toBe("daily_budget_exhausted");
    expect(providerCalls).toBe(0);

    // Exhaust 10/10 IP rate limit quota and confirm the 11th returns 429 + Retry-After.
    for (let i = 0; i < 10; i++) {
      await handleParseWorkloadPost(
        jsonRequest({ description: "Test workload prompt" }, "203.0.113.55"),
        { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch, ...testGuards }
      );
    }
    const rateLimitedRes = await handleParseWorkloadPost(
      jsonRequest({ description: "Test workload prompt" }, "203.0.113.55"),
      { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch, ...testGuards }
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("Retry-After")).toBeTruthy();
    expect((await rateLimitedRes.json()).code).toBe("rate_limited");
    expect(providerCalls).toBe(10);
  });

  it("rejects empty, oversized UTF-8 multi-byte descriptions, and oversized HTTP payloads", async () => {
    const emptyRes = await handleParseWorkloadPost(
      jsonRequest({ description: "   " }),
      { provider: "gemini", apiKey: "test-key", ...testGuards }
    );
    expect(emptyRes.status).toBe(400);

    const longRes = await handleParseWorkloadPost(
      jsonRequest({ description: "x".repeat(MAX_DESCRIPTION_LENGTH + 5) }),
      { provider: "gemini", apiKey: "test-key", ...testGuards }
    );
    expect(longRes.status).toBe(400);

    // 3,000 3-byte characters fit within 4,000 UTF-16 length but exceed 8,000 UTF-8 bytes
    const multibyteRes = await handleParseWorkloadPost(
      jsonRequest({ description: "\u4e2d".repeat(3000) }),
      { provider: "gemini", apiKey: "test-key", ...testGuards }
    );
    expect(multibyteRes.status).toBe(400);

    const hugeBodyRes = await handleParseWorkloadPost(
      jsonRequest("a".repeat(MAX_PARSE_WORKLOAD_BODY_BYTES + 100)),
      { provider: "gemini", apiKey: "test-key", ...testGuards }
    );
    expect(hugeBodyRes.status).toBe(413);
  });

  it("enforces $5/day budget cap on OpenAI extraction path as well", async () => {
    let openaiCalls = 0;
    const mockFetch: typeof fetch = async () => {
      openaiCalls += 1;
      return new Response("{}", { status: 200 });
    };

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
      {
        provider: "openai",
        apiKey: "test-openai-key",
        fetchFn: mockFetch,
        publicAiEnabled: true,
        rateLimitOptions: testGuards.rateLimitOptions,
        budgetOptions: {
          allowDevFallback: true,
          nodeEnv: "test",
          capMicrodollars: 1_000,
        },
      }
    );
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("daily_budget_exhausted");
    expect(openaiCalls).toBe(0);
  });

  it("handles missing API key gracefully for both Gemini and OpenAI", async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAi = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    try {
      const geminiRes = await handleParseWorkloadPost(
        jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
        { provider: "gemini", apiKey: "", ...testGuards }
      );
      expect(geminiRes.status).toBe(503);
      const geminiData = await geminiRes.json();
      expect(geminiData.code).toBe("not_configured");
      expect(geminiData.error).toContain("GEMINI_API_KEY");

      const openaiRes = await handleParseWorkloadPost(
        jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
        { provider: "openai", apiKey: "", ...testGuards }
      );
      expect(openaiRes.status).toBe(503);
      const openaiData = await openaiRes.json();
      expect(openaiData.code).toBe("not_configured");
      expect(openaiData.error).toContain("OPENAI_API_KEY");
    } finally {
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
    }
  });

  it("handles provider timeout gracefully with 504", async () => {
    const mockFetch: typeof fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o for 10k requests/month." }),
      { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch, ...testGuards }
    );
    expect(res.status).toBe(504);
    const data = await res.json();
    expect(data.code).toBe("timeout");
  });

  it("handles invalid AI JSON or schema failure safely with 502", async () => {
    const badJsonFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: { parts: [{ text: "{not valid json" }] },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res1 = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o." }),
      { provider: "gemini", apiKey: "test-key", fetchFn: badJsonFetch, ...testGuards }
    );
    expect(res1.status).toBe(502);
    expect((await res1.json()).code).toBe("invalid_response");

    const badSchemaFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          output: [
            {
              type: "message",
              content: [
                {
                  type: "output_text",
                  text: JSON.stringify({ workloads: [{ bad: true }] }),
                },
              ],
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res2 = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o." }),
      { provider: "openai", apiKey: "test-key", fetchFn: badSchemaFetch, ...testGuards }
    );
    expect(res2.status).toBe(502);
    expect((await res2.json()).code).toBe("invalid_response");
  });

  it("returns 422 when description contains no LLM workload", async () => {
    const emptyWorkloadsFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [{ text: JSON.stringify({ workloads: [] }) }],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res = await handleParseWorkloadPost(
      jsonRequest({ description: "Hello there, how is the weather?" }),
      { provider: "gemini", apiKey: "test-key", fetchFn: emptyWorkloadsFetch, ...testGuards }
    );
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("no_workloads");
  });

  it("returns validated candidates with resolved aliases and preserved nulls via Gemini", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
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
                          name: "Customer support",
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
                            "Repeated context described as 'most requests' without a numeric percentage.",
                          ],
                        },
                        {
                          name: "Code helper",
                          providerText: "Anthropic",
                          modelText: "Claude Sonnet",
                          requestsPerMonth: 5000,
                          averageInputTokens: 1500,
                          averageOutputTokens: 800,
                          taskType: "code_generation",
                          qualityRequirement: "good_enough",
                          repeatedPrefixPercentage: 50,
                          batchEligiblePercentage: 0,
                          inferredFields: [],
                          missingFields: [],
                          notes: [],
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

    const res = await handleParseWorkloadPost(
      jsonRequest({
        description:
          "We use GPT-4o for customer support (40k/mo) and Claude Sonnet for code helper (5k/mo).",
      }),
      { provider: "gemini", apiKey: "test-key", fetchFn: mockFetch, ...testGuards }
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.providerId).toBe("gemini");
    expect(data.provider).toBe("Google Gemini");
    expect(data.candidates).toHaveLength(2);
    expect(data.candidates[0].modelMatch.status).toBe("exact");
    expect(data.candidates[0].modelMatch.model).toBe("GPT-4o");
    expect(data.candidates[0].extracted.repeatedPrefixPercentage).toBeNull();
    expect(data.candidates[1].modelMatch.status).toBe("ambiguous");
    expect(data.candidates[1].modelMatch.model).toBeNull();
  });

  it("keeps sequential Supabase + AI timeouts strictly within Vercel maxDuration and clamps provider timeout by remaining deadline", async () => {
    expect(routeMaxDuration).toBe(60);
    expect(PARSE_WORKLOAD_MAX_DURATION_MS).toBe(routeMaxDuration * 1000);
    expect(PARSE_WORKLOAD_DEADLINE_MS).toBeLessThan(PARSE_WORKLOAD_MAX_DURATION_MS);
    // Worst-case 2x Supabase RPCs + guaranteed headroom still leaves >= 32s for Gemini
    expect(2 * SUPABASE_TIMEOUT_MS).toBeLessThan(PARSE_WORKLOAD_DEADLINE_MS);
    expect(computeRemainingDeadlineMs(1000, 56_000, 25_000)).toBe(32_000);

    // When prior steps consume most of an injected routeDeadlineMs, fails fast with 504 before provider call
    let providerCalled = false;
    const delayedRateLimitFetch: typeof fetch = async () => {
      await new Promise((r) => setTimeout(r, 35));
      return new Response(
        JSON.stringify([{ allowed: true, current_count: 1, retry_after_seconds: 0 }]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const supabaseCfg = {
      url: "https://example.supabase.co",
      serviceRoleKey: "test-service-role-key",
    };
    const fastOkBudgetFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          {
            reserved: true,
            total_reserved_microdollars: 54720,
            remaining_microdollars: 4945280,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const mockProviderFetch: typeof fetch = async () => {
      providerCalled = true;
      return new Response("{}", { status: 200 });
    };

    const timedOutBeforeProvider = await handleParseWorkloadPost(
      jsonRequest({ description: "We use GPT-4o 10k times a month." }),
      {
        provider: "gemini",
        apiKey: "test-key",
        publicAiEnabled: true,
        routeDeadlineMs: 25,
        fetchFn: mockProviderFetch,
        rateLimitOptions: {
          config: supabaseCfg,
          fetchFn: delayedRateLimitFetch,
          trustedPlatform: "reverse_proxy",
        },
        budgetOptions: {
          config: supabaseCfg,
          fetchFn: fastOkBudgetFetch,
        },
      }
    );

    expect(timedOutBeforeProvider.status).toBe(504);
    expect((await timedOutBeforeProvider.json()).code).toBe("timeout");
    expect(providerCalled).toBe(false);
  });
});
