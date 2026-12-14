import type { ModelTiers } from "../types/model";

/**
 * Task-specific quality tier placements combining verified official provider
 * documentation / model capabilities with explicit engineering judgments.
 * Any task tier without a verified direct task benchmark is explicitly labeled
 * as engineering judgment and must not be treated as benchmark proof.
 */
export const modelTiers: ModelTiers[] = [
  {
    provider: "openai",
    modelId: "gpt-5.4",
    tiers: {
      chat: "frontier",
      classification: "frontier",
      summarization: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier",
    },
    evidenceStatus: "benchmark_cited",
    evidenceNote:
      "code_generation & agentic backed by OpenAI GPT-5.4 docs (57.7% SWE-bench Pro, native computer/tool use); chat/classification/summarization/rag_qa at frontier reflect flagship model positioning + engineering judgment (unsupported by task-specific eval links).",
    sourceUrls: ["https://developers.openai.com/api/docs/models/gpt-5.4"],
  },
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
    evidenceStatus: "provider_positioned",
    evidenceNote:
      "OpenAI GPT-4o model docs confirm prior-generation general capability relative to GPT-5.4; assigning uniform strong across all 6 tasks is engineering judgment (no per-task public benchmark table linked).",
    sourceUrls: ["https://developers.openai.com/api/docs/models/gpt-4o"],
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
    evidenceStatus: "provider_positioned",
    evidenceNote:
      "OpenAI GPT-4o mini docs describe fast, low-cost structured output & classification tasks; setting classification=strong and economy elsewhere is engineering judgment.",
    sourceUrls: ["https://developers.openai.com/api/docs/models/gpt-4o-mini"],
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
    evidenceStatus: "provider_positioned",
    evidenceNote:
      "Anthropic positions Opus 5.5 as its flagship long-running coding & knowledge model (secondary summaries report 89.9% SWE-bench Pro / 66.4% Terminal-Bench 4.0, unverified via direct benchmark-page HTTP load); per-task tiering across all 6 tasks reflects engineering judgment.",
    sourceUrls: ["https://platform.claude.com/docs/en/about-claude/pricing"],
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
    evidenceStatus: "provider_positioned",
    evidenceNote:
      "Anthropic positions Sonnet 5.5 as mid-tier speed/intelligence balance (secondary summaries report 70.6% Terminal-Bench 4.0, unverified via direct benchmark-page HTTP load); uniform strong across tasks is engineering judgment.",
    sourceUrls: ["https://platform.claude.com/docs/en/about-claude/pricing"],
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
    evidenceStatus: "provider_positioned",
    evidenceNote:
      "Anthropic positions Haiku 5.5 for high-volume structured extraction & routing; classification=strong vs. economy elsewhere is engineering judgment (unsupported by per-task public benchmark table).",
    sourceUrls: ["https://platform.claude.com/docs/en/about-claude/pricing"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Pricing page documents 1M/64K context & Pro positioning only (not per-task accuracy benchmarks); secondary summaries note ~80.6% SWE-bench & SciCode, but task-by-task frontier placements remain engineering judgment.",
    sourceUrls: ["https://ai.google.dev/gemini-api/docs/pricing"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Pricing page documents 1M/64K context & Flash positioning (not task benchmarks; secondary LMArena ~1498 Elo summary unverified via direct HTTP load); splitting code_generation/agentic as economy vs. strong elsewhere is engineering judgment.",
    sourceUrls: ["https://ai.google.dev/gemini-api/docs/pricing"],
  },
  {
    provider: "google",
    modelId: "gemini-3.5-flash-lite",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by verified task benchmarks (pricing page covers pricing only); classification=strong and economy elsewhere are provisional engineering judgment.",
    sourceUrls: ["https://ai.google.dev/gemini-api/docs/pricing"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Pricing docs verify Large 4 specs only (secondary summaries note ~48% Artificial Analysis Coding Agent Index, unverified via direct HTTP load); placing all 6 tasks at strong is provisional engineering judgment.",
    sourceUrls: ["https://docs.mistral.ai/inference/pricing"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by verified task benchmarks (pricing docs only); classification=strong and economy elsewhere are provisional engineering judgment.",
    sourceUrls: ["https://docs.mistral.ai/inference/pricing"],
  },
  {
    provider: "mistral",
    modelId: "ministral-3b-latest",
    tiers: {
      chat: "economy",
      classification: "economy",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by verified task benchmarks (Mistral docs verify 256K context & pricing only for Ministral 3 3B); conservatively placed at economy across all 6 tasks as provisional engineering judgment.",
    sourceUrls: [
      "https://docs.mistral.ai/models/ministral-3-3b-25-12",
      "https://docs.mistral.ai/inference/pricing",
    ],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Pricing docs verify API rates only (secondary summaries report 80.6% SWE-bench Verified / 93.5% LiveCodeBench, unverified directly); holding strong across all tasks reflects conservative engineering judgment.",
    sourceUrls: ["https://api-docs.deepseek.com/quick_start/pricing/"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by verified direct benchmark links in this audit (pricing page covers rates only); task-specific splits are provisional engineering judgment.",
    sourceUrls: ["https://api-docs.deepseek.com/quick_start/pricing/"],
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    tiers: {
      chat: "strong",
      classification: "strong",
      summarization: "strong",
      code_generation: "economy",
      rag_qa: "strong",
      agentic: "economy",
    },
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by task benchmarks (Groq docs verify 131K context/speed/self-serve pricing only); task placements reflect provisional engineering judgment for 120B open-weight models.",
    sourceUrls: ["https://console.groq.com/docs/models"],
  },
  {
    provider: "groq",
    modelId: "openai/gpt-oss-20b",
    tiers: {
      chat: "economy",
      classification: "strong",
      summarization: "economy",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy",
    },
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Unsupported by task benchmarks (Groq docs verify specs/pricing only); task placements are provisional engineering judgment for compact 20B open-weight models.",
    sourceUrls: ["https://console.groq.com/docs/models"],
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
    evidenceStatus: "engineering_judgment",
    evidenceNote:
      "Legacy/Enterprise Groq model retained for compatibility; task tiers reflect provisional engineering judgment (Groq pricing moved to Contact Sales).",
    sourceUrls: ["https://console.groq.com/docs/models"],
  },
];
