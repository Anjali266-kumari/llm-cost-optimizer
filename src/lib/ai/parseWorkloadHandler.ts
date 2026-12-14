import { NextResponse } from "next/server";
import { parseWorkloadRequestSchema } from "../../schemas/workloadExtraction";
import {
  MAX_DESCRIPTION_UTF8_BYTES,
  reserveDailyAiBudget,
} from "../security/aiBudget";
import { checkIpRateLimit } from "../security/rateLimit";
import { SUPABASE_TIMEOUT_MS } from "../supabase/server";
import {
  extractWorkloadsWithProvider,
  getActiveAiProvider,
  getResolvedModelForProvider,
  hasAiProviderKey,
  isPublicAiExtractionEnabled,
} from "./extractor";
import { GEMINI_TIMEOUT_MS } from "./geminiExtractor";
import { AI_TIMEOUT_MS } from "./openaiExtractor";
import { matchProviderAndModel } from "./modelMatcher";
import type { ParsedExtractionCandidate } from "./reviewMapping";
import type { ExtractOptions } from "./types";

export const MAX_PARSE_WORKLOAD_BODY_BYTES = 16_384;
export const PARSE_WORKLOAD_MAX_DURATION_MS = 60_000;
export const PARSE_WORKLOAD_DEADLINE_MS = 56_000;
export const MIN_PROVIDER_TIMEOUT_MS = 2_000;

export function computeRemainingDeadlineMs(
  startedAtMs: number,
  deadlineMs: number = PARSE_WORKLOAD_DEADLINE_MS,
  nowMs: number = Date.now()
): number {
  return Math.max(0, deadlineMs - Math.max(0, nowMs - startedAtMs));
}

export async function handleParseWorkloadPost(
  request: Request,
  options: ExtractOptions = {}
): Promise<Response> {
  const startedAtMs = Date.now();
  const routeDeadlineMs = options.routeDeadlineMs ?? PARSE_WORKLOAD_DEADLINE_MS;

  const rateLimit = await checkIpRateLimit(request, "ai", {
    ...options.rateLimitOptions,
    timeoutMs: Math.min(
      options.rateLimitOptions?.timeoutMs ?? SUPABASE_TIMEOUT_MS,
      computeRemainingDeadlineMs(startedAtMs, routeDeadlineMs)
    ),
  });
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
      { error: "Unable to read request body." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_PARSE_WORKLOAD_BODY_BYTES) {
    return NextResponse.json(
      { error: "Request payload exceeds the maximum allowed size." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedRequest = parseWorkloadRequestSchema.safeParse(body);
  if (!parsedRequest.success) {
    const firstIssue = parsedRequest.error.issues[0];
    return NextResponse.json(
      {
        error:
          firstIssue?.message ?? "Please provide a valid workload description.",
      },
      { status: 400 }
    );
  }

  if (
    Buffer.byteLength(parsedRequest.data.description, "utf8") >
    MAX_DESCRIPTION_UTF8_BYTES
  ) {
    return NextResponse.json(
      {
        error: `Workload description exceeds the ${MAX_DESCRIPTION_UTF8_BYTES}-byte limit. Shorten multi-byte text or split into separate requests.`,
      },
      { status: 400 }
    );
  }

  const providerId = options.provider ?? getActiveAiProvider();
  const configuredModel = getResolvedModelForProvider(
    providerId,
    options.model
  );

  if (!isPublicAiExtractionEnabled(options.publicAiEnabled)) {
    return NextResponse.json(
      {
        error:
          "Public AI extraction is currently disabled until key isolation and provider billing protections are verified. Please use manual workload entry below.",
        code: "ai_disabled",
      },
      { status: 503 }
    );
  }

  if (!hasAiProviderKey(providerId, options.apiKey)) {
    const envVarName =
      providerId === "openai" ? "OPENAI_API_KEY" : "GEMINI_API_KEY";
    return NextResponse.json(
      {
        error: `AI extraction is not configured on the server (${envVarName} is missing). Please use manual workload entry below.`,
        code: "not_configured",
      },
      { status: 503 }
    );
  }

  // Reserve worst-case extraction cost BEFORE calling any upstream AI API.
  // Reservations are not released on errors or timeouts because upstream token
  // charges may still apply.
  const remainingForBudgetMs = computeRemainingDeadlineMs(
    startedAtMs,
    routeDeadlineMs
  );
  const budget = await reserveDailyAiBudget(providerId, configuredModel, {
    ...options.budgetOptions,
    timeoutMs: Math.min(
      options.budgetOptions?.timeoutMs ?? SUPABASE_TIMEOUT_MS,
      remainingForBudgetMs
    ),
  });
  if (!budget.ok) {
    return NextResponse.json(
      {
        error: budget.message,
        code: budget.code,
      },
      { status: budget.status }
    );
  }

  const defaultProviderTimeoutMs =
    providerId === "openai" ? AI_TIMEOUT_MS : GEMINI_TIMEOUT_MS;
  const remainingForProviderMs = computeRemainingDeadlineMs(
    startedAtMs,
    routeDeadlineMs
  );
  const boundedProviderTimeoutMs = Math.min(
    options.timeoutMs ?? defaultProviderTimeoutMs,
    remainingForProviderMs
  );

  if (boundedProviderTimeoutMs < MIN_PROVIDER_TIMEOUT_MS) {
    return NextResponse.json(
      {
        error:
          "The extraction request ran out of time before contacting the AI provider. Please try again or use manual entry.",
        code: "timeout",
      },
      { status: 504 }
    );
  }

  const extraction = await extractWorkloadsWithProvider(
    parsedRequest.data.description,
    {
      ...options,
      timeoutMs: boundedProviderTimeoutMs,
    }
  );

  if (!extraction.ok) {
    return NextResponse.json(
      {
        error: extraction.message,
        code: extraction.code,
      },
      { status: extraction.status }
    );
  }

  if (extraction.data.workloads.length === 0) {
    return NextResponse.json(
      {
        error:
          "We couldn't identify an LLM workload in that description. Add model/volume details or use manual entry.",
        code: "no_workloads",
      },
      { status: 422 }
    );
  }

  const candidates: ParsedExtractionCandidate[] = extraction.data.workloads.map(
    (extracted, index) => ({
      tempId: `candidate-${index + 1}-${crypto.randomUUID()}`,
      extracted,
      modelMatch: matchProviderAndModel(
        extracted.providerText,
        extracted.modelText
      ),
    })
  );

  return NextResponse.json({
    providerId: extraction.providerId,
    provider: extraction.provider,
    model: extraction.model,
    candidates,
  });
}
