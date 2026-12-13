import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { optimizeAllWorkloads } from "../../src/lib/cost-engine/optimizeWorkload";
import {
  getCallRequestServiceStatus,
  handleCreateCallRequestPost,
  MAX_CALL_REQUEST_BODY_BYTES,
} from "../../src/lib/callRequests/callRequestHandler";
import { saveCallRequest } from "../../src/lib/callRequests/callRequestService";
import { resetDevMemoryRateLimits } from "../../src/lib/security/rateLimit";
import { REPORT_SCHEMA_VERSION } from "../../src/schemas/report";
import {
  createCallRequestSchema,
  MAX_CALL_MESSAGE_LENGTH,
} from "../../src/schemas/callRequest";
import type { Workload } from "../../src/types/workload";

const supabaseTestConfig = {
  url: "https://example.supabase.co",
  serviceRoleKey: "test-service-role-key",
};

const highSavingsWorkload: Workload = {
  id: "w-high-1",
  name: "Enterprise Support Chat",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: 1_000_000,
  averageInputTokens: 2000,
  averageOutputTokens: 500,
  taskType: "chat",
  qualityRequirement: "cheapest",
  repeatedPrefixPercentage: 60,
  batchEligiblePercentage: 40,
};

const moderateSavingsWorkload: Workload = {
  id: "w-mod-1",
  name: "Team Copilot",
  provider: "openai",
  model: "GPT-4o",
  requestsPerMonth: 10_000,
  averageInputTokens: 1000,
  averageOutputTokens: 250,
  taskType: "chat",
  qualityRequirement: "cheapest",
  repeatedPrefixPercentage: 20,
  batchEligiblePercentage: 0,
};

const unpricedWorkload: Workload = {
  id: "w-unpriced-1",
  name: "Unpriced Legacy Model",
  provider: "groq",
  model: "llama-3.1-8b-instant",
  requestsPerMonth: 50_000,
  averageInputTokens: 1000,
  averageOutputTokens: 300,
  taskType: "chat",
  qualityRequirement: "good_enough",
  repeatedPrefixPercentage: 0,
  batchEligiblePercentage: 0,
};

