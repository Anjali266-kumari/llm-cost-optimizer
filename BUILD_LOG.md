> **Author Note:** All factual `Shipped today` entries preserve project history. Personal `Hours worked`, `Learned`, `Stuck on`, and `Tomorrow` items remain marked `TODO` for you to complete in your own words. Git history currently spans **3 distinct local calendar days** (`2026-12-12`, `2026-12-13`, `2026-12-14` `+0530`; **2 distinct UTC days**, `2026-12-12` and `2026-12-13`).

## Day 1 — 2026-12-11

**Hours worked:** TODO

**Shipped today:**
- Landing page, workload form, Zod validation, and localStorage persistence.

**Learned:**
- TODO: fill with your own notes.

**Stuck on:**
- TODO: fill with your own notes.

**Tomorrow:**
Build the deterministic cost engine and recommendation system.

## Day 2 — 2026-12-11

**Hours worked:** TODO

**Shipped today:**
- Deterministic cost engine (`baseCost`, `caching`, `batching`, `routing`, `optimizeWorkload`, `optimizeAllWorkloads`) with anti-double-counting incremental ledger.
- Task-aware quality filtering and top-3 model recommendations with dynamic tradeoffs.
- Researched and verified official pricing for OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Groq `llama-3.3-70b-versatile` (leaving `llama-3.1-8b-instant` unpriced until officially confirmed).
- Preserved legacy saved workloads/drafts with inline unavailable-pricing / legacy-model warnings, plus stale-results detection when inputs change after calculation.
- Added `next.config.ts` (`turbopackPluginRuntimeStrategy: "workerThreads"`) to resolve Turbopack child-process loopback `EACCES` build failures on Windows (`Node v24.12.0`).
- Expanded Vitest coverage (27 tests across schema validation, cost engine edge cases, portfolio aggregation, and localStorage resilience) and verified desktop/mobile UI in a live browser.

**Learned:**
- TODO: fill with your own notes.

**Stuck on:**
- TODO: fill with your own notes.

**Tomorrow:**
Build plain-English AI workload intake with structured output validation and graceful fallback (Day 3).

## Day 3 — 2026-12-12

**Hours worked:** TODO

**Shipped today:**
- Natural-language workload intake (`src/components/NaturalLanguageIntake.tsx`) with Google/OpenAI privacy notices and manual fallback
- Server-side structured extraction with Google Gemini free-tier default (`src/lib/ai/geminiExtractor.ts`) and preserved OpenAI integration (`src/lib/ai/openaiExtractor.ts`, `src/lib/ai/extractor.ts`, `src/app/api/parse-workload/route.ts`, `src/lib/ai/extractPrompt.ts`, `src/schemas/workloadExtraction.ts`)
- Deterministic provider/model alias matching (`src/lib/ai/modelMatcher.ts`)
- Review and correction flow (`src/lib/ai/reviewMapping.ts`) with validation and manual fallback
- Day 3 automated tests (`tests/ai/*.test.ts`)

**Learned:**
- TODO: fill with my actual learning

**Stuck on:**
- TODO: fill honestly

**Tomorrow:**
- TODO: fill based on the actual project plan

## Day 4 — 2026-12-12

**Hours worked:** TODO

**Shipped today:**
- Polished results presentation layer (`src/lib/results/presentation.ts`, `src/components/AnalysisResults.tsx`, `src/components/results/*`)
- Headline KPI summary cards with zero-baseline safety, percentage badges, and fictional Meterline discount disclosures
- Accessible sequential savings-lever bar chart with toggleable data table (`SavingsBreakdown`)
- Per-workload breakdown cards with one-sentence engine reasons, up to 3 eligible model comparisons, expandable assumptions/warnings, and jump links for unpriced workloads
- Strict boundary-tested opportunity messaging (`> $1,000/mo`, `< $50/mo` or already efficient with `"Price alerts coming soon"`, and partial-coverage suppression)
- Comprehensive results presentation and boundary tests (`tests/results-presentation.test.ts`)

**Learned:**
- TODO: fill with my actual learning

**Stuck on:**
- TODO: fill honestly

**Tomorrow:**
- TODO: fill based on the actual project plan

## Day 5 — 2026-12-12

**Hours worked:** TODO

**Shipped today:**
- Database migration (`supabase/migrations/001_initial_reports_leads_guards.sql`) with `reports`, `leads`, `rate_limits`, and `ai_daily_budget` tables, strict RLS (`anon`/`authenticated` revoked), and lock-safe `SECURITY DEFINER` RPCs restricted to `service_role`
- Report/lead Zod schemas (`src/schemas/report.ts`), Supabase REST/RPC client (`src/lib/supabase/server.ts`), Transactional email via Resend (`src/lib/email/resend.ts`), and report persistence/public-loader service (`src/lib/reports/reportService.ts`)
- Durable IP rate limiting (`src/lib/security/rateLimit.ts`) and fail-closed `$5/day` UTC atomic AI spend cap (`src/lib/security/aiBudget.ts`) wired into `POST /api/parse-workload` and `POST /api/reports`
- "Save and email my report" lead capture form (`src/components/results/SaveReportForm.tsx`) integrated below calculated optimization results with public-link and privacy disclosures
- Public report page (`src/app/report/[reportId]/page.tsx`) rendering validated stored snapshots without lead PII and dynamic Open Graph PNG generation (`src/app/report/[reportId]/opengraph-image.tsx`)
- Mocked automated test suites covering security limits, budget cap concurrency/reset/fail-closed behavior, report service, API route, public report helpers, and Open Graph summaries
- Security & QA audit fixes: added explicit `TRUSTED_PROXY_PLATFORM` header policy (`VERCEL=1` auto-detection, ignoring spoofable headers when `"none"`), `ENABLE_PUBLIC_AI_EXTRACTION` default-off gate keeping public AI extraction disabled (`503 ai_disabled`) until key isolation and provider billing caps are verified, `.strict()` enforcement on `storedReportSchema`, `16,384`-byte HTTP body limit and `8,000`-byte UTF-8 input bound with `12,000`-token ceiling on `/api/parse-workload`, plus isolated live verification against configured Supabase RLS, SSR/RSC `/report/[reportId]` output, Open Graph PNG generation, rate-limit RPC, and atomic budget concurrency (using synthetic test keys cleaned up after verification)

