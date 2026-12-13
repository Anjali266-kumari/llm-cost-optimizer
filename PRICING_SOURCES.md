# Pricing Sources

Audited `2026-12-13`. All modeled rates are standard synchronous text-token list prices in **USD per 1 million tokens** (`$ / 1M tokens`). Provider pricing changes frequently; verify against official pricing pages before production decisions.

## Six-Provider & Size-Tier Coverage Summary

| Provider | Flagship | Mid-Tier | Smaller / Economy | Pricing Status |
|---|---|---|---|---|
| **OpenAI** | `gpt-5.4` | `GPT-4o` | `GPT-4o mini` | All 3 verified (`2026-12-13`) |
| **Anthropic** | `claude-opus-5-5` | `claude-sonnet-5-5` | `claude-haiku-5-5` | All 3 verified (`2026-12-13`) |
| **Google Gemini** | `gemini-3.1-pro-preview` | `gemini-3.8-flash` | `gemini-3.5-flash-lite` | All 3 verified (`2026-12-13`; `3.8-flash` promo ends `2026-12-31`) |
| **Mistral** | `mistral-large-latest` | *Gap (not catalogued)* | `mistral-small-latest` | Flagship & Smaller verified (`2026-12-13`) |
| **DeepSeek** | `deepseek-v4-pro` | *Gap (not catalogued)* | `deepseek-flash` | Pro & Flash verified at Peak rates (`2026-12-13`) |
| **Groq (Hosted Open-Weight)** | *Legacy `llama-3.3-70b-versatile` moved to Enterprise* | `openai/gpt-oss-120b` | `openai/gpt-oss-20b` | `gpt-oss-120b` & `gpt-oss-20b` verified (`2026-12-13`); Llama models Enterprise / Contact Sales (unpriced) |

---

## OpenAI

- **Sources:**
  - https://developers.openai.com/api/docs/models/gpt-5.4
  - https://developers.openai.com/api/docs/models/gpt-4o
  - https://developers.openai.com/api/docs/models/gpt-4o-mini
  - https://developers.openai.com/api/docs/guides/batch
- **GPT-5.4** (`gpt-5.4`): Input `$2.50`, Output `$15.00`, Cached input `$0.25`, Batch input `$1.25`, Batch output `$7.50` (`50%` batch discount; checked `2026-12-13`).
- **GPT-4o** (`GPT-4o`): Input `$2.50`, Output `$10.00`, Cached input `$1.25`, Batch input `$1.25`, Batch output `$5.00` (`50%` batch discount; checked `2026-12-13`).
- **GPT-4o mini** (`GPT-4o mini`): Input `$0.15`, Output `$0.60`, Cached input `$0.075`, Batch input `$0.075`, Batch output `$0.30` (`50%` batch discount; checked `2026-12-13`).
- **Conditions & Caveats:** `gpt-5.4` rates apply to prompts `<= 272k` tokens (`> 272k` scales `2x` input / `1.5x` output across standard, batch, and flex for the full session), and regional data-residency endpoints add `+10%`. Non-text modalities, Priority/Flex tiers, and deprecated snapshot pages are not modeled.

## Anthropic

- **Source:** https://platform.claude.com/docs/en/about-claude/pricing (checked `2026-12-13`)
- **Claude Opus 5.5** (`claude-opus-5-5`): Input `$4.00`, Output `$20.00`, Cache read `$0.20`, Batch input `$2.00`, Batch output `$10.00` (`50%` batch discount).
- **Claude Sonnet 5.5** (`claude-sonnet-5-5`): Input `$2.00`, Output `$10.00`, Cache read `$0.10`, Batch input `$1.00`, Batch output `$5.00` (`50%` batch discount).
- **Claude Haiku 5.5** (`claude-haiku-5-5`): Input `$0.10`, Output `$0.50`, Cache read `$0.01`, Batch input `$0.05`, Batch output `$0.25` (for prompts `<= 100k` tokens).
- **Conditions & Caveats:** Prompt cache writes incur `1.25x` (5-min TTL) or `2.0x` (1-hour TTL) base input charges not modeled here. `claude-haiku-5-5` prompts `> 100k` tokens cost `5x` (`$0.50` input / `$2.50` output / `$0.05` cache read). Adaptive thinking tokens bill as output. US-only inference (`1.1x`) and Fast Mode premiums are not modeled; batch + cache stacking is omitted conservatively.

