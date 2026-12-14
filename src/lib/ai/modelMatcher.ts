import { providers } from "../../data/providers";
import { findModelPricing } from "../../data/pricing";

export type ModelMatchStatus =
  | "exact"
  | "ambiguous"
  | "unpriced"
  | "unsupported"
  | "missing";

export interface ModelCandidateOption {
  provider: string;
  modelId: string;
  displayName: string;
  priced: boolean;
}

export interface ModelMatchResult {
  status: ModelMatchStatus;
  provider: string | null;
  model: string | null;
  candidates: ModelCandidateOption[];
  rawProviderText: string | null;
  rawModelText: string | null;
  warning: string | null;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[_\s/]+/g, "-")
    .replace(/\.+/g, ".")
    .replace(/-+/g, "-");
}

function toOption(providerId: string, modelId: string): ModelCandidateOption {
  const provider = providers.find((p) => p.id === providerId);
  const model = provider?.models.find((m) => m.id === modelId);
  return {
    provider: providerId,
    modelId,
    displayName: model?.name ?? modelId,
    priced: Boolean(findModelPricing(providerId, modelId)),
  };
}

const providerAliases: Record<string, string> = {
  openai: "openai",
  "open-ai": "openai",
  anthropic: "anthropic",
  claude: "anthropic",
  google: "google",
  "google-gemini": "google",
  gemini: "google",
  mistral: "mistral",
  "mistral-ai": "mistral",
  deepseek: "deepseek",
  "deep-seek": "deepseek",
  groq: "groq",
};

const exactModelAliases: Record<string, { provider: string; modelId: string }> = {
  "gpt-5.4": { provider: "openai", modelId: "gpt-5.4" },
  gpt54: { provider: "openai", modelId: "gpt-5.4" },
  "openai-gpt-5.4": { provider: "openai", modelId: "gpt-5.4" },
  "gpt-4o": { provider: "openai", modelId: "GPT-4o" },
  "openai-gpt-4o": { provider: "openai", modelId: "GPT-4o" },
  gpt4o: { provider: "openai", modelId: "GPT-4o" },
  "gpt-4o-mini": { provider: "openai", modelId: "GPT-4o mini" },
  "gpt4o-mini": { provider: "openai", modelId: "GPT-4o mini" },
  "claude-opus-5-5": { provider: "anthropic", modelId: "claude-opus-5-5" },
  "claude-opus-5.5": { provider: "anthropic", modelId: "claude-opus-5-5" },
  "claude-sonnet-5-5": { provider: "anthropic", modelId: "claude-sonnet-5-5" },
  "claude-sonnet-5.5": { provider: "anthropic", modelId: "claude-sonnet-5-5" },
  "claude-haiku-5-5": { provider: "anthropic", modelId: "claude-haiku-5-5" },
  "claude-haiku-5.5": { provider: "anthropic", modelId: "claude-haiku-5-5" },
  "gemini-3.1-pro-preview": {
    provider: "google",
    modelId: "gemini-3.1-pro-preview",
  },
  "gemini-3.1-pro": {
    provider: "google",
    modelId: "gemini-3.1-pro-preview",
  },
  "gemini-3.8-flash": { provider: "google", modelId: "gemini-3.8-flash" },
  "gemini-3.5-flash-lite": {
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
  },
  "gemini-3.5-flash": {
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
  },
  "mistral-large-latest": {
    provider: "mistral",
    modelId: "mistral-large-latest",
  },
  "mistral-large-4": {
    provider: "mistral",
    modelId: "mistral-large-latest",
  },
  "mistral-small-latest": {
    provider: "mistral",
    modelId: "mistral-small-latest",
  },
  "mistral-small-4": {
    provider: "mistral",
    modelId: "mistral-small-latest",
  },
  "ministral-3b-latest": {
    provider: "mistral",
    modelId: "ministral-3b-latest",
  },
  "ministral-3-3b-25-12": {
    provider: "mistral",
    modelId: "ministral-3b-latest",
  },
  "ministral-3b-2512": {
    provider: "mistral",
    modelId: "ministral-3b-latest",
  },
  "ministral-3-3b": {
    provider: "mistral",
    modelId: "ministral-3b-latest",
  },
  "deepseek-v4-pro": { provider: "deepseek", modelId: "deepseek-v4-pro" },
  "deepseek-v4.pro": { provider: "deepseek", modelId: "deepseek-v4-pro" },
  "deepseek-flash": { provider: "deepseek", modelId: "deepseek-flash" },
  "deepseek-v4.1-flash": { provider: "deepseek", modelId: "deepseek-flash" },
  "deepseek-v4-flash": { provider: "deepseek", modelId: "deepseek-flash" },
  "openai-gpt-oss-120b": {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
  },
  "gpt-oss-120b": {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
  },
  "openai-gpt-oss-20b": {
    provider: "groq",
    modelId: "openai/gpt-oss-20b",
  },
  "gpt-oss-20b": {
    provider: "groq",
    modelId: "openai/gpt-oss-20b",
  },
  "llama-3.3-70b-versatile": {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
  },
  "llama-3.3-70b": {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
  },
  "llama-3.1-8b-instant": {
    provider: "groq",
    modelId: "llama-3.1-8b-instant",
  },
  "llama-3.1-8b": {
    provider: "groq",
    modelId: "llama-3.1-8b-instant",
  },
};

