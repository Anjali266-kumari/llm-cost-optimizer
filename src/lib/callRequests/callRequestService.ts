import { createHash } from "node:crypto";
import { optimizeAllWorkloads } from "../cost-engine/optimizeWorkload";
import { loadPublicReportById } from "../reports/reportService";
import type { CreateCallRequest } from "../../schemas/callRequest";
import {
  callSupabaseRpc,
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeCallSnapshotFingerprint(
  payload: Record<string, unknown>
): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex");
}

export type SaveCallRequestResult =
  | {
      ok: true;
      status: 200 | 201;
      requestId: string;
      isDuplicate: boolean;
      estimatedMonthlySavings: number;
      estimatedAnnualSavings: number;
      automatedFollowUpActive: false;
      message: string;
    }
  | {
      ok: false;
      status: 404 | 409 | 422 | 503;
      code:
        | "report_not_found"
        | "stale_snapshot"
        | "not_high_savings"
        | "storage_unavailable"
        | "save_failed";
      message: string;
    };

export async function saveCallRequest(
  input: CreateCallRequest,
  options: SupabaseCallOptions = {}
): Promise<SaveCallRequestResult> {
  const hasDb = Boolean(options.config) || isSupabaseConfigured();
  if (!hasDb) {
    return {
      ok: false,
      status: 503,
      code: "storage_unavailable",
      message:
        "Call requests are unavailable because Supabase storage is not configured on the server. No request was recorded.",
    };
  }

  let verifiedReportId: string | null = null;
  let currentMonthlyCost = 0;
  let optimizedMonthlyCost = 0;
  let monthlySavings = 0;
  let annualSavings = 0;
  let complete = false;
  let pricedCount = 0;
  let unpricedCount = 0;
  let workloadCount = 0;
  let snapshotFingerprint = "";

  if (input.reportId) {
    const loaded = await loadPublicReportById(input.reportId, options);
    if (loaded.status === "unavailable") {
      return {
        ok: false,
        status: 503,
        code: "storage_unavailable",
        message:
          "Call request verification is temporarily unavailable because report storage could not be reached.",
      };
    }
    if (loaded.status !== "found") {
      return {
        ok: false,
        status: 404,
        code: "report_not_found",
        message:
          "The referenced optimization report could not be found or validated.",
      };
    }

    verifiedReportId = loaded.report.id;

    if (!input.workloads) {
      const snap = loaded.report.results;
      currentMonthlyCost = snap.totalCurrentMonthlyCost;
      optimizedMonthlyCost = snap.totalOptimizedMonthlyCost;
      monthlySavings = snap.totalMonthlySavings;
      annualSavings = snap.totalAnnualSavings;
      complete = snap.complete;
      pricedCount = snap.pricedCount;
      unpricedCount = snap.unpricedCount;
      workloadCount = loaded.report.workloads.length;
      snapshotFingerprint = computeCallSnapshotFingerprint({
        reportId: loaded.report.id,
        currentMonthlyCost,
        optimizedMonthlyCost,
      });
    }
  }

  if (input.workloads) {
    const computed = optimizeAllWorkloads(input.workloads);
    currentMonthlyCost = computed.totalCurrentMonthlyCost;
    optimizedMonthlyCost = computed.totalOptimizedMonthlyCost;
    monthlySavings = computed.totalMonthlySavings;
    annualSavings = computed.totalAnnualSavings;
    complete = computed.complete;
    pricedCount = computed.pricedCount;
    unpricedCount = computed.unpricedCount;
    workloadCount = input.workloads.length;
    snapshotFingerprint = computeCallSnapshotFingerprint({
      workloads: input.workloads,
      reportId: verifiedReportId,
    });
  }

  if (input.expectedSnapshot) {
    const curDiff = Math.abs(
      currentMonthlyCost - input.expectedSnapshot.totalCurrentMonthlyCost
    );
    const optDiff = Math.abs(
      optimizedMonthlyCost - input.expectedSnapshot.totalOptimizedMonthlyCost
    );
    if (
      curDiff > 0.02 ||
      optDiff > 0.02 ||
      pricedCount !== input.expectedSnapshot.pricedCount ||
      unpricedCount !== input.expectedSnapshot.unpricedCount
    ) {
      return {
        ok: false,
        status: 409,
        code: "stale_snapshot",
        message:
          "Your workloads changed since this estimate was calculated. Click Recalculate before requesting a call.",
      };
    }
  }

  const roundedCurrent = roundCurrency(currentMonthlyCost);
  const roundedOptimized = roundCurrency(optimizedMonthlyCost);
  const roundedMonthlySavings = roundCurrency(monthlySavings);
  const roundedAnnualSavings = roundCurrency(annualSavings);

  if (
    !complete ||
    pricedCount <= 0 ||
    monthlySavings <= 1000 ||
    roundedMonthlySavings <= 1000
  ) {
    return {
      ok: false,
      status: 422,
      code: "not_high_savings",
      message:
        "Call requests require a complete cost analysis with estimated monthly savings strictly greater than $1,000.",
    };
  }

  const emailNormalized = input.email.trim().toLowerCase();

  const rpcResult = await callSupabaseRpc<
    Array<{
      request_id: string;
      is_duplicate: boolean;
    }>
  >(
    "upsert_call_request",
    {
      p_idempotency_key: input.idempotencyKey,
      p_email_normalized: emailNormalized,
      p_snapshot_fingerprint: snapshotFingerprint,
      p_report_id: verifiedReportId,
      p_company: input.company ?? null,
      p_role: input.role ?? null,
      p_message: input.message ?? null,
      p_estimated_current_monthly_cost: roundedCurrent,
      p_estimated_optimized_monthly_cost: roundedOptimized,
      p_estimated_monthly_savings: roundedMonthlySavings,
      p_estimated_annual_savings: roundedAnnualSavings,
      p_workload_count: workloadCount,
    },
    options
  );

  if (!rpcResult.ok || !Array.isArray(rpcResult.data) || !rpcResult.data[0]) {
    return {
      ok: false,
      status: 503,
      code: "save_failed",
      message:
        "We could not record your call request right now. Ensure the latest database migration has been applied and try again.",
    };
  }

  const saved = rpcResult.data[0];
  const isDuplicate = Boolean(saved.is_duplicate);

  return {
    ok: true,
    status: isDuplicate ? 200 : 201,
    requestId: String(saved.request_id),
    isDuplicate,
    estimatedMonthlySavings: roundedMonthlySavings,
    estimatedAnnualSavings: roundedAnnualSavings,
    automatedFollowUpActive: false,
    message: isDuplicate
      ? "Your call request for this estimate was already recorded. No meeting is booked automatically (Meterline is a fictional assignment company without an active follow-up desk)."
      : "Call request recorded! Note: this does not book a meeting automatically, and Meterline is a fictional assignment company so live follow-up only occurs if separately configured.",
  };
}
