import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { optimizeAllWorkloads } from "../../src/lib/cost-engine/optimizeWorkload";
import {
  getAppBaseUrl,
  loadPublicReportById,
  saveReportAndCaptureLead,
} from "../../src/lib/reports/reportService";
import {
  createReportRequestSchema,
  storedReportSchema,
  type CreateReportRequest,
} from "../../src/schemas/report";
import type { Workload } from "../../src/types/workload";

const supabaseTestConfig = {
  url: "https://example.supabase.co",
  serviceRoleKey: "test-service-role-key",
};

const sampleWorkloads: Workload[] = [
  {
    id: "w-1",
    name: "Support triage",
    provider: "openai",
    model: "GPT-4o",
    requestsPerMonth: 50_000,
    averageInputTokens: 2_000,
    averageOutputTokens: 400,
    taskType: "classification",
    qualityRequirement: "good_enough",
    repeatedPrefixPercentage: 50,
    batchEligiblePercentage: 25,
  },
];

function makeRequest(
  overrides: Partial<CreateReportRequest> = {}
): CreateReportRequest {
  return {
    email: "founder@example.com",
    company: "Private Acme Corp",
    role: "CTO",
    monthlySpendBand: "2000_to_10000",
    workloads: sampleWorkloads,
    idempotencyKey: "idem-key-12345678",
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("reportService persistence, Resend delivery, and public loader", () => {
  it("fails gracefully with 503 when Supabase storage is unconfigured", async () => {
    const result = await saveReportAndCaptureLead(makeRequest());
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(503);
      expect(result.code).toBe("storage_unavailable");
    }

    const loaded = await loadPublicReportById("validOpaqueId123456");
    expect(loaded.status).toBe("unavailable");
  });

  it("rejects stale client snapshots with 409 before persisting", async () => {
    const result = await saveReportAndCaptureLead(
      makeRequest({
        expectedSnapshot: {
          totalCurrentMonthlyCost: 999_999,
          totalOptimizedMonthlyCost: 1,
          pricedCount: 1,
          unpricedCount: 0,
        },
      }),
      undefined,
      {
        supabase: {
          config: supabaseTestConfig,
          fetchFn: async () => new Response("[]", { status: 200 }),
        },
      }
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(409);
      expect(result.code).toBe("stale_snapshot");
    }
  });

  it("saves report & lead atomically, recomputes costs server-side, emails via Resend, and supports idempotent retry", async () => {
    const computed = optimizeAllWorkloads(sampleWorkloads);
    let capturedRpcBody: Record<string, unknown> | null = null;
    let patchedEmailStatus: string | null = null;
    let resendCalls = 0;

    const supabaseFetch: typeof fetch = async (url, init) => {
      const target = String(url);
      if (target.includes("rpc/create_report_and_lead_idempotent")) {
        capturedRpcBody = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        return new Response(
          JSON.stringify([
            {
              report_id: "opaqueReportId123456",
              is_duplicate: false,
              email_status: "pending",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.includes("/rest/v1/leads")) {
        const patch = JSON.parse(String(init?.body ?? "{}")) as {
          email_status?: string;
        };
        patchedEmailStatus = patch.email_status ?? null;
        return new Response("", { status: 204 });
      }
      return new Response("Not found", { status: 404 });
    };

    const resendSuccessFetch: typeof fetch = async (_url, init) => {
      resendCalls += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        to: string[];
        html: string;
        text: string;
      };
      expect(body.to).toEqual(["founder@example.com"]);
      expect(body.text).toContain("https://meterline.example/report/opaqueReportId123456");
      expect(body.text).toContain("Anyone with this link");
      expect(body.html).not.toContain("Private Acme Corp");
      return new Response(JSON.stringify({ id: "email-id-1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const created = await saveReportAndCaptureLead(
      makeRequest({
        expectedSnapshot: {
          totalCurrentMonthlyCost: computed.totalCurrentMonthlyCost,
          totalOptimizedMonthlyCost: computed.totalOptimizedMonthlyCost,
          pricedCount: computed.pricedCount,
          unpricedCount: computed.unpricedCount,
        },
      }),
      undefined,
      {
        baseUrl: "https://meterline.example",
        supabase: { config: supabaseTestConfig, fetchFn: supabaseFetch },
        email: {
          apiKey: "re_test_key",
          fromEmail: "Meterline <reports@meterline.example>",
          fetchFn: resendSuccessFetch,
        },
      }
    );

    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.status).toBe(201);
      expect(created.reportId).toBe("opaqueReportId123456");
      expect(created.reportUrl).toBe(
        "https://meterline.example/report/opaqueReportId123456"
      );
      expect(created.emailStatus).toBe("sent");
      expect(created.isDuplicate).toBe(false);
    }
    expect(capturedRpcBody).not.toBeNull();
    expect(patchedEmailStatus).toBe("sent");
    expect(resendCalls).toBe(1);

    // Duplicate idempotent retry where email_status is already "sent" skips duplicate Resend send
    const duplicateRpcFetch: typeof fetch = async (url) => {
      if (String(url).includes("rpc/create_report_and_lead_idempotent")) {
        return new Response(
          JSON.stringify([
            {
              report_id: "opaqueReportId123456",
              is_duplicate: true,
              email_status: "sent",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("", { status: 204 });
    };

    const retry = await saveReportAndCaptureLead(makeRequest(), undefined, {
      baseUrl: "https://meterline.example",
      supabase: { config: supabaseTestConfig, fetchFn: duplicateRpcFetch },
      email: {
        apiKey: "re_test_key",
        fromEmail: "Meterline <reports@meterline.example>",
        fetchFn: resendSuccessFetch,
      },
    });
    expect(retry.ok).toBe(true);
    if (retry.ok) {
      expect(retry.status).toBe(200);
      expect(retry.isDuplicate).toBe(true);
      expect(retry.emailStatus).toBe("sent");
    }
    expect(resendCalls).toBe(1);
  });

  it("still returns saved report URL when Resend email delivery fails after DB persistence", async () => {
    let patchedStatus: string | null = null;
    const supabaseFetch: typeof fetch = async (url, init) => {
      const target = String(url);
      if (target.includes("rpc/create_report_and_lead_idempotent")) {
        return new Response(
          JSON.stringify([
            {
              report_id: "opaqueReportId789012",
              is_duplicate: false,
              email_status: "pending",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (target.includes("/rest/v1/leads")) {
        patchedStatus = (
          JSON.parse(String(init?.body ?? "{}")) as { email_status?: string }
        ).email_status ?? null;
        return new Response("", { status: 204 });
      }
      return new Response("", { status: 404 });
    };

    const failingResendFetch: typeof fetch = async () =>
      new Response("Resend outage", { status: 502 });

    const saved = await saveReportAndCaptureLead(makeRequest(), undefined, {
      baseUrl: "https://meterline.example",
      supabase: { config: supabaseTestConfig, fetchFn: supabaseFetch },
      email: {
        apiKey: "re_test_key",
        fromEmail: "Meterline <reports@meterline.example>",
        fetchFn: failingResendFetch,
      },
    });

    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.status).toBe(201);
      expect(saved.emailStatus).toBe("failed");
      expect(saved.reportUrl).toBe(
        "https://meterline.example/report/opaqueReportId789012"
      );
      expect(saved.message.toLowerCase()).toContain("email delivery failed");
    }
    expect(patchedStatus).toBe("failed");
  });

  it("loadPublicReportById excludes private lead fields and validates schemaVersion", async () => {
    const computed = optimizeAllWorkloads(sampleWorkloads);

    const invalidId = await loadPublicReportById("bad", {
      config: supabaseTestConfig,
    });
    expect(invalidId.status).toBe("invalid_id");

    const notFound = await loadPublicReportById("opaqueMissingId12345", {
      config: supabaseTestConfig,
      fetchFn: async () =>
        new Response("[]", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    });
    expect(notFound.status).toBe("not_found");

    const oldVersion = await loadPublicReportById("opaqueOldVersion1234", {
      config: supabaseTestConfig,
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            {
              id: "opaqueOldVersion1234",
              schema_version: 99,
              workloads: sampleWorkloads,
              results: computed,
              pricing_checked_at: "2026-12-11",
              created_at: "2026-12-12T10:00:00.000Z",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });
    expect(oldVersion.status).toBe("unsupported_version");

    const validLoaded = await loadPublicReportById("opaqueValidId1234567", {
      config: supabaseTestConfig,
      fetchFn: async (url) => {
        // Ensures SELECT only queries `reports` public columns and never `leads`
        const target = String(url);
        expect(target).toContain("/rest/v1/reports?");
        expect(target).not.toContain("leads");
        expect(target).not.toContain("email");
        return new Response(
          JSON.stringify([
            {
              id: "opaqueValidId1234567",
              schema_version: 1,
              workloads: sampleWorkloads,
              results: computed,
              pricing_checked_at: "2026-12-11",
              created_at: "2026-12-12T10:00:00.000Z",
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });
    expect(validLoaded.status).toBe("found");
    if (validLoaded.status === "found") {
      expect(validLoaded.report.id).toBe("opaqueValidId1234567");
      expect("email" in validLoaded.report).toBe(false);
      expect("company" in validLoaded.report).toBe(false);
      expect("role" in validLoaded.report).toBe(false);

      // Strict storedReportSchema rejects lead-polluted records directly
      expect(
        storedReportSchema.safeParse({
          ...validLoaded.report,
          email: "leak@example.com",
        }).success
      ).toBe(false);
    }

    // Verify nested unexpected PII keys inside submitted workloads are stripped before saving
    const sanitizedInput = createReportRequestSchema.parse({
      ...makeRequest(),
      workloads: [
        {
          ...sampleWorkloads[0],
          email: "nested-leak@example.com",
          company: "Hidden Secret Co",
        },
      ],
    });
    expect("email" in sanitizedInput.workloads[0]).toBe(false);
    expect("company" in sanitizedInput.workloads[0]).toBe(false);
  });

  it("resolves getAppBaseUrl from APP_BASE_URL, VERCEL_PROJECT_PRODUCTION_URL, and VERCEL_URL cleanly", () => {
    const prevBase = process.env.APP_BASE_URL;
    const prevEnv = process.env.VERCEL_ENV;
    const prevProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const prevVercelUrl = process.env.VERCEL_URL;

    try {
      delete process.env.APP_BASE_URL;
      process.env.VERCEL_ENV = "production";
      process.env.VERCEL_PROJECT_PRODUCTION_URL = "meterline.vercel.app";
      process.env.VERCEL_URL = "meterline-preview.vercel.app";
      expect(getAppBaseUrl()).toBe("https://meterline.vercel.app");

      process.env.VERCEL_ENV = "preview";
      expect(getAppBaseUrl()).toBe("https://meterline-preview.vercel.app");

      process.env.APP_BASE_URL = "https://custom.meterline.dev/";
      expect(getAppBaseUrl()).toBe("https://custom.meterline.dev");
    } finally {
      if (prevBase === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBase;
      if (prevEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = prevEnv;
      if (prevProd === undefined) delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
      else process.env.VERCEL_PROJECT_PRODUCTION_URL = prevProd;
      if (prevVercelUrl === undefined) delete process.env.VERCEL_URL;
      else process.env.VERCEL_URL = prevVercelUrl;
    }
  });

  it("displays previously saved report snapshots even after current pricing expires", async () => {
    const originalSnapshot = optimizeAllWorkloads(sampleWorkloads);
    expect(originalSnapshot.complete).toBe(true);
    expect(originalSnapshot.totalCurrentMonthlyCost).toBeGreaterThan(0);

    // Advance clock far past expiration and >90-day pricing threshold
    vi.setSystemTime(new Date("2028-06-01T00:00:00Z"));

    const liveExpired = optimizeAllWorkloads(sampleWorkloads);
    expect(liveExpired.complete).toBe(false);
    expect(liveExpired.pricedCount).toBe(0);
    expect(liveExpired.warnings[0]).toContain("Pricing unavailable");

    const loaded = await loadPublicReportById("savedSnap1234567890", {
      config: supabaseTestConfig,
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            {
              id: "savedSnap1234567890",
              created_at: "2026-12-13T10:00:00Z",
              schema_version: 1,
              pricing_checked_at: "2026-12-13",
              workloads: sampleWorkloads,
              results: originalSnapshot,
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    expect(loaded.status).toBe("found");
    if (loaded.status === "found") {
      expect(loaded.report.pricingCheckedAt).toBe("2026-12-13");
      expect(loaded.report.results.totalCurrentMonthlyCost).toBe(
        originalSnapshot.totalCurrentMonthlyCost
      );
      expect(loaded.report.results.complete).toBe(true);
    }
  });
});
