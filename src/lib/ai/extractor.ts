import { MAX_DESCRIPTION_LENGTH } from "../../schemas/workloadExtraction";
import {
  calculateMaxExtractionCostMicrodollars,
  DAILY_AI_SPEND_CAP_MICRODOLLARS,
} from "../security/aiBudget";
import { isSupabaseConfigured } from "../supabase/server";
import {
  extractWorkloadsWithGemini,
  GEMINI_PRIVACY_TARGET,
  GEMINI_PROVIDER_NAME,
  getConfiguredGeminiModel,
} from "./geminiExtractor";
import {
  AI_PROVIDER_NAME,
  extractWorkloadsWithOpenAI,
  getConfiguredExtractionModel,
} from "./openaiExtractor";
import type {
  AiExtractorProviderId,
  ExtractionCallResult,
  ExtractOptions,
} from "./types";

export interface AiProviderStatus {
  configured: boolean;
  publicAiEnabled: boolean;
  keyConfigured: boolean;
  budgetProtectionConfigured: boolean;
  costCeilingKnown: boolean;
  dailySpendCapUsd: number;
  disabledReason: string | null;
  providerId: AiExtractorProviderId;
  provider: string;
  privacyTarget: string;
  isFreeTier: boolean;
  model: string;
  maxDescriptionLength: number;
}

export function isPublicAiExtractionEnabled(override?: boolean): boolean {
  if (override !== undefined) return override;
  return process.env.ENABLE_PUBLIC_AI_EXTRACTION?.trim() === "true";
}

export function isDurableGuardReady(): boolean {
  if (isSupabaseConfigured()) return true;
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_DEV_IN_MEMORY_LIMITS === "true"
  );
}

export function getResolvedModelForProvider(
  providerId: AiExtractorProviderId,
  overrideModel?: string
): string {
  const trimmed = overrideModel?.trim();
  if (trimmed) return trimmed;
  return providerId === "openai"
    ? getConfiguredExtractionModel()
    : getConfiguredGeminiModel();
}

export function hasAiProviderKey(
  providerId: AiExtractorProviderId,
  overrideApiKey?: string
): boolean {
  if (overrideApiKey !== undefined) {
    return Boolean(overrideApiKey.trim());
  }
  return providerId === "openai"
    ? Boolean(process.env.OPENAI_API_KEY?.trim())
    : Boolean(process.env.GEMINI_API_KEY?.trim());
}

/**
 * Selects the active server-side AI extraction provider.
 * Defaults to Google Gemini (free-tier Flash model) unless AI_EXTRACTION_PROVIDER=openai.
 */
export function getActiveAiProvider(): AiExtractorProviderId {
  const configured = process.env.AI_EXTRACTION_PROVIDER?.trim().toLowerCase();
  if (configured === "openai") return "openai";
  return "gemini";
}

export function getAiProviderStatus(
  overrideProvider?: AiExtractorProviderId
): AiProviderStatus {
  const providerId = overrideProvider ?? getActiveAiProvider();
  const isOpenAi = providerId === "openai";
  const model = getResolvedModelForProvider(providerId);
  const publicAiEnabled = isPublicAiExtractionEnabled();
  const keyConfigured = hasAiProviderKey(providerId);
  const budgetProtectionConfigured = isDurableGuardReady();
  const costCeilingKnown =
    calculateMaxExtractionCostMicrodollars(providerId, model) !== null;
  const configured =
    publicAiEnabled &&
    keyConfigured &&
    budgetProtectionConfigured &&
    costCeilingKnown;

  let disabledReason: string | null = null;
  if (!publicAiEnabled) {
    disabledReason =
      "Public AI extraction is disabled by default until key isolation, provider-side billing limits, and live model token limits are verified (set ENABLE_PUBLIC_AI_EXTRACTION=true after verifying).";
  } else if (!keyConfigured) {
    disabledReason = `AI extraction is unavailable because ${
      isOpenAi ? "OPENAI_API_KEY" : "GEMINI_API_KEY"
    } is not configured on the server.`;
  } else if (!costCeilingKnown) {
    disabledReason = `AI extraction is disabled because model "${model}" does not have a verified cost ceiling for the daily spend cap.`;
  } else if (!budgetProtectionConfigured) {
    disabledReason =
      "AI extraction is disabled by default until durable spend-cap and rate-limit storage (Supabase) is configured on the server.";
  }

  return {
    configured,
    publicAiEnabled,
    keyConfigured,
    budgetProtectionConfigured,
    costCeilingKnown,
    dailySpendCapUsd: DAILY_AI_SPEND_CAP_MICRODOLLARS / 1_000_000,
    disabledReason,
    providerId,
    provider: isOpenAi ? AI_PROVIDER_NAME : GEMINI_PROVIDER_NAME,
    privacyTarget: isOpenAi ? "OpenAI" : GEMINI_PRIVACY_TARGET,
    isFreeTier: !isOpenAi,
    model,
    maxDescriptionLength: MAX_DESCRIPTION_LENGTH,
  };
}

export async function extractWorkloadsWithProvider(
  description: string,
  options: ExtractOptions = {}
): Promise<ExtractionCallResult> {
  const providerId = options.provider ?? getActiveAiProvider();
  if (providerId === "openai") {
    return extractWorkloadsWithOpenAI(description, options);
  }
  return extractWorkloadsWithGemini(description, options);
}