## Google Gemini

- **Source:** https://ai.google.dev/gemini-api/docs/pricing (checked `2026-12-13`)
- **Gemini 3.1 Pro Preview** (`gemini-3.1-pro-preview`): Input `$2.00`, Output `$12.00`, Cache read `$0.20`, Batch input `$1.00`, Batch output `$6.00` (`50%` batch discount; prompts `<= 200k` tokens).
- **Gemini 3.8 Flash** (`gemini-3.8-flash`): Input `$0.75`, Output `$3.75`, Cache read `$0.075`, Batch input `$0.375`, Batch output `$1.875` (`50%` batch discount; `validThrough: "2026-12-31"`).
- **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`): Input `$0.30`, Output `$2.50`, Cache read `$0.03`, Batch input `$0.15`, Batch output `$1.25` (`50%` batch discount).
- **Conditions & Caveats:** `gemini-3.8-flash` rates reflect introductory Paid Tier pricing through `2026-12-31` and are scheduled to double (`$1.50` input / `$7.50` output / `$0.15` cache read / `$0.75` batch input / `$3.75` batch output) on `2027-01-01` (engine emits an expiration warning automatically after `2026-12-31`). `gemini-3.1-pro-preview` prompts `> 200k` tokens cost `$4.00` input / `$18.00` output / `$0.40` cached. Explicit context cache hourly storage (`$0.50`–`$4.50` per 1M tokens/hour) and non-text modalities are not modeled. Thinking tokens bill as output.

## Mistral

- **Sources:**
  - https://docs.mistral.ai/inference/pricing
  - https://docs.mistral.ai/inference/batch-processing
  - https://docs.mistral.ai/inference/regional-inference
  - https://docs.mistral.ai/inference/priority-tier
  - https://docs.mistral.ai/models/mistral-large-4-0
  - https://docs.mistral.ai/models/mistral-small-4-0-26-03 (checked `2026-12-13` UTC)
- **Mistral Large 4** (`mistral-large-latest`): Input `$0.70`, Output `$2.10`, Cached input `$0.07`, Batch input `$0.35`, Batch output `$1.05` (`50%` Batch API discount).
- **Mistral Small 4** (`mistral-small-latest`): Input `$0.15`, Output `$0.60`, Batch input `$0.075`, Batch output `$0.30` (`50%` Batch API discount confirmed on `mistral-small-latest`; prompt caching is not listed on Mistral pricing and remains unavailable).
- **Conditions & Caveats:** Regional EU/US inference endpoints add `+10%` (`1.1x`), and custom Priority Tier accounts require account setup (neither modeled here). No dedicated mid-tier Mistral model (between Small 4 and Large 4) is included.

## DeepSeek

- **Source:** https://api-docs.deepseek.com/quick_start/pricing/ (checked `2026-12-13` UTC)
- **DeepSeek V4 Pro** (`deepseek-v4-pro`): Modeled conservatively at Peak rates: Input `$1.32`, Output `$3.96`, Cache hit `$0.044` (Off-peak is `50%` lower: `$0.66` / `$1.98` / `$0.022`).
- **DeepSeek V4.1 Flash** (`deepseek-flash`): Modeled conservatively at Peak rates: Input `$0.30`, Output `$1.20`, Cache hit `$0.006` (Off-peak is `50%` lower: `$0.15` / `$0.60` / `$0.003`).
- **Conditions & Caveats:** Peak hours apply weekdays `01:00–04:00` and `06:00–10:00 UTC` (excluding Chinese public holidays). DeepSeek Batch API pricing is not listed and remains unavailable. No dedicated third mid-tier DeepSeek model is catalogued.

## Groq (Hosted Open-Weight)

- **Sources:**
  - https://console.groq.com/docs/models
  - https://console.groq.com/docs/batch
  - https://console.groq.com/docs/prompt-caching (checked `2026-12-13` UTC)
- **GPT-OSS 120B** (`openai/gpt-oss-120b`): Input `$0.33`, Output `$0.71`, Cached input `$0.165` (`50%` prompt-caching discount), Batch input `$0.165`, Batch output `$0.355` (`50%` Batch API discount).
- **GPT-OSS 20B** (`openai/gpt-oss-20b`): Input `$0.17`, Output `$0.36`, Cached input `$0.085` (`50%` prompt-caching discount), Batch input `$0.085`, Batch output `$0.18` (`50%` Batch API discount).
- **Llama 3.3 70B Versatile** (`llama-3.3-70b-versatile`): **Pricing unavailable** — official Groq model documentation lists Llama 3.3 70B as **Enterprise / Contact Sales**. Retained in `src/data/providers.ts` to preserve saved user workloads and displays an explicit unavailable/Contact-Sales warning rather than calculating with outdated `$0.59/$0.79` rates.
- **Llama 3.1 8B Instant** (`llama-3.1-8b-instant`): **Pricing unavailable** — **Enterprise / Contact Sales** on Groq. Retained in `src/data/providers.ts` with an explicit unavailable-pricing warning.
- **Conditions & Caveats:** Groq `console.groq.com/docs/prompt-caching` applies a flat `50%` discount for cached input prefixes (2-hour TTL), and `console.groq.com/docs/batch` applies a `50%` Batch API discount (24-hour to 7-day window); Meterline models them conservatively without stacking. Third-party aggregator estimates are intentionally excluded.

## How an Operator Updates Pricing After Expiration or > 90 Days

Live calculations (`optimizeWorkload`, `modelRecommendations`, `routing`) automatically compare each pricing record's `checkedAt` and optional `validThrough` date against the current **UTC calendar date (`YYYY-MM-DD`, `getUtcTodayIso()`)**. If a record expires (`UTC date > validThrough`) or ages past `90` days (`ageDays > 90`), it is excluded from new recommendations and baseline totals (previously saved public reports under `/report/[reportId]` remain unaffected and continue showing their stored snapshots).

To update rates after verification:

1. Check the official provider pricing URL listed above for current `inputPerMillion`, `outputPerMillion`, `cachedInputPerMillion`, `batchInputPerMillion`, `batchOutputPerMillion`, and context/regional/caching conditions.
2. Update the model's entry in `src/data/pricing.ts`: set the new verified rates, set `checkedAt` to today's UTC `YYYY-MM-DD` date, and remove or update `validThrough` (for example, updating `gemini-3.8-flash` from `$0.75 / $3.75` to `$1.50 / $7.50` on or after `2027-01-01`).
3. If the updated model is also used by server-side AI workload extraction (`gemini-3.8-flash`, `gemini-3.1-pro-preview`, `gpt-4o-mini`, `gpt-4o`), verify `EXTRACTION_RATE_CEILINGS` in `src/lib/security/aiBudget.ts` still equals or exceeds the highest applicable list rate.
4. Update the corresponding rates, date checked, and caveats in `PRICING_SOURCES.md`.
5. Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` before committing and deploying.

## Remaining Research TODOs

- Add a verified mid-tier Mistral model (`mistral-medium-latest`) if Mistral publishes stable current docs and pricing for it.
- Verify whether DeepSeek publishes a separate mid-tier model or Batch API discount.
- Confirm whether `openai/gpt-oss-120b` / `20b` or newer open-weight replacements (`qwen/*`) become standard flagship open-weight offerings on Groq with public self-serve pricing.
- Add optional time-of-day Peak/Off-Peak modeling for DeepSeek and context-length tiering (`> 100k`, `> 200k`, `> 272k`) for Anthropic/Gemini/OpenAI in a future release.
