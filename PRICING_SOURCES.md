# Pricing Sources

Checked `2026-12-11`. All modeled rates are standard text-token list prices in USD per 1 million tokens. Provider pricing changes frequently; verify against official pricing pages before production decisions.

## OpenAI

- **Source:** https://developers.openai.com/api/docs/models/gpt-4o, https://developers.openai.com/api/docs/models/gpt-4o-mini, https://developers.openai.com/api/docs/guides/batch
- **GPT-4o** (`GPT-4o`): Input `$2.50`, Output `$10.00`, Cached input `$1.25`, Batch input `$1.25`, Batch output `$5.00` (50% batch discount).
- **GPT-4o mini** (`GPT-4o mini`): Input `$0.15`, Output `$0.60`, Cached input `$0.075`, Batch input `$0.075`, Batch output `$0.30` (50% batch discount).
- **Caveats:** Standard text-only pricing. Non-text modalities, regional data-zone surcharges, and deprecated snapshot pricing pages are not modeled.

## Anthropic

- **Source:** https://platform.claude.com/docs/en/about-claude/pricing
- **Claude Opus 5.5** (`claude-opus-5-5`): Input `$4.00`, Output `$20.00`, Cache read `$0.20`, Batch input `$2.00`, Batch output `$10.00` (50% batch discount).
- **Claude Sonnet 5.5** (`claude-sonnet-5-5`): Input `$2.00`, Output `$10.00`, Cache read `$0.10`, Batch input `$1.00`, Batch output `$5.00` (50% batch discount).
- **Claude Haiku 5.5** (`claude-haiku-5-5`): Input `$0.10`, Output `$0.50`, Cache read `$0.01`, Batch input `$0.05`, Batch output `$0.25` (for prompts <= 100k tokens).
- **Caveats:** Cache writes incur `1.25x` (5-min TTL) or `2.0x` (1-hour TTL) base input charges not modeled here. `claude-haiku-5-5` prompts > 100k tokens cost 5x (`$0.50` input / `$2.50` output / `$0.05` cache read). Adaptive thinking tokens bill as output. Batch + cache stacking is best-effort on Anthropic and conservatively not stacked in Meterline.

## Google Gemini

- **Source:** https://ai.google.dev/gemini-api/docs/pricing
- **Gemini 3.1 Pro Preview** (`gemini-3.1-pro-preview`): Input `$2.00`, Output `$12.00`, Cache read `$0.20`, Batch input `$1.00`, Batch output `$6.00` (50% batch discount; prompts <= 200k tokens).
- **Gemini 3.8 Flash** (`gemini-3.8-flash`): Input `$0.75`, Output `$3.75`, Cache read `$0.075`, Batch input `$0.375`, Batch output `$1.875` (50% batch discount).
- **Caveats:** `gemini-3.8-flash` rates reflect introductory paid-tier pricing through `2026-12-31` and are scheduled to double (`$1.50` input / `$7.50` output / `$0.15` cached) on `2027-01-01`. `gemini-3.1-pro-preview` prompts > 200k tokens cost `$4.00` input / `$18.00` output / `$0.40` cached. Explicit context cache hourly storage fees (`$0.50`–`$4.50` per 1M tokens/hour) and audio modalities are not modeled. Thinking tokens bill as output.

## Mistral

- **Source:** https://docs.mistral.ai
- **Mistral Large 4** (`mistral-large-latest`): Input `$0.70`, Output `$2.10`, Cached input `$0.07`, Batch input `$0.35`, Batch output `$1.05` (50% Batch API discount).
- **Mistral Small 4** (`mistral-small-latest`): Input `$0.15`, Output `$0.60`. Prompt caching not listed; batch rate for Small 4 not separately confirmed so batch is left unavailable (`undefined`).
- **Caveats:** Regional EU data-processing endpoints carry a `+10%` surcharge not modeled here.

## DeepSeek

- **Source:** https://api-docs.deepseek.com/quick_start/pricing
- **DeepSeek V4 Pro** (`deepseek-v4-pro`): Modeled conservatively at Peak rates: Input `$1.32`, Output `$3.96`, Cache hit `$0.044` (Off-peak is 50% lower: `$0.66` / `$1.98` / `$0.022`).
- **DeepSeek V4.1 Flash** (`deepseek-flash`): Modeled conservatively at Peak rates: Input `$0.30`, Output `$1.20`, Cache hit `$0.006` (Off-peak is 50% lower: `$0.15` / `$0.60` / `$0.003`).
- **Caveats:** DeepSeek legacy aliases (`deepseek-chat`, `deepseek-reasoner`) are retired. Peak hours apply weekdays `01:00–04:00` and `06:00–10:00 UTC` (excluding Chinese public holidays). Batch pricing is not documented and left unavailable.

## Groq

- **Source:** https://groq.com/pricing
- **Llama 3.3 70B Versatile** (`llama-3.3-70b-versatile`): Input `$0.59`, Output `$0.79`, Batch input `$0.295`, Batch output `$0.395` (50% Batch API discount). Prompt caching not modeled.
- **Llama 3.1 8B Instant** (`llama-3.1-8b-instant`): **Pricing unavailable** in `src/data/pricing.ts` — direct official `groq.com` list pricing could not be verified without relying on third-party aggregators (and some Groq tiers require Contact Sales).

## Remaining TODOs

- Confirm `llama-3.1-8b-instant` directly on `groq.com/pricing` or Groq console before adding a rate.
- Confirm whether `mistral-small-latest` is eligible for Mistral's 50% Batch API discount.
- Add optional time-of-day (peak vs. off-peak) modeling for DeepSeek and prompt-length tiering (>100k / >200k) for Anthropic/Gemini if needed in future iterations.
- Legacy unversioned model aliases (`Claude Sonnet`, `Gemini Pro`, `DeepSeek Chat`, etc.) remain unpriced if loaded from saved browser storage and show a clear warning.
