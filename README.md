# Meterline — LLM Cost Optimizer

Meterline is a local-first web application for describing LLM workloads—either manually or via optional plain-English AI extraction—and estimating deterministic cost savings across model switching, prompt caching, batch processing, task routing, and a hypothetical committed-capacity discount.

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

## Day 3 AI Extraction Setup (Optional)

Manual workload entry works completely without an API key, and manual entries stay in browser `localStorage`.

By default, Day 3 plain-English workload extraction (**Describe your workload**) uses the **Google Gemini API** free-tier-eligible Flash model (`gemini-3.8-flash`) with structured JSON schema output (`responseMimeType: "application/json"` + `responseSchema`). The existing OpenAI integration (`gpt-4o-mini`) is also preserved as an optional server-side provider.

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
4. **Calculate optimization:** Click **Calculate optimization** to inspect current vs. optimized monthly/annual spend, the 5-lever incremental savings breakdown, top 3 eligible models, assumptions, and warnings.
5. **Stale-results detection:** If you add or edit workloads after calculating, the results banner flags that the snapshot is outdated and lets you recalculate.

## Current Pricing & Quality Limitations

- Pricing data reflects list text-token rates checked on `2026-12-11` for verified provider models (`src/data/pricing.ts`). Some models (such as `llama-3.1-8b-instant` or legacy Day 1 labels) do not have verified official rates in our registry and are excluded from portfolio totals with explicit warnings.
- Rates that depend on prompt length (`claude-haiku-5-5`, `gemini-3.1-pro-preview`), peak/off-peak hours (`deepseek-flash`, `deepseek-v4-pro` — modeled conservatively at peak rates), promotional expiration (`gemini-3.8-flash`), cache-write/storage surcharges, or regional endpoints are simplified to base text rates and disclosed in warnings.
- Quality tiers (`frontier`, `strong`, `economy`) and the 70% classification routing split are provisional engineering judgments, not benchmark guarantees.
- The 20% Meterline committed-capacity discount is a hypothetical assignment assumption, not a commercial offer.
- Day 4 charts and shareable reporting features are not implemented yet.
