# Unit Economics

> **Status & Caveats:** Infrastructure tiers reflect published prototype assumptions in `README.md` and `src/lib/security/aiBudget.ts`. Revenue and margin figures below are illustrative models built around a fictional 20% discount assumption—not audited financials. **The \$5/day provider-spend guarantee remains conditional/unresolved for live public AI extraction** (kept disabled via `ENABLE_PUBLIC_AI_EXTRACTION=false`).

## Per-Visitor & Infrastructure Cost Structure

| Component | Tier Assumed | Cost / Limits | Meterline Impact |
|---|---|---|---|
| **Static + SSR hosting (Vercel)** | Hobby / Pro | \$0 Hobby (non-commercial) / \$20/mo Pro | Deterministic cost engine runs client-side/pure TS (`\$0` per calculation) |
| **Database & RPC guards (Supabase)** | Free -> Pro | \$0 Free (`500 MB`, pauses on inactivity) / \$25/mo Pro | Stores `reports`, `leads`, `price_alert_signups`, `call_requests`, `rate_limits`, `ai_daily_budget` |
| **Transactional email (Resend)** | Free -> Pro | \$0 Free (`100`/day, `3,000`/mo) / \$20/mo Pro | Sent only when a user saves a report with email configured |
| **AI extraction (Gemini / OpenAI)** | Free Tier / Pay-as-you-go | Currently gated OFF (`ENABLE_PUBLIC_AI_EXTRACTION=false`) | Manual intake costs **\$0.00** per visitor |

## Per-Request AI Extraction Ceilings (`src/lib/security/aiBudget.ts`)

App-layer budget checks reserve worst-case cost before upstream calls using a `16,000`-token input ceiling (`<= 8,000`-byte user input + prompt + schema + headroom) and fixed max output tokens:

- **Default (`gemini-3.8-flash`, `4,096` max output tokens, non-promo `\$1.50 / \$7.50` per 1M ceiling):** `54,720` microdollars = **\$0.05472 worst-case ceiling per call** (~91 calls within the `5,000,000`-microdollar / **\$5.00/UTC day** DB cap; typical short prompts are lower, and Free Tier requests have `\$0` token fee within RPM/RPD quotas).
- **Optional OpenAI (`gpt-4o-mini`, `1,500` max output tokens, `\$0.15 / \$0.60` per 1M):** `3,300` microdollars = **\$0.0033 worst-case ceiling per call** (~1,515 calls per \$5.00/UTC day).
- **Why \$5/day is not guaranteed:** Gemini `:countTokens` excludes `responseSchema` grammar overhead billed in `promptTokenCount`, Google AI project RPD quotas reset Midnight PT (not a \$5 hard dollar cutoff), and shared keys bypass DB reservations.

## Illustrative Commercial Model (Fictional Assignment Assumption)

- **Cost per 1,000 calculator visitors (manual-only):** ~\$0.00 variable API cost; ~\$0.00–\$0.045/mo amortized on Pro Supabase/Vercel/Resend tiers.
- **Hypothetical CAC / Revenue:** If Meterline brokered a committed-capacity pool capturing **3%–5% spread** inside the fictional 20% discount on a **\$5,000/mo** qualified lead (`>\$1,000/mo` savings bucket), gross contribution would be **\$150–\$250/mo** per converted team—requiring ~10% organic conversion of high-savings call requests to justify paid Pro hosting (\$45–\$65/mo).
