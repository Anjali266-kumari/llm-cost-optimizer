import { aiExtractionResponseSchema } from "../../schemas/workloadExtraction";
import {
  buildUserExtractionPrompt,
  geminiExtractionResponseSchema,
  WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
} from "./extractPrompt";
import type { ExtractionCallResult, ExtractOptions } from "./types";

export const GEMINI_PROVIDER_NAME = "Google Gemini";
export const GEMINI_PRIVACY_TARGET = "Google";
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
export const GEMINI_TIMEOUT_MS = 45_000;
const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";

export function getConfiguredGeminiModel(): string {
  const configured = process.env.GEMINI_EXTRACTION_MODEL?.trim();
  return configured || DEFAULT_GEMINI_MODEL;
}

/**
 * Configures minimal thinking for straightforward JSON extraction so thinking
 * models do not burn 15s+ reasoning before returning structured fields.
 */
export function buildGeminiThinkingConfig(
  model: string
): Record<string, unknown> | undefined {
  if (/^gemini-2\.5/i.test(model)) {
    return { thinkingBudget: 0 };
  }
  if (/^gemini-(?:3\.5-flash-lite|3\.1-flash-lite|3\.6-flash)(?:$|[-@])/i.test(model)) {
    return { thinkingLevel: "MINIMAL" };
  }
  if (/^gemini-(?:3|4)/i.test(model)) {
    return { thinkingLevel: "LOW" };
  }
  return undefined;
}

function extractTextFromGeminiPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;

  if (!Array.isArray(record.candidates) || record.candidates.length === 0) {
    return null;
  }

  const firstCandidate = record.candidates[0];
  if (!firstCandidate || typeof firstCandidate !== "object") return null;
  const candidateObj = firstCandidate as Record<string, unknown>;

  if (
    candidateObj.finishReason === "SAFETY" ||
    candidateObj.finishReason === "RECITATION" ||
    candidateObj.finishReason === "MAX_TOKENS"
  ) {
    return null;
  }

  const content = candidateObj.content;
  if (!content || typeof content !== "object") return null;
  const parts = (content as Record<string, unknown>).parts;
  if (!Array.isArray(parts)) return null;

  const chunks: string[] = [];
  for (const part of parts) {
    if (!part || typeof part !== "object") continue;
    const partRecord = part as Record<string, unknown>;
    if (partRecord.thought === true) continue;
    if (typeof partRecord.text === "string") {
      chunks.push(partRecord.text);
    }
  }

  return chunks.length > 0 ? chunks.join("") : null;
}

function classifyGeminiHttpError(
  status: number,
  body: unknown
): {
  code:
    | "rate_limited"
    | "billing_limit"
    | "invalid_key"
    | "unavailable_model"
    | "provider_error";
  httpStatus: number;
  message: string;
} {
  const errObj =
    body && typeof body === "object"
      ? ((body as Record<string, unknown>).error as
          | Record<string, unknown>
          | undefined)
      : undefined;
  const rpcStatus = typeof errObj?.status === "string" ? errObj.status : "";
  const errMessage =
    typeof errObj?.message === "string" ? errObj.message.toLowerCase() : "";
  const detailsText = JSON.stringify(errObj?.details ?? "").toLowerCase();

  if (status === 402) {
    return {
      code: "billing_limit",
      httpStatus: 503,
      message:
        "Gemini API billing or spend limit has been reached on the server. Please enter your workloads manually below (manual entry runs locally with no API limits).",
    };
  }

  if (status === 429 || rpcStatus === "RESOURCE_EXHAUSTED") {
    return {
      code: "rate_limited",
      httpStatus: 429,
      message:
        "Gemini API free-tier quota or temporary rate limit has been reached. Wait a moment and try again, or enter your workloads manually below (manual entry has no quota limit and runs locally in your browser).",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    rpcStatus === "PERMISSION_DENIED" ||
    rpcStatus === "UNAUTHENTICATED" ||
    detailsText.includes("api_key_invalid") ||
    errMessage.includes("api key not valid")
  ) {
    return {
      code: "invalid_key",
      httpStatus: 502,
      message:
        "The configured Gemini API key was rejected by Google. Check GEMINI_API_KEY on the server or use manual entry below.",
    };
  }

  if (status === 404 || rpcStatus === "NOT_FOUND") {
    return {
      code: "unavailable_model",
      httpStatus: 502,
      message:
        "The configured Gemini model is unavailable to this Google AI Studio project. Check GEMINI_EXTRACTION_MODEL or use manual entry below.",
    };
  }

  return {
    code: "provider_error",
    httpStatus: 502,
    message:
      "We couldn't extract this workload with Gemini right now. Please try again or use manual entry.",
  };
}

/**
 * Calls Google Gemini Developer API (`generateContent`) server-side with
 * structured JSON schema output (`responseMimeType` + `responseSchema`).
 * Uses `x-goog-api-key` header and never logs keys, prompts, or raw payloads.
 */
export async function extractWorkloadsWithGemini(
  description: string,
  options: ExtractOptions = {}
): Promise<ExtractionCallResult> {
  const apiKey = options.apiKey ?? process.env.GEMINI_API_KEY?.trim();
  const model = options.model ?? getConfiguredGeminiModel();
  const timeoutMs = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;

  if (!apiKey) {
    return {
      ok: false,
      code: "not_configured",
      status: 503,
      message:
        "AI extraction is unavailable because GEMINI_API_KEY is not configured on the server. Use manual entry below.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const thinkingConfig = buildGeminiThinkingConfig(model);
  const generationConfig: Record<string, unknown> = {
    temperature: 0,
    maxOutputTokens: 4096,
    responseMimeType: "application/json",
    responseSchema: geminiExtractionResponseSchema,
  };
  if (thinkingConfig) {
    generationConfig.thinkingConfig = thinkingConfig;
  }

  try {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
    const response = await fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: WORKLOAD_EXTRACTION_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: buildUserExtractionPrompt(description) }],
          },
        ],
        generationConfig,
      }),
      signal: controller.signal,
    });

    const rawPayload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const classified = classifyGeminiHttpError(response.status, rawPayload);
      return {
        ok: false,
        code: classified.code,
        status: classified.httpStatus,
        message: classified.message,
      };
    }

    const outputText = extractTextFromGeminiPayload(rawPayload);
    if (!outputText) {
      return {
        ok: false,
        code: "invalid_response",
        status: 502,
        message:
          "We couldn't extract this workload from Gemini's response. Please try again or use manual entry.",
      };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(outputText);
    } catch {
      return {
        ok: false,
        code: "invalid_response",
        status: 502,
        message:
          "We couldn't extract this workload. Please try again or use manual entry.",
      };
    }

    const validated = aiExtractionResponseSchema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        ok: false,
        code: "invalid_response",
        status: 502,
        message:
          "We couldn't extract this workload into a valid structure. Please try again or use manual entry.",
      };
    }

    return {
      ok: true,
      providerId: "gemini",
      provider: GEMINI_PROVIDER_NAME,
      model,
      data: validated.data,
    };
  } catch (error) {
    const isAbort =
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError");

    if (isAbort) {
      return {
        ok: false,
        code: "timeout",
        status: 504,
        message:
          "The Gemini extraction request timed out. Please try again or use manual entry.",
      };
    }

    return {
      ok: false,
      code: "network_error",
      status: 502,
      message:
        "Could not reach the Gemini API over the network. Please try again or use manual entry.",
    };
  } finally {
    clearTimeout(timer);
  }
}
