import { beforeEach, describe, expect, it } from "vitest";
import {
  buildUserExtractionPrompt,
  extractionJsonSchema,
  geminiExtractionResponseSchema,
  WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
} from "../../src/lib/ai/extractPrompt";
import {
  calculateMaxExtractionCostMicrodollars,
  DAILY_AI_SPEND_CAP_MICRODOLLARS,
  getUtcDayKey,
  MAX_DESCRIPTION_UTF8_BYTES,
  MAX_EXTRACTION_INPUT_TOKENS_CEILING,
  reserveDailyAiBudget,
  resetDevMemoryDailyBudget,
} from "../../src/lib/security/aiBudget";
import {
  checkIpRateLimit,
  extractClientIp,
  hashRateLimitKey,
  RATE_LIMIT_RULES,
  resetDevMemoryRateLimits,
} from "../../src/lib/security/rateLimit";
import { handleParseWorkloadPost } from "../../src/lib/ai/parseWorkloadHandler";
import {
  callSupabaseRpc,
  SUPABASE_TIMEOUT_MS,
} from "../../src/lib/supabase/server";

const supabaseTestConfig = {
  url: "https://example.supabase.co",
  serviceRoleKey: "test-service-role-key",
};

beforeEach(() => {
  resetDevMemoryRateLimits();
  resetDevMemoryDailyBudget();
});

