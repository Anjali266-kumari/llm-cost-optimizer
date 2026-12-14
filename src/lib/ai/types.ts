import type { AiExtractionResponse } from "../../schemas/workloadExtraction";
import type { BudgetOptions } from "../security/aiBudget";
import type { RateLimitOptions } from "../security/rateLimit";

export type AiExtractorProviderId = "gemini" | "openai";

export type ExtractionErrorCode =
  | "not_configured"
  | "ai_disabled"
  | "invalid_key"
  | "unavailable_model"
  | "rate_limited"
  | "billing_limit"
  | "daily_budget_exhausted"
  | "budget_unavailable"
  | "rate_limit_unavailable"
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
  routeDeadlineMs?: number;
  fetchFn?: typeof fetch;
  publicAiEnabled?: boolean;
  rateLimitOptions?: RateLimitOptions;
  budgetOptions?: BudgetOptions;
}
