import type { Provider } from "../types/model";

interface ProviderSeed {
  id: string;
  name: string;
  models: Array<{ id: string; name: string }>;
}

const config: ProviderSeed[] = [
  {
    id: "openai",
    name: "OpenAI",
    models: [
      { id: "gpt-5.4", name: "GPT-5.4 (gpt-5.4)" },
      { id: "GPT-4o", name: "GPT-4o" },
      { id: "GPT-4o mini", name: "GPT-4o mini" },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    models: [
      { id: "claude-opus-5-5", name: "Claude Opus 5.5 (claude-opus-5-5)" },
      { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5 (claude-sonnet-5-5)" },
      { id: "claude-haiku-5-5", name: "Claude Haiku 5.5 (claude-haiku-5-5)" },
    ],
  },
  {
    id: "google",
    name: "Google Gemini",
    models: [
      {
        id: "gemini-3.1-pro-preview",
        name: "Gemini 3.1 Pro Preview (gemini-3.1-pro-preview)",
      },
      { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash (gemini-3.8-flash)" },
      {
        id: "gemini-3.5-flash-lite",
        name: "Gemini 3.5 Flash-Lite (gemini-3.5-flash-lite)",
      },
    ],
  },
  {
    id: "mistral",
    name: "Mistral",
    models: [
      { id: "mistral-large-latest", name: "Mistral Large 4 (mistral-large-latest)" },
      { id: "mistral-small-latest", name: "Mistral Small 4 (mistral-small-latest)" },
      { id: "ministral-3b-latest", name: "Ministral 3 3B (ministral-3b-latest)" },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    models: [
      { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro (deepseek-v4-pro)" },
      { id: "deepseek-flash", name: "DeepSeek V4.1 Flash (deepseek-flash)" },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    models: [
      {
        id: "openai/gpt-oss-120b",
        name: "GPT-OSS 120B (openai/gpt-oss-120b)",
      },
      {
        id: "openai/gpt-oss-20b",
        name: "GPT-OSS 20B (openai/gpt-oss-20b)",
      },
      {
        id: "llama-3.3-70b-versatile",
        name: "Llama 3.3 70B Versatile — Enterprise / Contact Sales (llama-3.3-70b-versatile)",
      },
      {
        id: "llama-3.1-8b-instant",
        name: "Llama 3.1 8B Instant — Enterprise / Contact Sales (llama-3.1-8b-instant)",
      },
    ],
  },
];

export const providers: Provider[] = config.map((provider) => ({
  id: provider.id,
  name: provider.name,
  models: provider.models.map((model) => ({
    id: model.id,
    name: model.name,
    provider: provider.id,
  })),
}));

export function getProviderName(providerId: string): string {
  return providers.find((provider) => provider.id === providerId)?.name ?? providerId;
}

export function getModelDisplayName(providerId: string, modelId: string): string {
  const provider = providers.find((item) => item.id === providerId);
  return provider?.models.find((model) => model.id === modelId)?.name ?? modelId;
}

export function isKnownProviderModel(providerId: string, modelId: string): boolean {
  const provider = providers.find((item) => item.id === providerId);
  return Boolean(provider?.models.some((model) => model.id === modelId));
}