function makePost(body: unknown, ip = "198.51.100.77") {
  return new Request("http://localhost:3000/api/call-requests", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
  resetDevMemoryRateLimits();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("call-request schema validation", () => {
  it("validates required email + context and rejects strict/invalid inputs", () => {
    const valid = createCallRequestSchema.safeParse({
      email: "founder@example.com",
      company: "Acme AI",
      role: "CTO",
      message: "Need evaluation guidance on batch latency.",
      workloads: [highSavingsWorkload],
      idempotencyKey: "cr-idem-12345678",
    });
    expect(valid.success).toBe(true);

    const invalidEmail = createCallRequestSchema.safeParse({
      email: "bad-email",
      workloads: [highSavingsWorkload],
      idempotencyKey: "cr-idem-12345678",
    });
    expect(invalidEmail.success).toBe(false);

    const missingSource = createCallRequestSchema.safeParse({
      email: "founder@example.com",
      idempotencyKey: "cr-idem-12345678",
    });
    expect(missingSource.success).toBe(false);

    const tooLongMessage = createCallRequestSchema.safeParse({
      email: "founder@example.com",
      message: "a".repeat(MAX_CALL_MESSAGE_LENGTH + 1),
      workloads: [highSavingsWorkload],
      idempotencyKey: "cr-idem-12345678",
    });
    expect(tooLongMessage.success).toBe(false);

    // Reject client-injected cost overrides via strict mode
    const strictExtra = createCallRequestSchema.safeParse({
      email: "founder@example.com",
      workloads: [highSavingsWorkload],
      idempotencyKey: "cr-idem-12345678",
      claimedSavings: 99999,
    });
    expect(strictExtra.success).toBe(false);
  });
});

describe("call-request server verification and storage", () => {
  it("recomputes high savings (> $1,000/mo), saves privately, and supports duplicate retry", async () => {
    const verified = optimizeAllWorkloads([highSavingsWorkload]);
    expect(verified.complete).toBe(true);
    expect(verified.totalMonthlySavings).toBeGreaterThan(1000);

    let callCount = 0;
    let capturedBody: Record<string, unknown> | null = null;

    const input = createCallRequestSchema.parse({
      email: "PrivateLead@Example.com",
      company: "Private Holdings LLC",
      role: "VP Eng",
      message: "Looking at GPT-4o migration.",
      workloads: [highSavingsWorkload],
      expectedSnapshot: {
        totalCurrentMonthlyCost: verified.totalCurrentMonthlyCost,
        totalOptimizedMonthlyCost: verified.totalOptimizedMonthlyCost,
        pricedCount: verified.pricedCount,
        unpricedCount: verified.unpricedCount,
      },
      idempotencyKey: "cr-high-12345678",
    });

    const first = await saveCallRequest(input, {
      config: supabaseTestConfig,
      fetchFn: async (_url, init) => {
        callCount += 1;
        capturedBody = JSON.parse(String(init?.body ?? "{}"));
        return new Response(
          JSON.stringify([
            {
              request_id: "00000000-0000-0000-0000-00000000c001",
              is_duplicate: callCount > 1,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    expect(first.ok).toBe(true);
    if (!first.ok) return;

    expect(first.status).toBe(201);
    expect(first.isDuplicate).toBe(false);
    expect(first.automatedFollowUpActive).toBe(false);
    expect(first.estimatedMonthlySavings).toBeGreaterThan(1000);
    expect(first.message).toContain("does not book a meeting");
    expect(first.message).toContain("fictional assignment company");

    expect(capturedBody).not.toBeNull();
    expect(capturedBody?.["p_email_normalized"]).toBe(
      "privatelead@example.com"
    );
    expect(capturedBody?.["p_company"]).toBe("Private Holdings LLC");
    expect(Number(capturedBody?.["p_estimated_monthly_savings"])).toBeGreaterThan(
      1000
    );

    const responseText = JSON.stringify(first);
    expect(responseText).not.toContain("privatelead@example.com");
    expect(responseText).not.toContain("Private Holdings LLC");
    expect(responseText).not.toContain("VP Eng");
    expect(responseText).not.toContain("Looking at GPT-4o migration.");

    const retry = await saveCallRequest(input, {
      config: supabaseTestConfig,
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            {
              request_id: "00000000-0000-0000-0000-00000000c001",
              is_duplicate: true,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.status).toBe(200);
      expect(retry.isDuplicate).toBe(true);
    }
  });

  it("rejects <= $1,000/mo savings, partial coverage, stale snapshots, and missing storage", async () => {
    const lowResult = optimizeAllWorkloads([moderateSavingsWorkload]);
    expect(lowResult.totalMonthlySavings).toBeLessThanOrEqual(1000);

    const lowInput = createCallRequestSchema.parse({
      email: "user@example.com",
      workloads: [moderateSavingsWorkload],
      idempotencyKey: "cr-low-12345678",
    });
    const lowRejected = await saveCallRequest(lowInput, {
      config: supabaseTestConfig,
      fetchFn: async () => {
        throw new Error("Should not call RPC when monthly savings <= 1000");
      },
    });
    expect(lowRejected.ok).toBe(false);
    if (!lowRejected.ok) {
      expect(lowRejected.status).toBe(422);
      expect(lowRejected.code).toBe("not_high_savings");
    }

    // Even when total savings across priced items > 1000, partial coverage is rejected
    const partialResult = optimizeAllWorkloads([
      highSavingsWorkload,
      unpricedWorkload,
    ]);
    expect(partialResult.complete).toBe(false);
    expect(partialResult.totalMonthlySavings).toBeGreaterThan(1000);

    const partialInput = createCallRequestSchema.parse({
      email: "user@example.com",
      workloads: [highSavingsWorkload, unpricedWorkload],
      idempotencyKey: "cr-partial-123456",
    });
    const partialRejected = await saveCallRequest(partialInput, {
      config: supabaseTestConfig,
      fetchFn: async () => {
        throw new Error("Should not call RPC when pricing coverage is partial");
      },
    });
    expect(partialRejected.ok).toBe(false);
    if (!partialRejected.ok) {
      expect(partialRejected.status).toBe(422);
      expect(partialRejected.code).toBe("not_high_savings");
    }

    // Stale expectedSnapshot rejected with 409
    const staleInput = createCallRequestSchema.parse({
      email: "user@example.com",
      workloads: [highSavingsWorkload],
      expectedSnapshot: {
        totalCurrentMonthlyCost: 123,
        totalOptimizedMonthlyCost: 45,
        pricedCount: 1,
        unpricedCount: 0,
      },
      idempotencyKey: "cr-stale-12345678",
    });
    const staleRejected = await saveCallRequest(staleInput, {
      config: supabaseTestConfig,
      fetchFn: async () => {
        throw new Error("Should not call RPC on stale snapshot");
      },
    });
    expect(staleRejected.ok).toBe(false);
    if (!staleRejected.ok) {
      expect(staleRejected.status).toBe(409);
      expect(staleRejected.code).toBe("stale_snapshot");
    }

    // Unconfigured storage fails safely with 503
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      const noStorage = await saveCallRequest(staleInput);
      expect(noStorage.ok).toBe(false);
      if (!noStorage.ok) {
        expect(noStorage.status).toBe(503);
        expect(noStorage.code).toBe("storage_unavailable");
      }
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevKey !== undefined) {
        process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
      }
    }
  });

  it("verifies reportId snapshot server-side and maps DB errors to 503", async () => {
    const computed = optimizeAllWorkloads([highSavingsWorkload]);
    const fakeReportRow = {
      id: "rep_0123456789abcdef",
      created_at: "2026-12-13T10:00:00Z",
      schema_version: REPORT_SCHEMA_VERSION,
      pricing_checked_at: "2026-12-11",
      pricing_source_count: 1,
      workloads: [highSavingsWorkload],
      results: computed,
    };

    const reportInput = createCallRequestSchema.parse({
      email: "report-lead@example.com",
      reportId: "rep_0123456789abcdef",
      idempotencyKey: "cr-rep-12345678",
    });

    const saved = await saveCallRequest(reportInput, {
      config: supabaseTestConfig,
      fetchFn: async (url) => {
        if (String(url).includes("/rest/v1/reports")) {
          return new Response(JSON.stringify([fakeReportRow]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify([
            {
              request_id: "00000000-0000-0000-0000-00000000c002",
              is_duplicate: false,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.status).toBe(201);
      expect(saved.estimatedMonthlySavings).toBeGreaterThan(1000);
    }

    const dbFailed = await saveCallRequest(
      createCallRequestSchema.parse({
        email: "user@example.com",
        workloads: [highSavingsWorkload],
        idempotencyKey: "cr-dbfail-123456",
      }),
      {
        config: supabaseTestConfig,
        fetchFn: async () =>
          new Response(JSON.stringify({ message: "relation does not exist" }), {
            status: 404,
            headers: { "Content-Type": "application/json" },
          }),
      }
    );
    expect(dbFailed.ok).toBe(false);
    if (!dbFailed.ok) {
      expect(dbFailed.status).toBe(503);
      expect(dbFailed.code).toBe("save_failed");
      expect(dbFailed.message).not.toContain("test-service-role-key");
    }
  });
});

describe("/api/call-requests route handler", () => {
  it("reports service readiness, enforces rate limit, size cap, validation, and privacy", async () => {
    const statusData = getCallRequestServiceStatus();
    expect(typeof statusData.storageConfigured).toBe("boolean");
    expect(statusData.automatedFollowUpActive).toBe(false);

    // Fail closed when rate-limit storage is unavailable in production
    const prodNoStore = await handleCreateCallRequestPost(
      makePost({
        email: "user@example.com",
        workloads: [highSavingsWorkload],
        idempotencyKey: "cr-prod-12345678",
      }),
      { rateLimit: { allowDevFallback: false, nodeEnv: "production" } }
    );
    expect(prodNoStore.status).toBe(503);
    expect((await prodNoStore.json()).code).toBe("rate_limit_unavailable");

    // Oversized body
    const oversized = await handleCreateCallRequestPost(
      makePost("x".repeat(MAX_CALL_REQUEST_BODY_BYTES + 64)),
      { rateLimit: { allowDevFallback: true, nodeEnv: "test" } }
    );
    expect(oversized.status).toBe(413);

    // Invalid email returns fieldErrors
    const badInput = await handleCreateCallRequestPost(
      makePost({
        email: "not-valid",
        workloads: [highSavingsWorkload],
        idempotencyKey: "cr-bad-12345678",
      }),
      { rateLimit: { allowDevFallback: true, nodeEnv: "test" } }
    );
    expect(badInput.status).toBe(400);
    const badData = await badInput.json();
    expect(badData.fieldErrors?.email).toBeTruthy();

    // IP rate limit exhaustion (10 requests allowed per 15m window)
    for (let i = 0; i < 10; i++) {
      await handleCreateCallRequestPost(
        makePost(
          {
            email: "bad",
            workloads: [highSavingsWorkload],
            idempotencyKey: `cr-rl-${i}-1234567`,
          },
          "203.0.113.55"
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

    const blocked = await handleCreateCallRequestPost(
      makePost(
        {
          email: "user@example.com",
          workloads: [highSavingsWorkload],
          idempotencyKey: "cr-rl-blocked-1234",
        },
        "203.0.113.55"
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

    // Successful POST does not echo email, company, role, or message
    const created = await handleCreateCallRequestPost(
      makePost(
        {
          email: "private-call@example.com",
          company: "Confidential Corp",
          role: "Staff Engineer",
          message: "Please review our token assumptions.",
          workloads: [highSavingsWorkload],
          idempotencyKey: "cr-ok-route-12345",
        },
        "203.0.113.99"
      ),
      {
        rateLimit: {
          allowDevFallback: true,
          nodeEnv: "test",
          trustedPlatform: "reverse_proxy",
        },
        supabase: {
          config: supabaseTestConfig,
          fetchFn: async () =>
            new Response(
              JSON.stringify([
                {
                  request_id: "00000000-0000-0000-0000-00000000c003",
                  is_duplicate: false,
                },
              ]),
              { status: 200, headers: { "Content-Type": "application/json" } }
            ),
        },
      }
    );

    expect(created.status).toBe(201);
    const createdJson = JSON.stringify(await created.json());
    expect(createdJson).toContain("00000000-0000-0000-0000-00000000c003");
    expect(createdJson).not.toContain("private-call@example.com");
    expect(createdJson).not.toContain("Confidential Corp");
    expect(createdJson).not.toContain("Staff Engineer");
    expect(createdJson).not.toContain("Please review our token assumptions.");
  });
});
