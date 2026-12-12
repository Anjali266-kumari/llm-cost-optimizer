# Architecture

## Overview

Meterline separates workload intake (manual entry and optional Day 3 server-side AI extraction) from a pure, deterministic TypeScript cost and optimization engine (`src/lib/cost-engine` and `src/lib/recommendations`).

## Day 3 Natural-Language Intake Pipeline

```text
Plain-English description
  -> POST /api/parse-workload (Zod input validation, 4,000-char cap, 25s timeout)
  -> Server-side structured extraction:
       - Default: Google Gemini REST API (`gemini-3.8-flash`, `responseMimeType` + `responseSchema`, `thinkingLevel: "LOW"` / `thinkingBudget: 0`)
       - Optional: OpenAI Responses API (`gpt-4o-mini`, `json_schema` `strict: true`)
  -> Extraction schema validation (aiExtractionResponseSchema)
  -> Provider/model alias matching (src/lib/ai/modelMatcher.ts)
  -> Interactive user review & confirmation UI (src/components/NaturalLanguageIntake.tsx)
  -> Canonical Workload[] validation (src/schemas/workload.ts)
  -> Existing WorkloadList drafts + localStorage
  -> Day 2 deterministic cost engine (optimizeAllWorkloads)
```

Key guardrails:
- `GEMINI_API_KEY` and `OPENAI_API_KEY` stay strictly server-side (`process.env`) and are never exposed via `NEXT_PUBLIC_*` variables, URL query strings, or client bundles.
- Vague quantifiers (e.g., *"most requests"*, *"some overnight"*) remain `null` / missing in `extractedWorkloadCandidateSchema` rather than being fabricated into numeric percentages.
- Ambiguous model names (e.g., `"Claude Sonnet"`, `"Gemini Flash"`) and unsupported models (`"GPT-3.5 Turbo"`) are never silently substituted; the user selects or confirms an exact model during review.
- Confirmed candidates are appended to `WorkloadList` only after passing `workloadSchema` and explicit review of any `inferredFields`.

## Form -> Validated `Workload[]`

1. Users enter values into `WorkloadCard` drafts (`Draft` in `src/components/WorkloadList.tsx`) or confirm reviewed AI-extracted candidates.
2. Each draft is validated against the shared Zod schema (`workloadSchema` in `src/schemas/workload.ts`).
3. Validated `Workload[]` records and incomplete `Draft[]` records are persisted separately via `src/lib/storage.ts` (`meterline-workloads-v1` and `meterline-workloads-v1-drafts`), with `typeof window !== "undefined"` guards and resilient parsing for malformed or legacy payloads.
4. Saved workloads with legacy/removed model IDs are rescued via `loadPreservedWorkloads()` so user data is never silently dropped or replaced.

## Deterministic Calculation Pipeline

All cost math is pure TypeScript with zero network or LLM calls:

```text
Workload[]
  -> baseCost (monthlyInputTokens * inputPrice + monthlyOutputTokens * outputPrice)
  -> modelRecommendations (filter by verified pricing + task quality tier + qualityRequirement, sort by monthly cost)
  -> model switch (select cheapest eligible option strictly cheaper than current baseline)
  -> caching (apply verified cachedInputPerMillion to repeatedPrefixPercentage)
  -> batching (apply verified batch rates conservatively to batchEligiblePercentage without stacking cache on the same share)
  -> routing (apply task-specific easy/complex split where defensible, e.g. classification 70%, using eligible candidates)
  -> Meterline discount (hypothetical 20% from src/config/optimization.ts)
  -> WorkloadOptimizationResult & PortfolioOptimizationResult
```

## Why AI Is Excluded From Pricing & Math

- Cost estimates must be reproducible, auditable, and strictly grounded in verified per-token pricing tables.
- Using an LLM for arithmetic, price lookup, or savings composition risks hallucinated rates, inconsistent rounding, and double-counted discounts.
- In Meterline, AI is strictly limited to translating plain-English descriptions into reviewable candidate fields; no cost math or model optimization runs until the user confirms canonical `Workload[]` and clicks **Calculate optimization**.

## Anti-Double-Counting Design

Independent savings calculated against the original baseline cannot be summed without overstating savings. Meterline uses an **incremental savings ledger**:

1. `modelSwitch` = `baseline - afterModelSwitch`
2. `caching` = `afterModelSwitch - afterCaching`
3. `batching` = `afterCaching - afterBatching`
4. `routing` = `afterBatching - afterRouting`
5. `meterline` = `afterRouting - finalOptimizedCost`

Because each stage takes the previous stage's remaining cost as its input (and batching conservatively chooses the cheaper of cached real-time vs. uncached batch for the eligible share), the invariant holds within floating-point tolerance:

`baseline - finalOptimizedCost === modelSwitch + caching + batching + routing + meterline`
