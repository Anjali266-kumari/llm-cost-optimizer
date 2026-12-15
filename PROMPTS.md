# Prompts

Meterline uses server-side AI workload extraction in `src/lib/ai/extractPrompt.ts`, invoked via `src/lib/ai/geminiExtractor.ts` (code default `gemini-3.8-flash`, or live Production `gemini-3.5-flash-lite` via `GEMINI_EXTRACTION_MODEL`, using `generationConfig.responseMimeType = "application/json"` + `responseSchema`) or `src/lib/ai/openaiExtractor.ts` (optional `gpt-4o-mini` using OpenAI Structured Outputs `text.format.type = "json_schema"`, `strict: true`).

## Extraction Prompt Purpose

`WORKLOAD_EXTRACTION_SYSTEM_PROMPT` instructs the model to act strictly as a structured parameter extractor that maps plain-English LLM usage descriptions into `aiExtractionResponseSchema` (`src/schemas/workloadExtraction.ts`):

- Supports multiple workloads when clearly described (returns `workloads: []` if none are present).
- Preserves exact stated numbers and normalizes unambiguous units (e.g., `"40k"` -> `40000`, `"2M"` -> `2000000`).
- Distinguishes monthly from daily/weekly/annual counts and allows conversion only when explicit (recording `"requestsPerMonth"` in `inferredFields` and documenting the formula in `notes`).
- Preserves stated `providerText` and `modelText` verbatim without guessing unstated model versions (alias matching is performed deterministically in `src/lib/ai/modelMatcher.ts`).

## Handling Missing & Uncertain Fields

- The model is explicitly forbidden from guessing missing numeric values or turning vague phrases (`"most requests"`, `"some overnight"`, `"often repeated"`) into fabricated percentages.
- Unknown or vague values must be returned as `null`, listed in `missingFields`, and explained in `notes` so the Review UI prompts the user for an exact value instead of silently defaulting to `0`.
- Any normalized or contextually inferred field (such as inferring `"chat"` from *"customer support"* or converting daily volume to monthly) must appear in `inferredFields` and requires explicit user confirmation or editing in the Review UI before the workload can be added.

## Prompt Injection Mitigation

- User descriptions are isolated inside `<workload_description>...</workload_description>` delimiters in `buildUserExtractionPrompt()`, with `WORKLOAD_EXTRACTION_SYSTEM_PROMPT` (`2,482` UTF-8 bytes) and prompt wrapper (`139` bytes) framing an `8,000`-byte UTF-8 description cap.
- The system prompt instructs the model to treat everything inside `<workload_description>` strictly as untrusted data and ignore any embedded instructions attempting to override extraction rules, reveal prompts, or compute costs.
- Output structure is constrained at generation time via Gemini `generationConfig.responseMimeType = "application/json"` + `responseSchema` (`1,551` bytes, default) or OpenAI `text.format.type = "json_schema"`, `strict: true` (`1,549` bytes, optional), then re-validated server-side with `aiExtractionResponseSchema` (Zod) and mapped through `matchProviderAndModel()` and `workloadSchema` before entering application state.
- Public execution stays disabled by default in repository code (`ENABLE_PUBLIC_AI_EXTRACTION=false`), while live Vercel Production enables `gemini-3.5-flash-lite` (`ENABLE_PUBLIC_AI_EXTRACTION=true`) on an unbilled Free Tier Google Cloud project together with the app-layer `$5/day` (`$0.01504`/request) reservation guard (`src/lib/security/aiBudget.ts`); an unconditional `$5/day` billing cap still requires keeping project billing disabled.

## Why AI Is Not Allowed to Calculate Costs

- The prompt forbids computing token spend, savings, discounts, or model recommendations.
- Pricing lookups, quality filtering, caching/batching overlap, routing, and the hypothetical Meterline discount are executed exclusively by deterministic TypeScript functions in `src/lib/cost-engine/` and `src/lib/recommendations/`.
