# Meterline — LLM Cost Optimizer

Meterline is a local-first web application for describing LLM workloads—either manually or via optional plain-English AI extraction—and estimating deterministic cost savings across model switching, prompt caching, batch processing, task routing, and a hypothetical committed-capacity discount.

> **Current AI & Safety Status:** Repository/code defaults keep public AI workload extraction **disabled** (`ENABLE_PUBLIC_AI_EXTRACTION=false`, `DEFAULT_GEMINI_MODEL="gemini-3.8-flash"`). On the **live Vercel Production site** (`https://llm-cost-optimizer-gilt.vercel.app`), public AI extraction is currently **enabled** (`ENABLE_PUBLIC_AI_EXTRACTION=true`) using **`gemini-3.5-flash-lite`** (`GEMINI_EXTRACTION_MODEL=gemini-3.5-flash-lite`, Free Tier on unbilled project `Anjali-Kumari-2025` with `15 RPM / 250K TPM / 500 RPD` quotas plus an app-layer `$5.00/UTC day` database ledger cap). Note that the `$5/day` bound remains conditional/unproven as an unconditional billing cap unless the Google Cloud project stays unbilled. Manual workload entry and full deterministic analysis work completely without AI or backend keys.

## Live Deployment, Demo & Screenshots

- **Live URL:** [https://llm-cost-optimizer-gilt.vercel.app](https://llm-cost-optimizer-gilt.vercel.app) *(Vercel deployment; replace with a custom domain if configured)*
- **Demo Video:** [Watch the demo video](https://drive.google.com/file/d/1CEukyTEj6fYvRWwmIPAbXQNxjWzn10BS/view?usp=sharing)

### Screenshots

1. **AI Workload Intake & Extraction Review**
   ![AI workload intake and extraction review](screenshots/homepage.png)

2. **Workload Form & Monthly Usage Summary**
   ![Workload form and monthly usage summary](screenshots/workload-form.png)

3. **Optimization Results & Savings Breakdown**
   ![Optimization results and sequential savings breakdown](screenshots/results.png)

## Key Architecture & Product Decisions (5)

1. **Deterministic TypeScript cost engine instead of LLM arithmetic:** All baseline costs, incremental savings (`modelSwitch -> caching -> batching -> routing -> hypothetical 20% discount`), and recommendations run in pure TypeScript (`src/lib/cost-engine/`), guaranteeing zero double counting and zero hallucinated pricing.
2. **Local-first storage separating valid `Workload[]` from incomplete drafts:** Browser persistence (`src/lib/storage.ts`) preserves incomplete form inputs and legacy/unpriced model selections rather than silently discarding or substituting user data.
3. **Default-off public AI extraction with fail-closed server guards:** `POST /api/parse-workload` stays gated off (`ENABLE_PUBLIC_AI_EXTRACTION=false`), isolates prompts inside `<workload_description>` tags, and enforces fail-closed PostgreSQL IP rate limits (`TRUSTED_PROXY_PLATFORM`) plus atomic UTC budget reservations rather than unsafe per-instance memory in production.
4. **Strict public/private report isolation:** Shareable snapshots (`public.reports`) and dynamic Open Graph PNGs exclude email, company, role, spend band, and message PII (`public.leads`, `public.call_requests`, `public.price_alert_signups`), with RLS revoking `anon`/`authenticated` table access.
5. **Honest capability boundaries & unavailable-pricing warnings:** Unpriced models are excluded from totals with warnings rather than shown as `$0.00`, expired pricing (`> 90` days or past `validThrough`) is blocked from live estimates, automated price-drop emails are disclosed as inactive, and `Request a call` explicitly states it records a request without booking a meeting.

## Requirements

- Node.js 20.9 or newer
- npm

## Installation & Running Locally

```sh
npm install
npm run dev
```

Visit `http://localhost:3000`.

For a production build:

```sh
npm run build
npm run start
```

Note: `next.config.ts` configures `experimental.turbopackPluginRuntimeStrategy: "workerThreads"` so Turbopack PostCSS/loader transforms run in worker threads without requiring child-process loopback TCP sockets (`127.0.0.1`), which can fail with `EACCES` in restricted Windows environments.

## AI Workload Intake Setup (Optional)

Manual workload entry works completely without an API key, and manual entries stay in browser `localStorage`.

By default in repository code (`.env.example`), AI workload intake (**Describe your workload**) targets the **Google Gemini API** free-tier-eligible model (`DEFAULT_GEMINI_MODEL="gemini-3.8-flash"`) with `ENABLE_PUBLIC_AI_EXTRACTION=false` and structured JSON schema output (`responseMimeType: "application/json"` + `responseSchema`). Live Vercel Production currently overrides `GEMINI_EXTRACTION_MODEL=gemini-3.5-flash-lite` (`thinkingLevel: "MINIMAL"`, `$0.01504` worst-case Paid Tier budget ceiling subject to the `90`-day fail-closed `checkedAt` expiry in `EXTRACTION_RATE_CEILINGS`) with `ENABLE_PUBLIC_AI_EXTRACTION=true`. The existing OpenAI integration (`gpt-4o-mini`) is also preserved as an optional server-side provider.

1. Copy `.env.example` to `.env.local`:

```sh
cp .env.example .env.local
```

2. Add your server-side Gemini API key (from [Google AI Studio](https://aistudio.google.com/)) to `.env.local` (never commit `.env.local` or use `NEXT_PUBLIC_` prefixes):

```env
AI_EXTRACTION_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_EXTRACTION_MODEL=gemini-3.8-flash
```

*(Optional OpenAI fallback: set `AI_EXTRACTION_PROVIDER=openai` and provide `OPENAI_API_KEY`.)*

3. Restart `npm run dev` or rebuild before running `npm run start`.

**Privacy & free-tier note:**
- When you submit a description in the AI intake form, that description is sent server-side to **Google** (or OpenAI if configured) for structured extraction. API credentials remain on the server, and full AI responses are not stored in `localStorage`.
- On the **Gemini API Free Tier**, Google's API terms note that submitted prompts and responses may be used to improve Google products, and per-project RPM/TPM/RPD rate limits apply. Check your Google AI Studio dashboard if your project uses a different free-tier Flash model ID (which you can set via `GEMINI_EXTRACTION_MODEL`).
- If no API key is configured or free-tier quota is exceeded, the UI shows a clear fallback notice and manual entry remains fully functional.

## Testing & Verification Commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## How to Use the Application

1. **Optional AI intake:** In **Describe your workload**, enter plain-English details (or click **Use example**) and click **Extract workload details**.
2. **Review & confirm:** Inspect extracted values, fill any missing fields (vague terms like *"most requests"* are never turned into invented percentages), confirm inferred fields, resolve any ambiguous/unsupported models, and click **Add to my workloads** or **Add all valid**.
3. **Manual entry:** Add or edit workloads directly below. Valid workloads and incomplete drafts are saved separately to browser `localStorage`.
4. **Calculate optimization:** Click **Calculate optimization** to inspect headline spend/savings cards, threshold-aware next-step guidance, an accessible sequential savings-lever bar chart (with data-table view), per-workload breakdowns, top-3 model comparisons, assumptions, and official pricing sources.
5. **Stale-results & partial-coverage handling:** If you add or edit workloads after calculating, the results banner flags that the snapshot is outdated and lets you recalculate. Workloads using unpriced models are excluded from totals with explicit warnings and jump links rather than shown as `$0.00`.
6. **Save & email public report:** After results are visible, use **Save and email my report** to save a public snapshot (`/report/[reportId]`) and optionally email the link via Resend. Email, company, role, and spend band are kept in private lead storage and excluded from public reports and Open Graph images.
7. **Future price-alert waitlist (`< $50/mo` or already efficient):** When a **complete** analysis shows `< $50/mo` savings or zero non-Meterline savings, users can sign up under **"Tell me when prices drop for my stack"** (`POST /api/price-alerts`). Only the email address and deduplicated `provider` + `modelId` identifiers are stored in `public.price_alert_signups`. *(Automated background price monitoring and alert emails remain incomplete and are not sent yet.)*
8. **High-savings call requests (`> $1,000/mo`):** When a **complete, non-stale** analysis shows estimated monthly savings strictly above `$1,000`, users can click **Request a call** (`POST /api/call-requests`) to submit their email and optional company, role, and short message. Submitting records a manual request privately in `public.call_requests`—it does **not** automatically book a meeting, and Meterline is a fictional assignment company with no active follow-up desk configured separately.

## Backend, Email & Abuse-Protection Setup (Optional)

Manual workload entry and local cost analysis work completely without Supabase, Resend, or AI credentials. However, **public report saving**, **future price-alert signups**, **high-savings call requests**, **transactional report emails**, **durable IP rate limiting**, and **public AI extraction ($5/day hard spend cap)** require Supabase (and Resend for email):

1. **Supabase Postgres setup:**
   - Create a Supabase project and run the SQL migrations in `supabase/migrations/001_initial_reports_leads_guards.sql`, `supabase/migrations/002_price_alert_signups.sql`, and `supabase/migrations/003_call_requests.sql` (using Supabase SQL Editor or CLI).
   - The migrations create `public.reports`, `public.leads`, `public.rate_limits`, `public.ai_daily_budget`, `public.price_alert_signups`, and `public.call_requests` with Row Level Security enabled, direct `anon`/`authenticated` privileges revoked, and lock-safe `SECURITY DEFINER` RPCs restricted to `service_role`.
   - Set `NEXT_PUBLIC_SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (never expose `SUPABASE_SERVICE_ROLE_KEY` via `NEXT_PUBLIC_*`).
2. **Resend email setup:**
   - Create a Resend API key and verify your sending domain in Resend.
   - Set `RESEND_API_KEY` and `REPORT_FROM_EMAIL` (for example, `Meterline <reports@yourdomain.com>`) plus `APP_BASE_URL` in `.env.local`.
   - Note Resend free-tier limits (`100` emails/day, `3,000`/month at standard free-tier quotas) and note that sending from unverified custom domains fails until domain DNS verification is complete.
3. **Abuse limits, trusted proxy policy & `$5/day` hard AI cap:**
   - **IP rate limiting & trusted proxy headers:** `/api/parse-workload` (`10` requests per `10 minutes`) plus `/api/reports`, `/api/price-alerts`, and `/api/call-requests` (`10` requests per `15 minutes`) enforce shared PostgreSQL counters via `check_and_increment_rate_limit`. Raw IPs are SHA-256 hashed (`RATE_LIMIT_SALT`), not stored directly. Set `TRUSTED_PROXY_PLATFORM` explicitly for your edge platform: `"vercel"` (`x-vercel-forwarded-for`), `"cloudflare"` (`cf-connecting-ip`), or `"reverse_proxy"` (`x-real-ip`). When unset/`"none"` (outside Vercel), all forwarded headers including `x-forwarded-for` are ignored and requests share an `"unknown-client"` bucket so attackers cannot bypass limits by spoofing headers.
   - **Hard `$5/day` UTC AI cap & default-off extraction gate:** Code and `.env.example` keep public AI extraction disabled by default (`ENABLE_PUBLIC_AI_EXTRACTION=false`) until an operator configures isolated credentials and accepts provider-quota caveats; live Vercel Production sets `ENABLE_PUBLIC_AI_EXTRACTION=true` with `GEMINI_EXTRACTION_MODEL=gemini-3.5-flash-lite`. When enabled, `POST /api/parse-workload` enforces a `16,384`-byte HTTP body limit and an `8,000`-byte UTF-8 description limit (`12,172` bytes max across user text + `2,482`-byte system prompt + `139`-byte wrapper + `1,551`-byte schema). Before calling Gemini or OpenAI, it computes a conservative worst-case request ceiling in microdollars (`16,000` input tokens covering serialized prompt/schema/user bytes + `3,828` headroom tokens, plus `4,096` Gemini / `1,500` OpenAI max output/thinking tokens at list-rate ceilings: `$0.01504` for `gemini-3.5-flash-lite`, `$0.05472` for `gemini-3.8-flash`) and atomically reserves it in `public.ai_daily_budget` (`00:00:00 UTC` daily reset). Reservations are **not** released on upstream timeouts or errors because provider token charges may still apply.
   - **Fail-closed posture & external caveats:** If `ENABLE_PUBLIC_AI_EXTRACTION !== "true"`, Supabase durable storage, or verified model ceiling pricing is unavailable, public AI extraction returns `503` (manual workload entry remains available) rather than falling back to unsafe per-instance memory in production. Set `ALLOW_DEV_IN_MEMORY_LIMITS=true` in `.env.local` *only* for local non-production testing when Supabase is absent. **Important:** App-layer reservations cannot unconditionally prove a `$5/day` provider bill bound because Google's `:countTokens` excludes `responseSchema` grammar overhead (while `usageMetadata.promptTokenCount` includes it without a published multiplier formula), `generativelanguage.googleapis.com` RPD quotas are tier-fixed at the Google Cloud project level (resetting midnight Pacific Time, not editable like a dollar cap), Gemini Tier 1's spend limit is `$10 / 10 min` (`$250/mo`), and keys shared across deployments/local scripts cannot be tracked by Meterline.

## Known Limitations

Public report links can be saved and opened. Report email currently uses Resend's testing sender, `onboarding@resend.dev`, which is restricted to the Resend account's own email address. Sending reports to other recipients requires a verified sending domain and updated sender configuration.

## Current Limitations & Unfinished Verification

- **Deployment, anon-key & AI billing verification:** Automated Vitest suites mock Resend, Gemini, and OpenAI; isolated live verification against the configured Supabase instance confirmed `401` denial on unauthenticated REST access to `leads`/`reports` (`SELECT` as role `anon` also confirmed `ERROR 42501: permission denied for table leads`), PII-free public report retrieval and SSR/RSC/`<meta>` rendering + OG PNG generation for an isolated synthetic test report, idempotency, rate-limit RPC counting, and atomic `reserve_ai_daily_budget` concurrency without touching user data or sending live test emails. Live Vercel Production currently runs `ENABLE_PUBLIC_AI_EXTRACTION=true` with `GEMINI_EXTRACTION_MODEL=gemini-3.5-flash-lite` on an unbilled Free Tier Google Cloud project (`15 RPM / 250K TPM / 500 RPD` shared project-wide), while code defaults keep `ENABLE_PUBLIC_AI_EXTRACTION=false`; app-layer `$5/day` reservations remain conditional on keeping Google Cloud billing disabled and accepting Free Tier burst limits/fallback to manual entry, and Vercel's `x-vercel-forwarded-for` sanitization requires live edge testing.
- **Pricing & quality caveats:** Pricing data reflects list text-token rates checked on `2026-12-13` and `2026-12-14` (`src/data/pricing.ts`, `PRICING_SOURCES.md`). Some models (such as Groq `llama-3.3-70b-versatile` and `llama-3.1-8b-instant`, moved to Enterprise / Contact Sales) do not have verified official self-serve rates and are excluded from portfolio totals with explicit warnings. Records older than `90` days or past `validThrough` (`gemini-3.8-flash` promo ending `2026-12-31`) automatically fail closed as unavailable rather than computing from stale numbers. Rates varying by prompt length, peak/off-peak hours, promotional windows, cache writes, or regional endpoints are simplified to base text rates and disclosed in warnings. Quality tiers (`frontier`, `strong`, `economy`) and the 70% classification routing split are provisional engineering judgments, not benchmark guarantees.
- **Assumed discount:** The 20% Meterline committed-capacity discount is a hypothetical assignment assumption, not a commercial offer.
- **Price-drop alerts & call requests:** Future price-alert signups (`POST /api/price-alerts` -> `public.price_alert_signups`) are persisted when migration `002` is applied, **but automated background price monitoring and price-drop alert emails remain incomplete / not active yet**. High-savings call requests (`POST /api/call-requests` -> `public.call_requests`) require applying `supabase/migrations/003_call_requests.sql` before persistence works, and recording a request does not schedule a meeting or trigger automated follow-up.
- **Cost estimates for Supabase / Resend:** Supabase Free tier covers low-traffic prototype databases (`500 MB` DB, pauses after inactivity); Resend Free tier requires domain verification for external recipients and caps monthly/daily volume. Both should be reviewed before production traffic.
