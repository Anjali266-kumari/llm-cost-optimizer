import { NextResponse } from "next/server";
import { parseWorkloadRequestSchema } from "../../schemas/workloadExtraction";
import {
  MAX_DESCRIPTION_UTF8_BYTES,
  reserveDailyAiBudget,
} from "../security/aiBudget";
import { checkIpRateLimit } from "../security/rateLimit";
import {
  extractWorkloadsWithProvider,
  getActiveAiProvider,
  getResolvedModelForProvider,
  hasAiProviderKey,
  isPublicAiExtractionEnabled,
} from "./extractor";
import { matchProviderAndModel } from "./modelMatcher";
import type { ParsedExtractionCandidate } from "./reviewMapping";
import type { ExtractOptions } from "./types";

export const MAX_PARSE_WORKLOAD_BODY_BYTES = 16_384;

export async function handleParseWorkloadPost(
  request: Request,
  options: ExtractOptions = {}
): Promise<Response> {
  const rateLimit = await checkIpRateLimit(
    request,
    "ai",
    options.rateLimitOptions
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
  const budget = await reserveDailyAiBudget(
    providerId,
    configuredModel,
    options.budgetOptions
  );
  if (!budget.ok) {
    return NextResponse.json(
      {
        error: budget.message,
        code: budget.code,
      },
      { status: budget.status }
    );
  }

  const extraction = await extractWorkloadsWithProvider(
    parsedRequest.data.description,
    options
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
