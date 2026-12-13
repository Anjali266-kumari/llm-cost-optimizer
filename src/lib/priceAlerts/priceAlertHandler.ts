import { NextResponse } from "next/server";
import { priceAlertSignupRequestSchema } from "../../schemas/priceAlert";
import { checkIpRateLimit, type RateLimitOptions } from "../security/rateLimit";
import { isSupabaseConfigured, type SupabaseCallOptions } from "../supabase/server";
import { savePriceAlertSignup } from "./priceAlertService";

export const MAX_PRICE_ALERT_BODY_BYTES = 16_384;

export interface CreatePriceAlertHandlerOptions {
  rateLimit?: RateLimitOptions;
  supabase?: SupabaseCallOptions;
}

export interface PriceAlertServiceStatus {
  storageConfigured: boolean;
  rateLimitReady: boolean;
  automatedAlertsActive: false;
}

export function getPriceAlertServiceStatus(): PriceAlertServiceStatus {
  const storageConfigured = isSupabaseConfigured();
  const devFallbackEnabled =
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true";

  return {
    storageConfigured,
    rateLimitReady: storageConfigured || devFallbackEnabled,
    automatedAlertsActive: false,
  };
}

export async function handleCreatePriceAlertPost(
  request: Request,
  options: CreatePriceAlertHandlerOptions = {}
): Promise<Response> {
  const rateLimit = await checkIpRateLimit(
    request,
    "price_alert",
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

  if (Buffer.byteLength(rawText, "utf8") > MAX_PRICE_ALERT_BODY_BYTES) {
    return NextResponse.json(
      {
        error: "Signup payload exceeds the maximum allowed size.",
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

  const parsed = priceAlertSignupRequestSchema.safeParse(body);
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
          "Please check your email address and stack models and try again.",
        code: "validation_error",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const saved = await savePriceAlertSignup(parsed.data, options.supabase);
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
      signupId: saved.signupId,
      isDuplicate: saved.isDuplicate,
      monitoredModelCount: saved.monitoredModelCount,
      automatedAlertsActive: saved.automatedAlertsActive,
      message: saved.message,
    },
    { status: saved.status }
  );
}