const ambiguousModelFamilies: Record<
  string,
  { provider: string; modelIds: string[]; reason: string }
> = {
  "claude-opus": {
    provider: "anthropic",
    modelIds: ["claude-opus-5-5"],
    reason:
      '"Claude Opus" does not specify an exact version. Confirm whether you use claude-opus-5-5 or select another model.',
  },
  "claude-sonnet": {
    provider: "anthropic",
    modelIds: ["claude-sonnet-5-5"],
    reason:
      '"Claude Sonnet" does not specify an exact version. Confirm whether you use claude-sonnet-5-5 or select another model.',
  },
  "claude-haiku": {
    provider: "anthropic",
    modelIds: ["claude-haiku-5-5"],
    reason:
      '"Claude Haiku" does not specify an exact version. Confirm whether you use claude-haiku-5-5 or select another model.',
  },
  claude: {
    provider: "anthropic",
    modelIds: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
    reason: "Multiple Claude models exist; choose the exact model you run.",
  },
  "gemini-pro": {
    provider: "google",
    modelIds: ["gemini-3.1-pro-preview"],
    reason:
      '"Gemini Pro" does not specify an exact version. Confirm whether you use gemini-3.1-pro-preview or select another model.',
  },
  "gemini-flash": {
    provider: "google",
    modelIds: ["gemini-3.8-flash", "gemini-3.5-flash-lite"],
    reason:
      '"Gemini Flash" does not specify an exact version. Confirm whether you use gemini-3.8-flash or gemini-3.5-flash-lite.',
  },
  gemini: {
    provider: "google",
    modelIds: [
      "gemini-3.1-pro-preview",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ],
    reason: "Multiple Gemini models exist; choose the exact model you run.",
  },
  "mistral-large": {
    provider: "mistral",
    modelIds: ["mistral-large-latest"],
    reason:
      '"Mistral Large" does not specify an exact version. Confirm whether you use mistral-large-latest or select another model.',
  },
  "mistral-small": {
    provider: "mistral",
    modelIds: ["mistral-small-latest"],
    reason:
      '"Mistral Small" does not specify an exact version. Confirm whether you use mistral-small-latest or select another model.',
  },
  ministral: {
    provider: "mistral",
    modelIds: ["ministral-3b-latest"],
    reason:
      '"Ministral" spans 3B, 8B, and 14B variants; confirm whether you use ministral-3b-latest or select another model.',
  },
  "ministral-3": {
    provider: "mistral",
    modelIds: ["ministral-3b-latest"],
    reason:
      '"Ministral 3" spans 3B, 8B, and 14B variants; confirm whether you use ministral-3b-latest or select another model.',
  },
  gpt: {
    provider: "openai",
    modelIds: ["gpt-5.4", "GPT-4o", "GPT-4o mini"],
    reason: "Multiple OpenAI GPT models exist; choose the exact model you run.",
  },
  deepseek: {
    provider: "deepseek",
    modelIds: ["deepseek-v4-pro", "deepseek-flash"],
    reason: "Multiple DeepSeek models exist; choose the exact model you run.",
  },
  "gpt-oss": {
    provider: "groq",
    modelIds: ["openai/gpt-oss-120b", "openai/gpt-oss-20b"],
    reason: "Multiple GPT-OSS sizes exist on Groq; choose 120B or 20B.",
  },
  llama: {
    provider: "groq",
    modelIds: ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
    reason: "Multiple Llama models exist on Groq; choose the exact model you run.",
  },
};

export function resolveProviderText(raw: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const key = normalize(raw);
  if (providerAliases[key]) return providerAliases[key];
  const byName = providers.find(
    (p) => normalize(p.name) === key || normalize(p.id) === key
  );
  return byName?.id ?? null;
}

/**
 * Resolves extracted provider and model strings against the centralized catalog.
 * Never silently replaces ambiguous or unsupported models.
 */
