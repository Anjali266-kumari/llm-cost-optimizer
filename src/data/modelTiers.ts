import type { ModelTiers } from "../types/model";

/**
 * Provisional task-specific quality tier placements.
 * These are engineering product judgments for estimation, NOT verified
 * benchmark results or guarantees of task suitability.
 */
export const modelTiers: ModelTiers[] = [
  {
    provider: "openai",
    modelId: "GPT-4o",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "strong",
      rag_qa: "strong",
      agentic: "strong",
    },
  },
  {
    provider: "openai",
    modelId: "GPT-4o mini",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
  },
  {
    provider: "anthropic",
    modelId: "claude-opus-5-5",
    tiers: {
      chat: "frontier",
      classification: "frontier",
      summarization: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier",
    },
  },
  {
    provider: "anthropic",
    modelId: "claude-sonnet-5-5",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "strong",
      rag_qa: "strong",
      agentic: "strong",
    },
  },
  {
    provider: "anthropic",
    modelId: "claude-haiku-5-5",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
  },
  {
    provider: "google",
    modelId: "gemini-3.1-pro-preview",
    tiers: {
      chat: "frontier",
      classification: "frontier",
      summarization: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier",
    },
  },
  {
    provider: "google",
    modelId: "gemini-3.8-flash",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "economy",
      rag_qa: "strong",
      agentic: "economy",
    },
  },
  {
    provider: "mistral",
    modelId: "mistral-large-latest",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "strong",
      rag_qa: "strong",
      agentic: "strong",
    },
  },
  {
    provider: "mistral",
    modelId: "mistral-small-latest",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
  },
  {
    provider: "deepseek",
    modelId: "deepseek-v4-pro",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "strong",
      rag_qa: "strong",
      agentic: "strong",
    },
  },
  {
    provider: "deepseek",
    modelId: "deepseek-flash",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
  },
  {
    provider: "groq",
    modelId: "llama-3.3-70b-versatile",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
  },
];
