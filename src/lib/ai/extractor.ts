import { MAX_DESCRIPTION_LENGTH } from "../../schemas/workloadExtraction";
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
  providerId: AiExtractorProviderId;
  provider: string;
  privacyTarget: string;
  isFreeTier: boolean;
  model: string;
  maxDescriptionLength: number;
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

  if (providerId === "openai") {
    return {
      configured: Boolean(process.env.OPENAI_API_KEY?.trim()),
      providerId: "openai",
      provider: AI_PROVIDER_NAME,
      privacyTarget: "OpenAI",
      isFreeTier: false,
      model: getConfiguredExtractionModel(),
      maxDescriptionLength: MAX_DESCRIPTION_LENGTH,
    };
  }

  return {
    configured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    providerId: "gemini",
    provider: GEMINI_PROVIDER_NAME,
    privacyTarget: GEMINI_PRIVACY_TARGET,
    isFreeTier: true,
    model: getConfiguredGeminiModel(),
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
