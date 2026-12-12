import type { AiExtractionResponse } from "../../schemas/workloadExtraction";

export type AiExtractorProviderId = "gemini" | "openai";

export type ExtractionErrorCode =
  | "not_configured"
  | "invalid_key"
  | "unavailable_model"
  | "rate_limited"
  | "timeout"
  | "network_error"
  | "provider_error"
  | "invalid_response";

export type ExtractionCallResult =
  | {
      ok: true;
      providerId: AiExtractorProviderId;
      provider: string;
      model: string;
      data: AiExtractionResponse;
    }
  | {
      ok: false;
      code: ExtractionErrorCode;
      status: number;
      message: string;
    };

export interface ExtractOptions {
  provider?: AiExtractorProviderId;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}
