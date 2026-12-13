import { beforeEach, describe, expect, it } from "vitest";
import {
  canonicalizeStackModels,
  extractUniqueStackModelsFromWorkloads,
  priceAlertSignupRequestSchema,
} from "../../src/schemas/priceAlert";
import {
  computeStackFingerprint,
  savePriceAlertSignup,
} from "../../src/lib/priceAlerts/priceAlertService";
import {
  handleCreatePriceAlertPost,
  MAX_PRICE_ALERT_BODY_BYTES,
} from "../../src/lib/priceAlerts/priceAlertHandler";
import { resetDevMemoryRateLimits } from "../../src/lib/security/rateLimit";
import type { Workload } from "../../src/types/workload";

const supabaseTestConfig = {
  url: "https://example.supabase.co",
  serviceRoleKey: "test-service-role-key",
};

const sampleModels = [
  { provider: "openai", modelId: "GPT-4o mini" },
  { provider: "anthropic", modelId: "claude-haiku-5-5" },
];

function makePost(body: unknown, ip = "198.51.100.44") {
  return new Request("http://localhost:3000/api/price-alerts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  resetDevMemoryRateLimits();
});

describe("price-alert schema & minimal stack extraction", () => {
  it("validates valid email + stack models and rejects extra fields or invalid models", () => {
    const valid = priceAlertSignupRequestSchema.safeParse({
      email: "user@example.com",
      models: sampleModels,
      savingsClassification: "under_50",
      idempotencyKey: "pa-idem-12345678",
    });
    expect(valid.success).toBe(true);

    const badEmail = priceAlertSignupRequestSchema.safeParse({
      email: "not-an-email",
      models: sampleModels,
      savingsClassification: "under_50",
      idempotencyKey: "pa-idem-12345678",
    });
    expect(badEmail.success).toBe(false);

    // Strict schema refuses extra non-minimal fields (volumes, company, role, workloads)
    const extraFields = priceAlertSignupRequestSchema.safeParse({
      email: "user@example.com",
      models: sampleModels,
      savingsClassification: "already_efficient",
      idempotencyKey: "pa-idem-12345678",
      company: "Secret Co",
      requestsPerMonth: 50000,
    });
    expect(extraFields.success).toBe(false);

    const unknownModel = priceAlertSignupRequestSchema.safeParse({
      email: "user@example.com",
      models: [{ provider: "openai", modelId: "made-up-model" }],
      savingsClassification: "under_50",
      idempotencyKey: "pa-idem-12345678",
    });
    expect(unknownModel.success).toBe(false);
  });

  it("extracts deduplicated minimal models ignoring workload volumes, names, and order", () => {
    const workloadsA: Workload[] = [
      {
        id: "1",
        name: "Sensitive Name A",
        provider: "openai",
        model: "GPT-4o mini",
        requestsPerMonth: 1000,
        averageInputTokens: 200,
        averageOutputTokens: 50,
        taskType: "chat",
        qualityRequirement: "cheapest",
        repeatedPrefixPercentage: 0,
        batchEligiblePercentage: 0,
      },
      {
        id: "2",
        name: "Sensitive Name B",
        provider: "anthropic",
        model: "claude-haiku-5-5",
        requestsPerMonth: 9000,
        averageInputTokens: 500,
        averageOutputTokens: 100,
        taskType: "summarization",
        qualityRequirement: "good_enough",
        repeatedPrefixPercentage: 20,
        batchEligiblePercentage: 10,
      },
      {
        id: "3",
        provider: "openai",
        model: "GPT-4o mini",
        requestsPerMonth: 500,
        averageInputTokens: 100,
        averageOutputTokens: 20,
        taskType: "classification",
        qualityRequirement: "cheapest",
        repeatedPrefixPercentage: 0,
        batchEligiblePercentage: 0,
      },
    ];

    const modelsA = extractUniqueStackModelsFromWorkloads(workloadsA);
    const modelsB = canonicalizeStackModels([
      { provider: "anthropic", modelId: "claude-haiku-5-5" },
      { provider: "openai", modelId: "GPT-4o mini" },
    ]);

    expect(modelsA).toEqual([
      { provider: "anthropic", modelId: "claude-haiku-5-5" },
      { provider: "openai", modelId: "GPT-4o mini" },
    ]);
    expect(computeStackFingerprint(modelsA)).toBe(
      computeStackFingerprint(modelsB)
    );
  });
});

