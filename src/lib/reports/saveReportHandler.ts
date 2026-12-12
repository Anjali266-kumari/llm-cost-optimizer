import { NextResponse } from "next/server";
import { createReportRequestSchema } from "../../schemas/report";
import { isEmailConfigured } from "../email/resend";
import { checkIpRateLimit, type RateLimitOptions } from "../security/rateLimit";
import { isSupabaseConfigured } from "../supabase/server";
import {
  saveReportAndCaptureLead,
  type SaveReportOptions,
} from "./reportService";

export const MAX_REPORT_BODY_BYTES = 65_536;

export interface CreateReportHandlerOptions {
  rateLimit?: RateLimitOptions;
  save?: SaveReportOptions;
}

export interface ReportServiceStatus {
  storageConfigured: boolean;
  emailConfigured: boolean;
  rateLimitReady: boolean;
}

export function getReportServiceStatus(): ReportServiceStatus {
  const storageConfigured = isSupabaseConfigured();
  const devFallbackEnabled =
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true";

  return {
    storageConfigured,
    emailConfigured: isEmailConfigured(),
    rateLimitReady: storageConfigured || devFallbackEnabled,
  };
}

export async function handleCreateReportPost(
  request: Request,
  options: CreateReportHandlerOptions = {}
): Promise<Response> {
  const rateLimit = await checkIpRateLimit(
    request,
    "report",
    options.rateLimit
  );
  if (!rateLimit.ok) {
    const headers: HeadersInit = {};
    if (rateLimit.retryAfterSeconds) {
      headers["Retry-After"] = String(rateLimit.retryAfterSeconds);
    }
    return NextResponse.json(
      {
        error: rateLimit.message,
        code: rateLimit.code,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      { status: rateLimit.status, headers }
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body.", code: "invalid_json" },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_REPORT_BODY_BYTES) {
    return NextResponse.json(
      {
        error: "Report payload exceeds the maximum allowed size.",
        code: "payload_too_large",
      },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "invalid_json" },
      { status: 400 }
    );
  }

  const parsed = createReportRequestSchema.safeParse(body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Please check your report details and try again.",
        code: "validation_error",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const saved = await saveReportAndCaptureLead(
    parsed.data,
    request,
    options.save
  );

  if (!saved.ok) {
    return NextResponse.json(
      {
        error: saved.message,
        code: saved.code,
      },
      { status: saved.status }
    );
  }

  return NextResponse.json(
    {
      reportId: saved.reportId,
      reportUrl: saved.reportUrl,
      isDuplicate: saved.isDuplicate,
      emailStatus: saved.emailStatus,
      message: saved.message,
    },
    { status: saved.status }
  );
}
