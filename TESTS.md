# Tests

Run all automated tests (`15` test files, `104` mocked unit, component, route, and security tests) with:

```sh
npm test
```

All AI workload intake, Supabase, and Resend tests use mocked transports/responses and never require real API keys or make live network calls.

## Workload Input & Cost Analysis Suites

- `tests/workload-schema.test.ts`: Validates valid and invalid `Workload` records, zero vs. negative counts, non-integer inputs, percentage bounds (`0–100`), task/quality enums, and provider/model compatibility.
- `tests/cost-engine/engine.test.ts`: Uses synthetic fixture pricing (not researched provider rates) to test independent input/output token pricing, monthly/annual baseline costs, zero and large usage volumes, caching (`0%`, `60%`, `100%`, unsupported), batching (`0%`, `40%`, `100%`, unsupported, conservative non-stacking with cache), frontier and task-specific quality filtering, cost sorting and top-3 selection, weighted routing and unsupported task explanations, caching/batching on the switched model and anti-double-counting ledger invariant when all 5 levers fire, already-cheapest baseline, and portfolio totals with complete vs. incomplete pricing coverage.
- `tests/storage.test.ts`: Tests SSR safety when `window` is undefined, malformed JSON and non-array payloads, partial corruption tolerance, legacy model preservation via `loadPreservedWorkloads()`, and `localStorage.setItem` failure handling.
- `tests/results-presentation.test.ts`: Tests results presentation helpers and React components (`ResultsOverview`, `SavingsBreakdown`, `OpportunityMessage`, `ModelComparison`, `AnalysisResults`), including complete portfolio values, partial-coverage suppression of whole-portfolio messages, unpriced empty state without `$0.00` KPIs, zero-baseline `NaN`/`Infinity` safety, sequential ledger chart values, `< 3` model options and higher-cost labeling, exact `$50` and `$1,000` boundary behavior (`49.99`, `50`, `1000`, `1000.01`), already-efficient detection, fictional Meterline label, interactive `PriceAlertSignupForm` (and inactive-monitoring notice) vs. read-only report notice, `RequestCallForm` gating on complete non-stale `> $1,000/mo` results, and stale-results banner rendering.

## AI Workload Intake Suites (`tests/ai/`)

- `tests/ai/extraction-schema.test.ts`: Tests valid single- and multi-workload extraction payloads, rejection of empty/whitespace descriptions, rejection of descriptions exceeding `MAX_DESCRIPTION_LENGTH` (4,000 chars), preservation of `null` missing fields, and rejection of out-of-range AI outputs.
- `tests/ai/model-matcher.test.ts`: Tests unambiguous alias resolution, ambiguous family names (`"Claude Sonnet"`, `"Gemini Flash"`) requiring user choice, unpriced model preservation with warnings (`llama-3.1-8b-instant`), non-substitution of unsupported models (`"GPT-3.5 Turbo"`), and conflicting provider/model detection.
- `tests/ai/gemini-extractor.test.ts`: Tests provider selection (`gemini` default vs. `openai`), missing `GEMINI_API_KEY` (`503`), free-tier `429` / `RESOURCE_EXHAUSTED` quota handling, HTTP `402` billing/spend-limit fallback (`503 billing_limit`), timeouts (`504`), invalid key, unavailable model, network failures, safety blocks and `MAX_TOKENS` truncation (`502`), `thought: true` part filtering, `thinkingConfig` configuration, `x-goog-api-key` header usage (not URL query params), and mocked Gemini structured output validation.
- `tests/ai/parse-workload-route.test.ts`: Tests the `POST` handler with mocked Gemini and OpenAI responses for `400` empty/oversized inputs, `503` missing API key fallback, `504` timeout handling (including `56s` sequential Supabase + AI deadline alignment inside `maxDuration = 60`), `502` malformed JSON and schema-invalid responses, `422` zero-workload descriptions, and `200` multi-workload extraction preserving `null` vague percentages and explicit numbers.
- `tests/ai/review-mapping.test.ts`: Tests keeping missing percentages blank instead of defaulting to `0`, requiring explicit confirmation of `inferredFields`, blocking ambiguous/unsupported models from canonical `Workload[]`, preserving existing workloads on append (never overwriting), and stale-results detection when a new workload is added after calculation.

