import { randomBytes } from "node:crypto";
import { optimizeAllWorkloads } from "../cost-engine/optimizeWorkload";
import { pricing } from "../../data/pricing";
import {
  REPORT_SCHEMA_VERSION,
  reportIdSchema,
  storedReportSchema,
  type CreateReportRequest,
  type StoredPublicReport,
} from "../../schemas/report";
import {
  callSupabaseRest,
  callSupabaseRpc,
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";
import { sendReportEmail, type EmailSendOptions } from "../email/resend";

export function generateOpaqueReportId(): string {
  return randomBytes(16).toString("base64url");
}

export function getAppBaseUrl(request?: Request): string {
  const configured = process.env.APP_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (request) {
    try {
      const url = new URL(request.url);
      return `${url.protocol}//${url.host}`;
    } catch {
      // Fallback below
    }
  }
  if (
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  ) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;
  }
  return "http://localhost:3000";
}

function getLatestPricingCheckedAt(): string {
  return pricing.reduce(
    (latest, item) => (item.checkedAt > latest ? item.checkedAt : latest),
    "2026-12-11"
  );
}

export type SaveReportResult =
  | {
      ok: true;
      status: 200 | 201;
      reportId: string;
      reportUrl: string;
      isDuplicate: boolean;
      emailStatus: "sent" | "failed" | "not_configured";
      message: string;
    }
  | {
      ok: false;
      status: 409 | 503;
      code: "stale_snapshot" | "storage_unavailable" | "save_failed";
      message: string;
    };

export interface SaveReportOptions {
  supabase?: SupabaseCallOptions;
  email?: EmailSendOptions;
  baseUrl?: string;
}

