# Metrics & Instrumentation

> **Scope Distinction:** This document separates **events currently persisted in Supabase** from **funnel analytics that remain uninstrumented**. Public AI extraction is currently disabled (`ENABLE_PUBLIC_AI_EXTRACTION=false`), and the \$5/day provider-spend guarantee remains conditional/unresolved.

## North Star Metric

- **Weekly Qualified Optimization Reports Created:** Count of complete (non-partial) saved reports and high-savings call requests per week where users completed validation and reviewed deterministic savings.
  - *Assumption:* Saving/sharing a report or requesting a call signals real evaluation intent more reliably than unvalidated pageviews.

## Funnel & Feature Metrics

| Stage | Metric | Current Instrumentation Status | Source / Implementation |
|---|---|---|---|
| **Acquisition** | Landing visitors & traffic source | **Not instrumented** (no client analytics SDK yet) | Future privacy-friendly pageview counter |
| **Activation** | % of visitors completing `>= 1` valid `Workload` & running **Calculate optimization** | **Not instrumented** (`localStorage` stays client-only) | Future anonymous event counter (`calculate_clicked`) |
| **AI Intake (when enabled)** | AI extraction requests vs. timeouts/quota errors & confirmation rate | **Partially tracked:** daily reserved budget & request count in `public.ai_daily_budget`; per-window IP counts in `public.rate_limits` | `supabase/migrations/001_initial_reports_leads_guards.sql` |
| **Conversion (Mid/All)** | Saved public reports & lead emails captured | **Instrumented in Postgres:** `public.reports` + `public.leads` (including `email_status`) | `POST /api/reports` |
| **Conversion (Low Savings `<$50/mo`)** | Future price-alert waitlist signups | **Instrumented in Postgres:** `public.price_alert_signups` (note: automated alerts not active) | `POST /api/price-alerts` (`002_price_alert_signups.sql`) |
| **Conversion (High Savings `>$1,000/mo`)** | High-savings call requests submitted | **Instrumented in Postgres:** `public.call_requests` (records request only; no auto-booking) | `POST /api/call-requests` (`003_call_requests.sql`) |
| **Referral / Loop** | Public `/report/[reportId]` views & social previews | **Not instrumented** (no view counter on SSR route yet) | Future SSR request counter |

## Guardrail Metrics

1. **AI Spend Safety (`\$5.00/UTC day` DB ledger):** `SUM(reserved_microdollars) <= 5,000,000` per UTC day in `public.ai_daily_budget` (`aiBudget.ts`). **Caveat:** App reservations do not unconditionally cap Google project billing (`:countTokens` omits schema grammar overhead; keys shared elsewhere are outside DB tracking), so `ENABLE_PUBLIC_AI_EXTRACTION` remains `false`.
2. **Email Delivery Health:** Monitor `leads.email_status = 'failed'` rate in `public.leads` (target `< 2%`).
3. **Abuse / 429 Rate:** Track `429` rejections across `ai` (`10/10m`), `report`, `price_alert`, and `call_request` (`10/15m`) scopes in `public.rate_limits`.
4. **Pricing Freshness:** Keep `0` catalog models silently computing past `validThrough` or `90`-day `checkedAt` windows (`isPricingCurrent()`).