## Saved Reports, Transactional Email & Abuse-Protection Suites

All tests below use mocked `fetchFn` transports / explicit non-production dev test helpers and never require live Supabase, Resend, Gemini, or OpenAI credentials:

- `tests/security/rate-limit-and-budget.test.ts`: Tests strict per-platform `TRUSTED_PROXY_PLATFORM` IP extraction (`vercel`, `cloudflare`, `reverse_proxy`, `none`) and rejection of spoofed `x-forwarded-for` / cross-platform headers, non-raw SHA-256 hashing, IP rate-limit allowance/429 rejection/backend failure (`503` fail-closed), production refusal of in-memory fallbacks, measured serialized prompt + schema + max UTF-8 byte bounds (`12,172` bytes strictly below the `16,000`-token input ceiling) and model ceiling pricing (failing closed on unpriced/unknown AI models), atomic daily `$5/day` UTC budget exhaustion and midnight UTC rollover/reset, concurrent reservations via mocked Postgres RPC, and conservative retention of reservations after provider errors/timeouts.
- `tests/reports/report-service.test.ts`: Tests missing Supabase configuration (`503`), server-side deterministic recomputation ignoring spoofed client numbers, stale-snapshot `409` rejection, valid report creation + Resend email success/failure/unconfigured handling, idempotent retry (`200`), strict exclusion of lead PII from `loadPublicReportById()`, strict rejection of PII-polluted records via `storedReportSchema.strict()`, stripping of nested unknown keys on workload inputs, schema version mismatch (`unsupported_version`), and invalid/unknown report ID handling.
- `tests/reports/reports-route.test.ts`: Tests `POST /api/reports` Zod validation (`400`), oversized payload `413` protection, IP rate-limit enforcement (`429` + `Retry-After`), rate-limit backend `503` fail-closed behavior, and full create-report success/email-fallback responses.
- `tests/reports/opengraph-and-public-report.test.ts`: Tests `buildOpenGraphImageSummary()` and `buildPublicReportMetadataSummary()` for complete savings cards, partial-coverage neutral handling, zero-priced fallback, unavailable-report states, and zero PII leakage (`email`, `company`, `role`) into metadata or OG copy.
- `tests/price-alerts/price-alerts.test.ts`: Tests `priceAlertSignupRequestSchema` (rejecting invalid emails, extra fields, and unknown models), minimal `{ provider, modelId }` extraction/fingerprint deduplication, missing/failed Supabase `503` safety, duplicate signup idempotency (`200`), `"price_alert"` IP rate limiting (`429`), oversized body (`413`), and zero email echo in HTTP responses.
- `tests/call-requests/call-requests.test.ts`: Tests `createCallRequestSchema` (required email, optional company/role/message length limits, `.strict()` extra-field rejection), server-side recomputation & `reportId` snapshot verification, rejection of `<= $1,000/mo` and partial-coverage portfolios (`422 not_high_savings`), stale snapshot detection (`409 stale_snapshot`), missing/failed storage (`503`), idempotent retries (`200`), `"call_request"` IP rate limiting (`429` + `Retry-After`), oversized body (`413`), and zero PII echo in responses.

## Optional Live Supabase Integration Verification

Automated Vitest tests do not modify external databases. To verify SQL migrations and RPC atomicity manually against an isolated Supabase test project:

1. Apply `supabase/migrations/001_initial_reports_leads_guards.sql`, `supabase/migrations/002_price_alert_signups.sql`, and `supabase/migrations/003_call_requests.sql` to a scratch Supabase project.
2. Add that test project's `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (and optionally `RESEND_API_KEY` + verified `REPORT_FROM_EMAIL`) to `.env.local`.
3. Submit a test calculation in the running app and confirm `/report/[reportId]` and `/report/[reportId]/opengraph-image` load cleanly without exposing lead fields.
