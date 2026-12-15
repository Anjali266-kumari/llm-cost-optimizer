# Architecture

## Overview

Meterline separates workload intake (manual workload input and optional server-side AI workload intake) from a pure, deterministic TypeScript cost and optimization engine (`src/lib/cost-engine` and `src/lib/recommendations`).

## AI Workload Intake Pipeline

```text
Plain-English description
  -> POST /api/parse-workload (Zod input validation, 4,000-char / 8,000-byte cap, 45s Gemini timeout)
  -> Server-side structured extraction:
       - Code default: Google Gemini REST API (`DEFAULT_GEMINI_MODEL="gemini-3.8-flash"` with `thinkingLevel: "LOW"`, `ENABLE_PUBLIC_AI_EXTRACTION=false`), overridden in live Vercel Production via `GEMINI_EXTRACTION_MODEL="gemini-3.5-flash-lite"` (`thinkingLevel: "MINIMAL"`, `ENABLE_PUBLIC_AI_EXTRACTION=true`); both use `responseMimeType` + `responseSchema`
       - Optional: OpenAI Responses API (`gpt-4o-mini`, `json_schema` `strict: true`)
  -> Extraction schema validation (aiExtractionResponseSchema)
  -> Provider/model alias matching (src/lib/ai/modelMatcher.ts)
  -> Interactive user review & confirmation UI (src/components/NaturalLanguageIntake.tsx)
  -> Canonical Workload[] validation (src/schemas/workload.ts)
  -> Existing WorkloadList drafts + localStorage
  -> Deterministic cost analysis engine (optimizeAllWorkloads)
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

## Results Presentation Architecture

Engine results (`PortfolioOptimizationResult` and `WorkloadOptimizationResult`) flow into pure presentation helpers (`src/lib/results/presentation.ts`) and modular UI components (`src/components/results/`):

- `ResultsOverview`: Renders headline monthly/annual spend and savings cards, safe percentage formatting (`null` on `$0.00` baseline so `NaN`/`Infinity` never appear), and the fictional Meterline discount disclosure.
- `SavingsBreakdown`: Renders an accessible sequential bar chart (`Step 1` through `Step 5`) and toggleable semantic `<table>` driven directly by `result.leverSavings` without recomputing savings in the UI.
- `OpportunityMessage`: Classifies **complete** portfolios strictly at the `> $1,000/mo` (Meterline opportunity) and `< $50/mo` or zero non-Meterline savings (lean stack + interactive `"Tell me when prices drop for my stack"` signup waitlist via `PriceAlertSignupForm` when `allowPriceAlertSignup` is true, suppressed on partial coverage and read-only public reports).
- `WorkloadResultCard` & `ModelComparison`: Displays current vs. recommended models, one-sentence `recommendationReason`, up to three eligible model comparisons (distinguishing lower-cost, current, and higher-cost options), expandable assumptions/warnings, and jump links for unpriced workloads.
- `ResultsAssumptions`: Separates user-provided inputs, engine assumptions, and official pricing source URLs/dates (`pricingSources`).

### Stale & Partial-Result Handling

- Editing, adding, or removing any workload after calculation compares serialized `Workload[]` snapshots in `WorkloadList.tsx` and surfaces a clear outdated-results banner with a local **Recalculate** button (never triggering AI extraction).
- When `result.complete === false`, whole-portfolio threshold guidance (`> $1,000` or `< $50`) is withheld in favor of a partial-coverage warning linking directly to each unpriced workload card. When `result.pricedCount === 0`, an informative empty-coverage state replaces KPI cards and charts so unpriced workloads are never displayed as `$0.00`.

## Saved Reports, Leads, Price Alerts, Email & Abuse Protection

### Price-Alert Waitlist Persistence (`< $50/mo` or Already Efficient)

1. Rendered strictly inside `OpportunityMessage` when `summary.state === "low_or_efficient"` and `allowPriceAlertSignup` is true (never on `partial_coverage` or `/report/[reportId]`).
2. `extractUniqueStackModelsFromWorkloads()` extracts only `{ provider, modelId }` pairs—never token counts, prompt descriptions, or company/role info.
3. `POST /api/price-alerts` (`handleCreatePriceAlertPost`) enforces `"price_alert"` IP rate limiting (`10` req / `15 min`), `16,384`-byte body cap, `.strict()` Zod schema (`priceAlertSignupRequestSchema`), and calls `upsert_price_alert_signup` RPC (`supabase/migrations/002_price_alert_signups.sql`) which deduplicates by `idempotency_key` OR `(email_normalized, stack_fingerprint)` and blocks `anon`/`authenticated` reads via RLS + `REVOKE ALL`.
4. Returns `{ signupId, isDuplicate, monitoredModelCount, automatedAlertsActive: false, message }` without returning or logging `email`, honestly noting automated monitoring/alerts are not active yet.

### High-Savings Call Request Persistence (`> $1,000/mo`)

1. Rendered strictly inside `OpportunityMessage` (`RequestCallForm`) when `summary.state === "high_savings"` (`complete === true`, `pricedCount > 0`, `totalMonthlySavings > 1000`), `!isStale`, and `allowCallRequest` is true (excluded on `partial_coverage`, stale results, and read-only `/report/[reportId]` pages). No separate "Email us" or "Book a call" buttons are rendered.
2. Uses `.strict()` Zod schema (`createCallRequestSchema` in `src/schemas/callRequest.ts`) validating required `email`, optional `company` (`<= 120`), `role` (`<= 120`), `message` (`<= 1,000`), `idempotencyKey`, and requiring `workloads` or a verified `reportId`.
3. `POST /api/call-requests` (`handleCreateCallRequestPost`) enforces `"call_request"` IP rate limiting (`10` req / `15 min`), `32,768`-byte body cap, never trusts client-supplied costs (recomputing `optimizeAllWorkloads(workloads)` or loading validated `public.reports` snapshots on the server), rejects stale snapshots (`409 stale_snapshot`) and ineligible or partial portfolios (`422 not_high_savings`), and calls atomic Postgres RPC `upsert_call_request` (`supabase/migrations/003_call_requests.sql`) to deduplicate by `idempotency_key` OR `(email_normalized, snapshot_fingerprint)` with RLS blocking `anon`/`authenticated`.
4. Returns `{ requestId, isDuplicate, estimatedMonthlySavings, estimatedAnnualSavings, automatedFollowUpActive: false, message }` without echoing email, company, role, or message, clearly disclosing that submitting records a request only and does not book a meeting.

### Report Persistence & Public/Private Isolation

1. **Client submission (`SaveReportForm`):** Collects `email` (required) plus optional `company`, `role`, and `monthlySpendBand` together with the current validated `Workload[]`, `expectedSnapshot`, and a per-snapshot `idempotencyKey`.
2. **Server validation & deterministic recompute (`POST /api/reports` -> `handleCreateReportPost` -> `saveReportAndCaptureLead`):**
   - Rejects payloads above `65,536` bytes (`413`), parses JSON safely, and validates input against `createReportRequestSchema`.
   - Recomputes `optimizeAllWorkloads(workloads)` strictly on the server (never trusting client-submitted costs/savings) and returns `409 Conflict` if the client snapshot is stale relative to current server calculation.
   - Calls Postgres RPC `create_report_and_lead_idempotent` (`service_role` only) to atomically create or reuse the opaque 128-bit `base64url` report ID in `public.reports` and private lead row in `public.leads`.
3. **Public report viewer (`/report/[reportId]` & `/report/[reportId]/opengraph-image.tsx`):**
   - `loadPublicReportById()` queries **only** `public.reports`, validates `schemaVersion === 1` against `storedReportSchema` (which rejects PII fields), and renders the stored snapshot as-is so historical estimates are never silently recomputed under newer list prices.
   - Open Graph image generation (`ImageResponse` via `next/og`) renders `Potential annual savings` from the stored snapshot when coverage is complete, or `Incomplete pricing coverage` / `Saved report unavailable` neutrally otherwise—never exposing email, company, role, or client query parameters.
4. **Transactional email (`src/lib/email/resend.ts`):** Sends HTML + plain-text email via Resend using `Idempotency-Key: meterline-report-<reportId>`. If email fails or Resend is unconfigured after report creation succeeds, the API still returns `201` with the report URL and `emailStatus: "failed" | "not_configured"` so the user never loses access to their saved report.

### IP Rate Limiting & Hard `$5/day` AI Cap

- **IP rate limiting & trusted proxy headers (`src/lib/security/rateLimit.ts`):** Enforced at the top of `POST /api/parse-workload` (`10` req / `10 min`), `POST /api/reports` (`10` req / `15 min`), `POST /api/price-alerts` (`10` req / `15 min`), and `POST /api/call-requests` (`10` req / `15 min`). Client IP extraction is strictly gated by `TRUSTED_PROXY_PLATFORM` (`"vercel"` -> `x-vercel-forwarded-for`; `"cloudflare"` -> `cf-connecting-ip`; `"reverse_proxy"` -> `x-real-ip`; `"none"` -> ignores all forwarded headers, including `x-forwarded-for`, collapsing to `"unknown-client"` so attackers cannot bypass limits by rotating spoofed headers). Outside Vercel (`VERCEL=1`), unconfigured deployments default to `"none"`. Identifiers are SHA-256 hashed (`RATE_LIMIT_SALT`) and checked atomically via Postgres `check_and_increment_rate_limit`.
- **Hard `$5/day` UTC AI budget & default-off safety gate (`src/lib/security/aiBudget.ts`, `src/lib/ai/extractor.ts`):** Code and `.env.example` keep public AI extraction disabled by default (`ENABLE_PUBLIC_AI_EXTRACTION=false` / `503 ai_disabled`) until an operator verifies key isolation and billing controls; live Vercel Production currently sets `ENABLE_PUBLIC_AI_EXTRACTION=true` with `GEMINI_EXTRACTION_MODEL=gemini-3.5-flash-lite` against an unbilled Google Free Tier project (`15 RPM / 250K TPM / 500 RPD`). When enabled, `POST /api/parse-workload` rejects HTTP bodies > `16,384` bytes (`413`) and descriptions > `8,000` UTF-8 bytes (`400`). Before invoking Gemini or OpenAI, `handleParseWorkloadPost` resolves the configured model's conservative maximum request cost (`calculateMaxExtractionCostMicrodollars`: `16,000` input tokens covering the measured `12,172`-byte worst-case serialized prompt + schema + user payload plus `3,828` headroom tokens, and max output/thinking tokens capped via `maxOutputTokens: 4096` / `max_output_tokens: 1500` at expiring `90`-day `EXTRACTION_RATE_CEILINGS` — `$0.01504` for `gemini-3.5-flash-lite`, `$0.05472` for `gemini-3.8-flash`) and calls atomic Postgres RPC `reserve_ai_daily_budget` for `getUtcDayKey()` (`5,000,000` microdollars/day cap, resetting at `00:00:00 UTC`). If pricing is unknown/expired or Supabase RPC fails, the endpoint fails closed (`503` / `429`). Reservations are deliberately preserved on upstream timeouts/errors because upstream provider charges may still incur. Because Gemini `:countTokens` excludes `responseSchema` while inference bills schema-grammar tokens in `promptTokenCount`, `generativelanguage.googleapis.com` quotas are tier-fixed at the project level (not arbitrary editable dollar caps), and multi-deployment/shared-key calls bypass Meterline's DB ledger, `$5/day` remains a conditional server-boundary guard rather than an unconditional upstream billing proof unless the Google Cloud project stays unbilled.
- **No production in-memory fallback & external caveats:** Unless `NODE_ENV !== "production" && ALLOW_DEV_IN_MEMORY_LIMITS === "true"`, missing Supabase configuration disables public AI extraction and report saving (`503`) rather than risking per-instance bypasses across serverless workers. Because an app database cannot prevent spend on the same API key used outside Meterline or cover sudden unannounced provider pricing changes, production requires isolated keys and provider-side billing caps as a secondary defense layer.
