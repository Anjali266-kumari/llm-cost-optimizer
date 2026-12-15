# Unit Economics

> **Status & Caveats:** Tiers reflect `README.md` and `src/lib/security/aiBudget.ts`; revenue/margin figures are illustrative models around a fictional 20% discount—not audited financials. **Code defaults set `ENABLE_PUBLIC_AI_EXTRACTION=false` (`gemini-3.8-flash`); live Production enables `true` on `gemini-3.5-flash-lite` (unbilled Free Tier, `$0` within `15 RPM / 500 RPD`). App reservations do not cap Google billing if billing is attached.**

## Per-Visitor & Infrastructure Cost Structure

| Component | Tier Assumed | Cost / Limits | Meterline Impact |
|---|---|---|---|
| **Static + SSR hosting (Vercel)** | Hobby / Pro | \$0 Hobby / \$20/mo Pro | Deterministic engine runs client-side/pure TS (`\$0`/run) |
| **Database & guards (Supabase)** | Free -> Pro | \$0 Free (`500 MB`) / \$25/mo Pro | `reports`, `leads`, `price_alert_signups`, `call_requests`, `rate_limits`, `ai_daily_budget` |
| **Transactional email (Resend)** | Free -> Pro | \$0 Free (`100`/d, `3k`/mo) / \$20/mo Pro | Sent only when user saves report + email |
| **AI extraction (Gemini / OpenAI)** | Free / Pay-as-you-go | Default: OFF (`false`); Prod: `gemini-3.5-flash-lite` (`$0`) | Manual intake costs **\$0.00**/visitor |

## Per-Request AI Extraction Ceilings (`src/lib/security/aiBudget.ts`)

Pre-call reservations enforce a `16,000`-token input ceiling (`<= 8,000`-byte input + prompt + schema + headroom) and fixed max output tokens:

- **Live Production (`gemini-3.5-flash-lite`, `4,096` max output, `\$0.30 / \$2.50` per 1M):** `15,040` microdollars = **\$0.01504/call** (~332 calls per **\$5.00/UTC day** DB cap; Free Tier costs `\$0` within `15 RPM / 250K TPM / 500 RPD`).
- **Code Default (`gemini-3.8-flash`, `4,096` max output, non-promo `\$1.50 / \$7.50`):** `54,720` microdollars = **\$0.05472/call** (~91 calls/\$5.00 UTC day).
- **Optional OpenAI (`gpt-4o-mini`, `1,500` max output, `\$0.15 / \$0.60`):** `3,300` microdollars = **\$0.0033/call** (~1,515 calls/\$5.00 UTC day).
- **Why \$5/day is conditional:** Gemini `:countTokens` excludes `responseSchema` grammar overhead billed in `promptTokenCount`, Free Tier resets Midnight PT (billing must stay disabled), and shared keys bypass DB reservations.

## Illustrative Commercial Model (Fictional Assignment Assumption)

- **Cost per 1,000 manual visitors:** ~\$0.00 variable API cost; ~\$0.00–\$0.045/mo amortized on Pro tiers.
- **Hypothetical Revenue:** Capturing a **3%–5% spread** inside the fictional 20% pool discount on a **\$5,000/mo** qualified lead (`>\$1,000/mo` savings) yields **\$150–\$250/mo** contribution—needing ~10% conversion of high-savings call requests to cover Pro hosting (\$45–\$65/mo).
