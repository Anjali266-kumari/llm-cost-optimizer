import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { optimizeAllWorkloads } from "../../src/lib/cost-engine/optimizeWorkload";
import {
  handleCreateReportPost,
  MAX_REPORT_BODY_BYTES,
} from "../../src/lib/reports/saveReportHandler";
import { resetDevMemoryRateLimits } from "../../src/lib/security/rateLimit";
import type { Workload } from "../../src/types/workload";

const supabaseTestConfig = {
  url: "https://example.supabase.co",
  serviceRoleKey: "test-service-role-key",
};

const workloads: Workload[] = [
  {
    id: "w-route-1",
    name: "Docs Q&A",
    provider: "openai",
    model: "GPT-4o",
    requestsPerMonth: 25_000,
    averageInputTokens: 1_500,
    averageOutputTokens: 300,
    taskType: "rag_qa",
    qualityRequirement: "good_enough",
    repeatedPrefixPercentage: 40,
    batchEligiblePercentage: 20,
  },
];

function makePost(body: unknown, ip = "198.51.100.33") {
  return new Request("http://localhost:3000/api/reports", {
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

describe("POST /api/reports handler", () => {
  it("validates request fields with Zod and returns fieldErrors on 400", async () => {
    const res = await handleCreateReportPost(
      makePost({
        email: "not-an-email",
        workloads: [],
        idempotencyKey: "short",
      }),
      {
        rateLimit: { allowDevFallback: true, nodeEnv: "test" },
      }
    );

    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.code).toBe("validation_error");
    expect(data.fieldErrors.email).toBeTruthy();
  });

  it("rejects oversized JSON payloads with 413", async () => {
    const huge = "a".repeat(MAX_REPORT_BODY_BYTES + 100);
    const res = await handleCreateReportPost(makePost(huge), {
      rateLimit: { allowDevFallback: true, nodeEnv: "test" },
    });

    expect(res.status).toBe(413);
    expect((await res.json()).code).toBe("payload_too_large");
  });

  it("fails closed with 503 when rate-limit backend is unavailable", async () => {
    const res = await handleCreateReportPost(
      makePost({
        email: "user@example.com",
        workloads,
        idempotencyKey: "idem-key-12345678",
      }),
      {
        rateLimit: { allowDevFallback: false, nodeEnv: "production" },
      }
    );

    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("rate_limit_unavailable");
  });

  it("enforces IP rate limiting with 429 and Retry-After header", async () => {
    for (let i = 0; i < 10; i++) {
      await handleCreateReportPost(
        makePost(
          {
            email: "bad",
            workloads,
            idempotencyKey: `idem-key-${i}-123456`,
          },
          "203.0.113.77"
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

    const blocked = await handleCreateReportPost(
      makePost(
        {
          email: "user@example.com",
          workloads,
          idempotencyKey: "idem-key-11-123456",
        },
        "203.0.113.77"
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
    expect((await blocked.json()).code).toBe("rate_limited");
  });

  it("persists valid report and returns 201 with shareable reportUrl and safe emailStatus", async () => {
    const computed = optimizeAllWorkloads(workloads);
    const supabaseFetch: typeof fetch = async (url) => {
      if (String(url).includes("rpc/create_report_and_lead_idempotent")) {
        return new Response(
          JSON.stringify([
            {
              report_id: "routeSavedReport12345",
              is_duplicate: false,
              email_status: "pending",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("", { status: 204 });
    };

    const res = await handleCreateReportPost(
      makePost({
        email: "lead@example.com",
        company: "Hidden Co",
        role: "VP Engineering",
        monthlySpendBand: "500_to_2000",
        workloads,
        idempotencyKey: "idem-route-12345678",
        expectedSnapshot: {
          totalCurrentMonthlyCost: computed.totalCurrentMonthlyCost,
          totalOptimizedMonthlyCost: computed.totalOptimizedMonthlyCost,
          pricedCount: computed.pricedCount,
          unpricedCount: computed.unpricedCount,
        },
      }),
      {
        rateLimit: { allowDevFallback: true, nodeEnv: "test" },
        save: {
          baseUrl: "https://meterline.example",
          supabase: { config: supabaseTestConfig, fetchFn: supabaseFetch },
          email: { apiKey: "", fromEmail: "" },
        },
      }
    );

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.reportId).toBe("routeSavedReport12345");
    expect(data.reportUrl).toBe(
      "https://meterline.example/report/routeSavedReport12345"
    );
    expect(data.emailStatus).toBe("not_configured");
    expect(JSON.stringify(data)).not.toContain("Hidden Co");
    expect(JSON.stringify(data)).not.toContain("lead@example.com");
  });
});