export async function saveReportAndCaptureLead(
  input: CreateReportRequest,
  request?: Request,
  options: SaveReportOptions = {}
): Promise<SaveReportResult> {
  const hasDb = Boolean(options.supabase?.config) || isSupabaseConfigured();
  if (!hasDb) {
    return {
      ok: false,
      status: 503,
      code: "storage_unavailable",
      message:
        "Report saving is unavailable because Supabase storage is not configured on the server. Local workload input and cost analysis continue working.",
    };
  }

  // Always compute report results strictly on the server from validated workloads.
  const computedResults = optimizeAllWorkloads(input.workloads);

  if (input.expectedSnapshot) {
    const curDiff = Math.abs(
      computedResults.totalCurrentMonthlyCost -
        input.expectedSnapshot.totalCurrentMonthlyCost
    );
    const optDiff = Math.abs(
      computedResults.totalOptimizedMonthlyCost -
        input.expectedSnapshot.totalOptimizedMonthlyCost
    );
    if (
      curDiff > 0.02 ||
      optDiff > 0.02 ||
      computedResults.pricedCount !== input.expectedSnapshot.pricedCount ||
      computedResults.unpricedCount !== input.expectedSnapshot.unpricedCount
    ) {
      return {
        ok: false,
        status: 409,
        code: "stale_snapshot",
        message:
          "Your workloads or calculated estimate changed before saving. Click Recalculate and try saving again.",
      };
    }
  }

  const candidateId = generateOpaqueReportId();
  const pricingCheckedAt = getLatestPricingCheckedAt();

  const rpcResult = await callSupabaseRpc<
    Array<{
      report_id: string;
      is_duplicate: boolean;
      email_status: string;
    }>
  >(
    "create_report_and_lead_idempotent",
    {
      p_report_id: candidateId,
      p_schema_version: REPORT_SCHEMA_VERSION,
      p_workloads: input.workloads,
      p_results: computedResults,
      p_pricing_checked_at: pricingCheckedAt,
      p_idempotency_key: input.idempotencyKey,
      p_email: input.email,
      p_company: input.company ?? null,
      p_role: input.role ?? null,
      p_monthly_spend_band: input.monthlySpendBand ?? null,
    },
    options.supabase
  );

  if (!rpcResult.ok || !Array.isArray(rpcResult.data) || !rpcResult.data[0]) {
    return {
      ok: false,
      status: 503,
      code: "save_failed",
      message:
        "We could not save your report right now. Please try again in a moment.",
    };
  }

  const saved = rpcResult.data[0];
  const reportId = saved.report_id;
  const isDuplicate = Boolean(saved.is_duplicate);
  const baseUrl = options.baseUrl ?? getAppBaseUrl(request);
  const reportUrl = `${baseUrl}/report/${reportId}`;

  if (isDuplicate && saved.email_status === "sent") {
    return {
      ok: true,
      status: 200,
      reportId,
      reportUrl,
      isDuplicate: true,
      emailStatus: "sent",
      message: "Your report is already saved and the link was emailed.",
    };
  }

  const emailResult = await sendReportEmail(
    {
      to: input.email,
      reportId,
      reportUrl,
      totalMonthlySavings: computedResults.totalMonthlySavings,
      totalAnnualSavings: computedResults.totalAnnualSavings,
      complete: computedResults.complete,
    },
    options.email
  );

  await callSupabaseRest(
    `leads?idempotency_key=eq.${encodeURIComponent(input.idempotencyKey)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        email_status: emailResult.status,
        email_provider_id:
          emailResult.status === "sent" ? emailResult.providerId : null,
        email_error_code:
          emailResult.status === "sent" ? null : emailResult.errorCode,
        updated_at: new Date().toISOString(),
      }),
    },
    options.supabase
  );

  const message =
    emailResult.status === "sent"
      ? "Report saved and emailed! You can also open or copy your public report link below."
      : emailResult.status === "not_configured"
        ? "Report saved, but email delivery is not configured on this server. Copy your report link below."
        : "Report saved, but email delivery failed. You can still open or copy your report link below.";

  return {
    ok: true,
    status: isDuplicate ? 200 : 201,
    reportId,
    reportUrl,
    isDuplicate,
    emailStatus: emailResult.status,
    message,
  };
}

export type LoadPublicReportResult =
  | { status: "found"; report: StoredPublicReport }
  | { status: "not_found" }
  | { status: "unsupported_version"; schemaVersion: number }
  | { status: "invalid_id" }
  | { status: "unavailable" };

interface RawReportRow {
  id: string;
  schema_version: number;
  workloads: unknown;
  results: unknown;
  pricing_checked_at: string;
  created_at: string;
}

export async function loadPublicReportById(
  reportId: string,
  options: SupabaseCallOptions = {}
): Promise<LoadPublicReportResult> {
  if (!reportIdSchema.safeParse(reportId).success) {
    return { status: "invalid_id" };
  }

  const hasDb = Boolean(options.config) || isSupabaseConfigured();
  if (!hasDb) {
    return { status: "unavailable" };
  }

  const res = await callSupabaseRest<RawReportRow[]>(
    `reports?id=eq.${encodeURIComponent(reportId)}&select=id,schema_version,workloads,results,pricing_checked_at,created_at&limit=1`,
    { method: "GET", cache: "no-store" },
    options
  );

  if (!res.ok) {
    return { status: "unavailable" };
  }

  if (!Array.isArray(res.data) || res.data.length === 0) {
    return { status: "not_found" };
  }

  const row = res.data[0];
  if (row.schema_version !== REPORT_SCHEMA_VERSION) {
    return {
      status: "unsupported_version",
      schemaVersion: Number(row.schema_version) || 0,
    };
  }

  const validated = storedReportSchema.safeParse({
    id: row.id,
    schemaVersion: row.schema_version,
    workloads: row.workloads,
    results: row.results,
    pricingCheckedAt: row.pricing_checked_at,
    createdAt: row.created_at,
  });

  if (!validated.success) {
    return { status: "unsupported_version", schemaVersion: row.schema_version };
  }

  return { status: "found", report: validated.data };
}
