import { aiExtractionResponseSchema } from "../../schemas/workloadExtraction";
import {
  buildUserExtractionPrompt,
  extractionJsonSchema,
  WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
} from "./extractPrompt";
import type { ExtractionCallResult, ExtractOptions } from "./types";

export const AI_PROVIDER_NAME = "OpenAI";
export const DEFAULT_EXTRACTION_MODEL = "gpt-4o-mini";
export const AI_TIMEOUT_MS = 15_000;
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

export function getConfiguredExtractionModel(): string {
  const configured = process.env.OPENAI_EXTRACTION_MODEL?.trim();
  return configured || DEFAULT_EXTRACTION_MODEL;
}

function extractOutputTextFromResponsesPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;

  if (typeof record.output_text === "string" && record.output_text.trim()) {
    return record.output_text;
  }

  if (!Array.isArray(record.output)) return null;

  const chunks: string[] = [];
  for (const item of record.output) {
    if (!item || typeof item !== "object") continue;
    const msg = item as Record<string, unknown>;
    if (msg.type !== "message" || !Array.isArray(msg.content)) continue;

    for (const part of msg.content) {
      if (!part || typeof part !== "object") continue;
      const contentPart = part as Record<string, unknown>;
      if (contentPart.type === "refusal") {
        return null;
      }
      if (
        contentPart.type === "output_text" &&
        typeof contentPart.text === "string"
      ) {
        chunks.push(contentPart.text);
      }
    }
  }

  return chunks.length > 0 ? chunks.join("") : null;
}

/**
 * Calls OpenAI Responses API server-side with strict JSON Schema output.
 * Does not log user descriptions, raw provider responses, or API keys.
 */
export async function extractWorkloadsWithOpenAI(
  description: string,
  options: ExtractOptions = {}
): Promise<ExtractionCallResult> {
  const apiKey = options.apiKey ?? process.env.OPENAI_API_KEY?.trim();
  const model = options.model ?? getConfiguredExtractionModel();
  const timeoutMs = options.timeoutMs ?? AI_TIMEOUT_MS;
  const fetchFn = options.fetchFn ?? fetch;

  if (!apiKey) {
    return {
      ok: false,
      code: "not_configured",
      status: 503,
      message:
        "AI extraction is unavailable because OPENAI_API_KEY is not configured on the server. Use manual entry below.",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_output_tokens: 1500,
        input: [
          {
            role: "system",
            content: WORKLOAD_EXTRACTION_SYSTEM_PROMPT,
          },
          {
            role: "user",
            content: buildUserExtractionPrompt(description),
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "workload_extraction",
            strict: true,
            schema: extractionJsonSchema,
          },
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 429) {
        return {
          ok: false,
          code: "rate_limited",
          status: 429,
          message:
            "OpenAI rate limit or quota was reached. Please try again later or use manual entry.",
        };
      }

      return {
        ok: false,
        code: "provider_error",
        status: 502,
        message:
          "We couldn't extract this workload right now. Please try again or use manual entry.",
      };
    }

    const rawPayload: unknown = await response.json().catch(() => null);
    const outputText = extractOutputTextFromResponsesPayload(rawPayload);
    if (!outputText) {
      return {
        ok: false,
        code: "invalid_response",
        status: 502,
        message:
          "We couldn't extract this workload. Please try again or use manual entry.",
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
      providerId: "openai",
      provider: AI_PROVIDER_NAME,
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
          "The AI extraction request timed out. Please try again or use manual entry.",
      };
    }

    return {
      ok: false,
      code: "provider_error",
      status: 502,
      message:
        "We couldn't reach the AI extraction service. Please try again or use manual entry.",
    };
  } finally {
    clearTimeout(timer);
  }
}