describe("IP extraction, hashing, and durable rate limiting", () => {
  it("extracts trusted proxy IP strictly per configured platform and ignores spoofed headers", () => {
    const spoofedAllReq = new Request("http://localhost:3000/api/reports", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.42, 10.0.0.1",
        "cf-connecting-ip": "198.51.100.12",
        "x-real-ip": "192.0.2.55",
        "x-forwarded-for": "198.51.100.99",
      },
    });

    // When platform is unchosen ("none"), ignore all spoofable headers
    expect(extractClientIp(spoofedAllReq, "none")).toBe("unknown-client");

    // On Vercel, accept ONLY x-vercel-forwarded-for and reject cross-platform spoofing
    expect(extractClientIp(spoofedAllReq, "vercel")).toBe("203.0.113.42");
    const spoofCfOnVercel = new Request("http://localhost:3000/api/reports", {
      headers: {
        "cf-connecting-ip": "198.51.100.12",
        "x-forwarded-for": "198.51.100.99",
        "x-real-ip": "192.0.2.55",
      },
    });
    expect(extractClientIp(spoofCfOnVercel, "vercel")).toBe("unknown-client");

    // On Cloudflare, accept ONLY cf-connecting-ip and reject spoofed x-vercel-forwarded-for
    expect(extractClientIp(spoofedAllReq, "cloudflare")).toBe("198.51.100.12");
    const spoofVercelOnCf = new Request("http://localhost:3000/api/reports", {
      headers: {
        "x-vercel-forwarded-for": "203.0.113.42",
        "x-forwarded-for": "198.51.100.99",
      },
    });
    expect(extractClientIp(spoofVercelOnCf, "cloudflare")).toBe("unknown-client");

    // On explicit reverse_proxy, accept x-real-ip and never trust leftmost x-forwarded-for
    expect(extractClientIp(spoofedAllReq, "reverse_proxy")).toBe("192.0.2.55");
    const xffOnly = new Request("http://localhost:3000/api/reports", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(extractClientIp(xffOnly, "reverse_proxy")).toBe("unknown-client");

    const hashed = hashRateLimitKey("report", "203.0.113.42");
    expect(hashed).toMatch(/^report:[a-f0-9]{32}$/);
    expect(hashed).not.toContain("203.0.113.42");
  });

  it("auto-selects Vercel edge header policy when VERCEL=1 and ignores spoofed forwarded headers", () => {
    const prevVercel = process.env.VERCEL;
    const prevPlatform = process.env.TRUSTED_PROXY_PLATFORM;
    delete process.env.TRUSTED_PROXY_PLATFORM;
    process.env.VERCEL = "1";

    try {
      const spoofedWithoutVercelHeader = new Request(
        "http://localhost:3000/api/reports",
        {
          headers: {
            "x-forwarded-for": "198.51.100.99",
            "cf-connecting-ip": "192.0.2.88",
            "x-real-ip": "203.0.113.77",
          },
        }
      );
      expect(extractClientIp(spoofedWithoutVercelHeader)).toBe("unknown-client");

      const vercelEdgeRequest = new Request(
        "http://localhost:3000/api/reports",
        {
          headers: {
            "x-vercel-forwarded-for": "203.0.113.15",
            "cf-connecting-ip": "192.0.2.88",
          },
        }
      );
      expect(extractClientIp(vercelEdgeRequest)).toBe("203.0.113.15");
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevPlatform === undefined) delete process.env.TRUSTED_PROXY_PLATFORM;
      else process.env.TRUSTED_PROXY_PLATFORM = prevPlatform;
    }
  });

  it("shared unknown-client bucket prevents IP rotation bypasses via spoofed headers when platform is none", async () => {
    for (let i = 0; i < RATE_LIMIT_RULES.report.maxRequests; i++) {
      const spoofed = new Request("http://localhost:3000/api/reports", {
        headers: {
          "x-forwarded-for": `198.51.100.${i + 1}`,
          "x-vercel-forwarded-for": `203.0.113.${i + 1}`,
          "cf-connecting-ip": `192.0.2.${i + 1}`,
        },
      });
      const okRes = await checkIpRateLimit(spoofed, "report", {
        allowDevFallback: true,
        nodeEnv: "test",
        trustedPlatform: "none",
      });
      expect(okRes.ok).toBe(true);
    }

    const rotatedNext = new Request("http://localhost:3000/api/reports", {
      headers: {
        "x-forwarded-for": "198.51.100.250",
        "x-vercel-forwarded-for": "203.0.113.250",
      },
    });
    const blocked = await checkIpRateLimit(rotatedNext, "report", {
      allowDevFallback: true,
      nodeEnv: "test",
      trustedPlatform: "none",
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(429);
    }
  });

  it("refuses in-memory fallback in production and fails closed with 503", async () => {
    const req = new Request("http://localhost:3000/api/reports", {
      headers: { "x-real-ip": "198.51.100.7" },
    });

    const result = await checkIpRateLimit(req, "report", {
      nodeEnv: "production",
      allowDevFallback: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(503);
      expect(result.code).toBe("rate_limit_unavailable");
    }
  });

  it("enforces Supabase RPC rate-limit decisions and fails closed on backend errors", async () => {
    const req = new Request("http://localhost:3000/api/reports", {
      headers: { "x-real-ip": "198.51.100.9" },
    });

    const allowFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          { allowed: true, current_count: 1, retry_after_seconds: 900 },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const allowed = await checkIpRateLimit(req, "report", {
      config: supabaseTestConfig,
      fetchFn: allowFetch,
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.backend).toBe("supabase");
      expect(allowed.remaining).toBe(RATE_LIMIT_RULES.report.maxRequests - 1);
    }

    const blockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          { allowed: false, current_count: 10, retry_after_seconds: 412 },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    const blocked = await checkIpRateLimit(req, "report", {
      config: supabaseTestConfig,
      fetchFn: blockFetch,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(429);
      expect(blocked.code).toBe("rate_limited");
      expect(blocked.retryAfterSeconds).toBe(412);
    }

    const downFetch: typeof fetch = async () =>
      new Response("internal error", { status: 500 });
    const down = await checkIpRateLimit(req, "report", {
      config: supabaseTestConfig,
      fetchFn: downFetch,
    });
    expect(down.ok).toBe(false);
    if (!down.ok) {
      expect(down.status).toBe(503);
      expect(down.code).toBe("rate_limit_unavailable");
    }

    // Timeout classification & fail-closed 503 preservation when Supabase stalls past timeout
    expect(SUPABASE_TIMEOUT_MS).toBeGreaterThanOrEqual(12_000);
    const timeoutFetch: typeof fetch = async () => {
      const err = new Error("Request timed out");
      err.name = "AbortError";
      throw err;
    };
    const rpcTimeout = await callSupabaseRpc(
      "check_and_increment_rate_limit",
      { p_key: "test", p_window_seconds: 600, p_max_requests: 10 },
      { config: supabaseTestConfig, fetchFn: timeoutFetch, timeoutMs: 50 }
    );
    expect(rpcTimeout.ok).toBe(false);
    if (!rpcTimeout.ok) {
      expect(rpcTimeout.status).toBe(503);
      expect(rpcTimeout.errorKind).toBe("timeout");
    }
    const timedOutRateLimit = await checkIpRateLimit(req, "ai", {
      config: supabaseTestConfig,
      fetchFn: timeoutFetch,
      nodeEnv: "production",
      allowDevFallback: true,
    });
    expect(timedOutRateLimit.ok).toBe(false);
    if (!timedOutRateLimit.ok) {
      expect(timedOutRateLimit.status).toBe(503);
      expect(timedOutRateLimit.code).toBe("rate_limit_unavailable");
    }
  });
});

describe("hard $5/day UTC AI spend cap & atomic reservation", () => {
  it("keeps input token ceiling strictly above measured serialized prompt, schema, and max UTF-8 user bytes", () => {
    const fixedGeminiBytes =
      Buffer.byteLength(WORKLOAD_EXTRACTION_SYSTEM_PROMPT, "utf8") +
      Buffer.byteLength(buildUserExtractionPrompt(""), "utf8") +
      Buffer.byteLength(JSON.stringify(geminiExtractionResponseSchema), "utf8");
    const fixedOpenAiBytes =
      Buffer.byteLength(WORKLOAD_EXTRACTION_SYSTEM_PROMPT, "utf8") +
      Buffer.byteLength(buildUserExtractionPrompt(""), "utf8") +
      Buffer.byteLength(JSON.stringify(extractionJsonSchema), "utf8");

    expect(fixedGeminiBytes + MAX_DESCRIPTION_UTF8_BYTES).toBe(12_172);
    expect(fixedGeminiBytes + MAX_DESCRIPTION_UTF8_BYTES).toBeLessThan(
      MAX_EXTRACTION_INPUT_TOKENS_CEILING
    );
    expect(fixedOpenAiBytes + MAX_DESCRIPTION_UTF8_BYTES).toBeLessThan(
      MAX_EXTRACTION_INPUT_TOKENS_CEILING
    );
  });

  it("computes worst-case ceilings for verified models and fails closed on unknown or stale models", async () => {
    const verifiedDate = new Date("2026-12-14T12:00:00Z");

    // gemini-3.5-flash-lite ceiling: 16,000 * $0.30 + 4,096 * $2.50 = 4,800 + 10,240 = 15,040 microdollars
    expect(
      calculateMaxExtractionCostMicrodollars(
        "gemini",
        "gemini-3.5-flash-lite",
        { now: verifiedDate }
      )
    ).toBe(15_040);

    // Day 90 in UTC from checkedAt ("2026-12-14" -> "2027-03-14") stays valid; day 91 ("2027-03-15") fails closed.
    expect(
      calculateMaxExtractionCostMicrodollars(
        "gemini",
        "gemini-3.5-flash-lite",
        { now: new Date("2027-03-14T23:59:59Z") }
      )
    ).toBe(15_040);
    expect(
      calculateMaxExtractionCostMicrodollars(
        "gemini",
        "gemini-3.5-flash-lite",
        { now: new Date("2027-03-15T00:00:00Z") }
      )
    ).toBeNull();

    const staleBudgetResult = await reserveDailyAiBudget(
      "gemini",
      "gemini-3.5-flash-lite",
      {
        allowDevFallback: true,
        nodeEnv: "test",
        now: new Date("2027-03-15T00:00:00Z"),
      }
    );
    expect(staleBudgetResult.ok).toBe(false);
    if (!staleBudgetResult.ok) {
      expect(staleBudgetResult.status).toBe(503);
      expect(staleBudgetResult.code).toBe("budget_unavailable");
    }

    // gemini-3.8-flash ceiling: 16,000 * $1.50 + 4,096 * $7.50 = 24,000 + 30,720 = 54,720 microdollars
    expect(
      calculateMaxExtractionCostMicrodollars("gemini", "gemini-3.8-flash", {
        now: verifiedDate,
      })
    ).toBe(54_720);

    // gpt-4o-mini ceiling: 16,000 * $0.15 + 1,500 * $0.60 = 2,400 + 900 = 3,300 microdollars
    expect(
      calculateMaxExtractionCostMicrodollars("openai", "gpt-4o-mini", {
        now: verifiedDate,
      })
    ).toBe(3_300);

    // Unknown/unpriced model fails closed cleanly (null)
    expect(
      calculateMaxExtractionCostMicrodollars("gemini", "unverified-experimental", {
        now: verifiedDate,
      })
    ).toBeNull();

    // Expired or outdated fallback pricing entry fails closed cleanly (null)
    expect(
      calculateMaxExtractionCostMicrodollars("openai", "expired-fallback", {
        now: new Date("2027-01-05T00:00:00Z"),
        pricingRegistry: [
          {
            provider: "openai",
            modelId: "expired-fallback",
            inputPerMillion: 1,
            outputPerMillion: 2,
            sourceUrl: "https://example.com",
            checkedAt: "2026-12-13",
            validThrough: "2026-12-31",
          },
        ],
      })
    ).toBeNull();
  });

  it("fails closed when pricing ceiling or durable storage is missing", async () => {
    const unknownModel = await reserveDailyAiBudget(
      "gemini",
      "unverified-model",
      {
        allowDevFallback: true,
        nodeEnv: "test",
      }
    );
    expect(unknownModel.ok).toBe(false);
    if (!unknownModel.ok) {
      expect(unknownModel.status).toBe(503);
      expect(unknownModel.code).toBe("budget_unavailable");
    }

    const noDbProd = await reserveDailyAiBudget("gemini", "gemini-3.8-flash", {
      nodeEnv: "production",
      allowDevFallback: true,
    });
    expect(noDbProd.ok).toBe(false);
    if (!noDbProd.ok) {
      expect(noDbProd.status).toBe(503);
      expect(noDbProd.code).toBe("budget_unavailable");
    }
  });

  it("enforces atomic $5/day cap across concurrent requests and resets cleanly at 00:00 UTC", async () => {
    let sharedTotal = 0;
    let activeDay = "2026-12-12";

    // Simulates PostgreSQL row-locked atomic RPC `reserve_ai_daily_budget`
    const atomicRpcFetch: typeof fetch = async (_url, init) => {
      const params = JSON.parse(String(init?.body ?? "{}")) as {
        p_day_utc: string;
        p_cost_microdollars: number;
        p_cap_microdollars: number;
      };
      if (params.p_day_utc !== activeDay) {
        activeDay = params.p_day_utc;
        sharedTotal = 0;
      }

      if (sharedTotal + params.p_cost_microdollars > params.p_cap_microdollars) {
        return new Response(
          JSON.stringify([
            {
              reserved: false,
              total_reserved_microdollars: sharedTotal,
              remaining_microdollars: params.p_cap_microdollars - sharedTotal,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      sharedTotal += params.p_cost_microdollars;
      return new Response(
        JSON.stringify([
          {
            reserved: true,
            total_reserved_microdollars: sharedTotal,
            remaining_microdollars: params.p_cap_microdollars - sharedTotal,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    // Use a $0.12 test cap so 3 parallel gemini-3.8-flash reservations ($0.05472 each)
    // only admit 2 ($0.10944) and strictly block the 3rd without overshooting $0.12.
    const cap12Cents = 120_000;
    const dec12BeforeMidnight = new Date("2026-12-12T23:59:59.900Z");

    const concurrentResults = await Promise.all([
      reserveDailyAiBudget("gemini", "gemini-3.8-flash", {
        config: supabaseTestConfig,
        fetchFn: atomicRpcFetch,
        now: dec12BeforeMidnight,
        capMicrodollars: cap12Cents,
      }),
      reserveDailyAiBudget("gemini", "gemini-3.8-flash", {
        config: supabaseTestConfig,
        fetchFn: atomicRpcFetch,
        now: dec12BeforeMidnight,
        capMicrodollars: cap12Cents,
      }),
      reserveDailyAiBudget("gemini", "gemini-3.8-flash", {
        config: supabaseTestConfig,
        fetchFn: atomicRpcFetch,
        now: dec12BeforeMidnight,
        capMicrodollars: cap12Cents,
      }),
    ]);

    const admitted = concurrentResults.filter((r) => r.ok);
    const rejected = concurrentResults.filter((r) => !r.ok);
    expect(admitted).toHaveLength(2);
    expect(rejected).toHaveLength(1);
    expect(sharedTotal).toBe(2 * 54_720);
    expect(sharedTotal).toBeLessThanOrEqual(cap12Cents);

    // At 00:00:00 UTC next day, daily key rolls over and permits fresh budget
    const dec13Midnight = new Date("2026-12-13T00:00:00.000Z");
    expect(getUtcDayKey(dec12BeforeMidnight)).toBe("2026-12-12");
    expect(getUtcDayKey(dec13Midnight)).toBe("2026-12-13");

    const nextDayResult = await reserveDailyAiBudget(
      "gemini",
      "gemini-3.8-flash",
      {
        config: supabaseTestConfig,
        fetchFn: atomicRpcFetch,
        now: dec13Midnight,
        capMicrodollars: cap12Cents,
      }
    );
    expect(nextDayResult.ok).toBe(true);
    expect(DAILY_AI_SPEND_CAP_MICRODOLLARS).toBe(5_000_000);
  });

  it("retains reserved budget conservatively when upstream AI extraction times out", async () => {
    const timeoutFetch: typeof fetch = async () => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    };

    const req = new Request("http://localhost:3000/api/parse-workload", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-real-ip": "198.51.100.88",
      },
      body: JSON.stringify({ description: "We use GPT-4o 10k times a month." }),
    });

    // Cap = 60,000 microdollars: fits 1 gemini-3.8-flash reservation (54,720) but NOT 2.
    const first = await handleParseWorkloadPost(req.clone(), {
      provider: "gemini",
      apiKey: "test-key",
      fetchFn: timeoutFetch,
      publicAiEnabled: true,
      rateLimitOptions: { allowDevFallback: true, nodeEnv: "test" },
      budgetOptions: {
        allowDevFallback: true,
        nodeEnv: "test",
        capMicrodollars: 60_000,
      },
    });
    expect(first.status).toBe(504);

    // Second request must still see the first reservation consumed (not refunded on timeout).
    const second = await handleParseWorkloadPost(req.clone(), {
      provider: "gemini",
      apiKey: "test-key",
      fetchFn: timeoutFetch,
      publicAiEnabled: true,
      rateLimitOptions: { allowDevFallback: true, nodeEnv: "test" },
      budgetOptions: {
        allowDevFallback: true,
        nodeEnv: "test",
        capMicrodollars: 60_000,
      },
    });
    expect(second.status).toBe(429);
    expect((await second.json()).code).toBe("daily_budget_exhausted");
  });
});