describe("priceAlertService persistence, duplicates, and failure safety", () => {
  it("fails safely with 503 when Supabase storage is unconfigured or RPC errors", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;

    try {
      const noConfig = await savePriceAlertSignup({
        email: "user@example.com",
        models: sampleModels,
        savingsClassification: "under_50",
        idempotencyKey: "pa-idem-12345678",
      });
      expect(noConfig.ok).toBe(false);
      if (!noConfig.ok) {
        expect(noConfig.status).toBe(503);
        expect(noConfig.code).toBe("storage_unavailable");
      }

      const rpcFailed = await savePriceAlertSignup(
        {
          email: "user@example.com",
          models: sampleModels,
          savingsClassification: "already_efficient",
          idempotencyKey: "pa-idem-12345678",
        },
        {
          config: supabaseTestConfig,
          fetchFn: async () => new Response("DB down", { status: 500 }),
        }
      );
      expect(rpcFailed.ok).toBe(false);
      if (!rpcFailed.ok) {
        expect(rpcFailed.status).toBe(503);
        expect(rpcFailed.code).toBe("save_failed");
      }
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    }
  });

  it("persists new signup (201), handles duplicate signup idempotently (200), and omits email from return", async () => {
    const seenBodies: Array<Record<string, unknown>> = [];
    let callCount = 0;

    const rpcFetch: typeof fetch = async (url, init) => {
      callCount += 1;
      expect(String(url)).toContain("rpc/upsert_price_alert_signup");
      seenBodies.push(
        JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>
      );
      return new Response(
        JSON.stringify([
          {
            signup_id: "00000000-0000-0000-0000-000000000123",
            is_duplicate: callCount > 1,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const first = await savePriceAlertSignup(
      {
        email: "LeadUser@Example.COM ",
        models: sampleModels,
        savingsClassification: "under_50",
        idempotencyKey: "pa-idem-first-1234",
      },
      { config: supabaseTestConfig, fetchFn: rpcFetch }
    );

    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.status).toBe(201);
      expect(first.isDuplicate).toBe(false);
      expect(first.automatedAlertsActive).toBe(false);
      expect(first.message).toContain("not active yet");
      expect(JSON.stringify(first)).not.toContain("LeadUser");
      expect(JSON.stringify(first)).not.toContain("example.com");
    }
    expect(seenBodies[0]?.p_email_normalized).toBe("leaduser@example.com");

    const retry = await savePriceAlertSignup(
      {
        email: "leaduser@example.com",
        models: sampleModels,
        savingsClassification: "under_50",
        idempotencyKey: "pa-idem-retry-5678",
      },
      { config: supabaseTestConfig, fetchFn: rpcFetch }
    );
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.status).toBe(200);
      expect(retry.isDuplicate).toBe(true);
    }
  });
});

describe("POST /api/price-alerts route handler", () => {
  it("enforces IP rate limiting, size caps, and fail-closed storage guard", async () => {
    const noRateLimitStore = await handleCreatePriceAlertPost(
      makePost({
        email: "user@example.com",
        models: sampleModels,
        savingsClassification: "under_50",
        idempotencyKey: "pa-idem-12345678",
      }),
      { rateLimit: { allowDevFallback: false, nodeEnv: "production" } }
    );
    expect(noRateLimitStore.status).toBe(503);
    expect((await noRateLimitStore.json()).code).toBe("rate_limit_unavailable");

    const oversized = await handleCreatePriceAlertPost(
      makePost("x".repeat(MAX_PRICE_ALERT_BODY_BYTES + 100)),
      { rateLimit: { allowDevFallback: true, nodeEnv: "test" } }
    );
    expect(oversized.status).toBe(413);

    for (let i = 0; i < 10; i++) {
      await handleCreatePriceAlertPost(
        makePost(
          {
            email: "bad-email",
            models: sampleModels,
            savingsClassification: "under_50",
            idempotencyKey: `pa-idem-${i}-12345`,
          },
          "203.0.113.90"
        ),
        {
          rateLimit: {
            allowDevFallback: true,
            nodeEnv: "test",
            trustedPlatform: "reverse_proxy",
          },
        }
      );
    }

    const blocked = await handleCreatePriceAlertPost(
      makePost(
        {
          email: "user@example.com",
          models: sampleModels,
          savingsClassification: "under_50",
          idempotencyKey: "pa-idem-11-12345",
        },
        "203.0.113.90"
      ),
      {
        rateLimit: {
          allowDevFallback: true,
          nodeEnv: "test",
          trustedPlatform: "reverse_proxy",
        },
      }
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });

  it("returns 201 on valid signup without echoing email address", async () => {
    const res = await handleCreatePriceAlertPost(
      makePost({
        email: "private-alert@example.com",
        models: sampleModels,
        savingsClassification: "already_efficient",
        idempotencyKey: "pa-route-12345678",
      }),
      {
        rateLimit: { allowDevFallback: true, nodeEnv: "test" },
        supabase: {
          config: supabaseTestConfig,
          fetchFn: async () =>
            new Response(
              JSON.stringify([
                {
                  signup_id: "00000000-0000-0000-0000-000000000999",
                  is_duplicate: false,
                },
              ]),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        },
      }
    );

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.signupId).toBe("00000000-0000-0000-0000-000000000999");
    expect(data.automatedAlertsActive).toBe(false);
    expect(JSON.stringify(data)).not.toContain("private-alert@example.com");
  });
});