export function matchProviderAndModel(
  providerText: string | null,
  modelText: string | null
): ModelMatchResult {
  const rawProviderText = providerText?.trim() || null;
  const rawModelText = modelText?.trim() || null;
  const resolvedProvider = resolveProviderText(rawProviderText);

  if (!rawModelText) {
    if (resolvedProvider) {
      const provider = providers.find((p) => p.id === resolvedProvider)!;
      return {
        status: "ambiguous",
        provider: resolvedProvider,
        model: null,
        candidates: provider.models.map((m) => toOption(resolvedProvider, m.id)),
        rawProviderText,
        rawModelText,
        warning: `Provider "${provider.name}" was identified, but no specific model was stated. Choose a model below.`,
      };
    }

    return {
      status: "missing",
      provider: null,
      model: null,
      candidates: [],
      rawProviderText,
      rawModelText,
      warning: "No provider or model was specified; choose them before adding.",
    };
  }

  const modelKey = normalize(rawModelText);

  // 1. Check direct exact ID / name match in centralized providers registry.
  for (const provider of providers) {
    for (const model of provider.models) {
      if (
        normalize(model.id) === modelKey ||
        normalize(model.name) === modelKey
      ) {
        if (resolvedProvider && resolvedProvider !== provider.id) {
          return {
            status: "ambiguous",
            provider: resolvedProvider,
            model: null,
            candidates: [
              toOption(provider.id, model.id),
              ...(providers
                .find((p) => p.id === resolvedProvider)
                ?.models.map((m) => toOption(resolvedProvider, m.id)) ?? []),
            ],
            rawProviderText,
            rawModelText,
            warning: `Stated provider "${rawProviderText}" conflicts with model "${model.id}" (${provider.name}). Confirm the correct provider and model.`,
          };
        }

        const priced = Boolean(findModelPricing(provider.id, model.id));
        return {
          status: priced ? "exact" : "unpriced",
          provider: provider.id,
          model: model.id,
          candidates: [toOption(provider.id, model.id)],
          rawProviderText,
          rawModelText,
          warning: priced
            ? null
            : `Model "${model.id}" is recognized under ${provider.name}, but verified pricing is unavailable so it will be excluded from cost totals.`,
        };
      }
    }
  }

  // 2. Check exact curated alias map.
  const exactAlias = exactModelAliases[modelKey];
  if (exactAlias) {
    if (resolvedProvider && resolvedProvider !== exactAlias.provider) {
      return {
        status: "ambiguous",
        provider: resolvedProvider,
        model: null,
        candidates: [
          toOption(exactAlias.provider, exactAlias.modelId),
          ...(providers
            .find((p) => p.id === resolvedProvider)
            ?.models.map((m) => toOption(resolvedProvider, m.id)) ?? []),
        ],
        rawProviderText,
        rawModelText,
        warning: `Stated provider "${rawProviderText}" conflicts with "${exactAlias.modelId}". Confirm the correct provider and model.`,
      };
    }

    const priced = Boolean(
      findModelPricing(exactAlias.provider, exactAlias.modelId)
    );
    return {
      status: priced ? "exact" : "unpriced",
      provider: exactAlias.provider,
      model: exactAlias.modelId,
      candidates: [toOption(exactAlias.provider, exactAlias.modelId)],
      rawProviderText,
      rawModelText,
      warning: priced
        ? null
        : `Model "${exactAlias.modelId}" is recognized, but verified pricing is unavailable so it will be excluded from cost totals.`,
    };
  }

  // 3. Check ambiguous family names (e.g. "Claude Sonnet", "Gemini Flash").
  const family = ambiguousModelFamilies[modelKey];
  if (family) {
    if (resolvedProvider && resolvedProvider !== family.provider) {
      return {
        status: "ambiguous",
        provider: resolvedProvider,
        model: null,
        candidates:
          providers
            .find((p) => p.id === resolvedProvider)
            ?.models.map((m) => toOption(resolvedProvider, m.id)) ?? [],
        rawProviderText,
        rawModelText,
        warning: `Stated provider "${rawProviderText}" does not match "${rawModelText}". Select the exact provider and model.`,
      };
    }

    return {
      status: "ambiguous",
      provider: family.provider,
      model: null,
      candidates: family.modelIds.map((id) => toOption(family.provider, id)),
      rawProviderText,
      rawModelText,
      warning: family.reason,
    };
  }

  // 4. Unsupported or unrecognized model — preserve user text and warn, never silently substitute.
  const fallbackCandidates = resolvedProvider
    ? providers
        .find((p) => p.id === resolvedProvider)
        ?.models.map((m) => toOption(resolvedProvider, m.id)) ?? []
    : [];

  return {
    status: "unsupported",
    provider: resolvedProvider,
    model: null,
    candidates: fallbackCandidates,
    rawProviderText,
    rawModelText,
    warning: `Model "${rawModelText}" is not in Meterline's supported catalog or has no verified pricing. Select a supported model below or keep it noted manually; no price will be invented.`,
  };
}