**Learned:**
- TODO: fill with my actual learning

**Stuck on:**
- TODO: fill honestly

**Tomorrow:**
- TODO: fill based on the actual project plan

## Day 6 — 2026-12-13

**Hours worked:** TODO

**Shipped today:**
- Price-alert waitlist migration (`supabase/migrations/002_price_alert_signups.sql`) with strict RLS, `anon`/`authenticated` revoked, and idempotent `upsert_price_alert_signup` RPC
- Minimal stack Zod schema (`src/schemas/priceAlert.ts`), price-alert persistence service (`src/lib/priceAlerts/priceAlertService.ts`), `"price_alert"` IP rate-limited handler (`src/lib/priceAlerts/priceAlertHandler.ts`), and `GET`/`POST /api/price-alerts` (`src/app/api/price-alerts/route.ts`)
- Interactive `PriceAlertSignupForm` inside `OpportunityMessage` for complete `< $50/mo` or already-efficient portfolios (withheld on partial coverage and read-only public reports), storing only email + deduplicated `{ provider, modelId }` models and honestly labeling automated price-drop monitoring as not active yet
- Mocked Vitest coverage (`tests/price-alerts/price-alerts.test.ts` and updated `tests/results-presentation.test.ts`) plus updated `README.md`, `ARCHITECTURE.md`, and `TESTS.md`

**Learned:**
- TODO: fill with my actual learning

**Stuck on:**
- TODO: fill honestly

**Tomorrow:**
- TODO: fill based on the actual project plan

## Day 7 — 2026-12-13

**Hours worked:** TODO

**Shipped today:**
- Separate private call-request migration (`supabase/migrations/003_call_requests.sql`) with `public.call_requests` table, RLS + `anon`/`authenticated` revocation, server-verified savings constraint (`estimated_monthly_savings > 1000`), and atomic idempotent `upsert_call_request` RPC
- Call-request Zod schema (`src/schemas/callRequest.ts`), server-side deterministic recomputation & snapshot verification service (`src/lib/callRequests/callRequestService.ts`), `"call_request"` IP rate-limited handler (`src/lib/callRequests/callRequestHandler.ts`), and `GET`/`POST /api/call-requests` (`src/app/api/call-requests/route.ts`)
- Expandable `RequestCallForm` (`src/components/results/RequestCallForm.tsx`) integrated into `OpportunityMessage` exclusively for complete, non-stale `> $1,000/month` estimates (hidden on stale snapshots, partial coverage, and read-only `/report/[reportId]` pages, with no `"Email us"` or `"Book a call"` buttons) plus honest manual-request / fictional-company disclosures
- Mocked Vitest coverage (`tests/call-requests/call-requests.test.ts` and `tests/results-presentation.test.ts`) plus updated `README.md`, `ARCHITECTURE.md`, and `TESTS.md`

**Learned:**
- TODO: fill with my actual learning

**Stuck on:**
- TODO: fill honestly

**Tomorrow:**
- TODO: fill based on the actual project plan

## Day 8 — 2026-12-14

**Hours worked:** TODO

**Shipped today:**
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) running `npm ci`, `npm run lint`, `npm run typecheck`, and `npm test` on pushes to `main` (Node `24`).
- Official pricing & model-catalog gap audit (`90`-day `checkedAt` + `validThrough` UTC gating in `src/data/pricing.ts`), verified Mistral/DeepSeek/Groq URLs and `openai/gpt-oss-120b`/`20b` `50%` cache rates, added verified `ministral-3b-latest` (`Ministral 3 3B` GA), documented Mistral Medium / DeepSeek / Groq self-serve deprecation & tier gaps, explicit Enterprise/Contact-Sales unpriced handling for Groq Llama models (`2026-08-16` self-serve deprecation), and evidence-graded `MODEL_TIERS.md` / `src/data/modelTiers.ts`.
- Added/updated project and assignment deliverables (`GTM.md`, `UNIT_ECONOMICS.md`, `LANDING_COPY.md`, `METRICS.md`, `RETRO.md` template, `CUSTOMER_CONVERSATIONS.md` template, `README.md`, `ARCHITECTURE.md`, `PROMPTS.md`, `TESTS.md`).
- Hardened AI & Supabase boundary controls (`isPricingCurrent` check in `src/lib/security/aiBudget.ts`, Gemini `HTTP 402` billing-limit handling in `src/lib/ai/geminiExtractor.ts`, `SUPABASE_TIMEOUT_MS = 12_000` & `errorKind` in `src/lib/supabase/server.ts`, and `56s` sequential deadline clamping inside `maxDuration = 60` in `src/lib/ai/parseWorkloadHandler.ts`), expanding mocked tests to `104` across `15` files.

**Learned:**
- TODO: fill with your own notes.

**Stuck on:**
- TODO: fill with your own notes.

**Tomorrow:**
- TODO: supply screenshots, demo video link, personal reflections, and real customer conversation entries.
