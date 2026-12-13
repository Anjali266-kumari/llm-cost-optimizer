import { NextResponse } from "next/server";
import { createCallRequestSchema } from "../../schemas/callRequest";
import { checkIpRateLimit, type RateLimitOptions } from "../security/rateLimit";
import {
  isSupabaseConfigured,
  type SupabaseCallOptions,
} from "../supabase/server";
import { saveCallRequest } from "./callRequestService";

export const MAX_CALL_REQUEST_BODY_BYTES = 32_768;

export interface CreateCallRequestHandlerOptions {
  rateLimit?: RateLimitOptions;
  supabase?: SupabaseCallOptions;
}

export interface CallRequestServiceStatus {
  storageConfigured: boolean;
  rateLimitReady: boolean;
  automatedFollowUpActive: false;
}

export function getCallRequestServiceStatus(): CallRequestServiceStatus {
  const storageConfigured = isSupabaseConfigured();
  const devFallbackEnabled =
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true";

  return {
    storageConfigured,
    rateLimitReady: storageConfigured || devFallbackEnabled,
    automatedFollowUpActive: false,
  };
}

export async function handleCreateCallRequestPost(
  request: Request,
  options: CreateCallRequestHandlerOptions = {}
): Promise<Response> {
  const rateLimit = await checkIpRateLimit(
    request,
    "call_request",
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

  if (Buffer.byteLength(rawText, "utf8") > MAX_CALL_REQUEST_BODY_BYTES) {
    return NextResponse.json(
      {
        error: "Call request payload exceeds the maximum allowed size.",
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

  const parsed = createCallRequestSchema.safeParse(body);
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
          "Please check your call request details and try again.",
        code: "validation_error",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const saved = await saveCallRequest(parsed.data, options.supabase);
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
      requestId: saved.requestId,
      isDuplicate: saved.isDuplicate,
      estimatedMonthlySavings: saved.estimatedMonthlySavings,
      estimatedAnnualSavings: saved.estimatedAnnualSavings,
      automatedFollowUpActive: saved.automatedFollowUpActive,
      message: saved.message,
    },
    { status: saved.status }
  );
}
