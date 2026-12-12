# Tests

Run all automated tests with:

```sh
npm test
```

All Day 3 tests use mocked provider responses and never require a real API key or make live network calls.

## Day 1 & Day 2 Suites

- `tests/workload-schema.test.ts`: Validates valid and invalid `Workload` records, zero vs. negative counts, non-integer inputs, percentage bounds (`0–100`), task/quality enums, and provider/model compatibility.
- `tests/cost-engine/engine.test.ts`: Uses synthetic fixture pricing (not researched provider rates) to test independent input/output token pricing, monthly/annual baseline costs, zero and large usage volumes, caching (`0%`, `60%`, `100%`, unsupported), batching (`0%`, `40%`, `100%`, unsupported, conservative non-stacking with cache), frontier and task-specific quality filtering, cost sorting and top-3 selection, weighted routing and unsupported task explanations, caching/batching on the switched model and anti-double-counting ledger invariant when all 5 levers fire, already-cheapest baseline, and portfolio totals with complete vs. incomplete pricing coverage.
- `tests/storage.test.ts`: Tests SSR safety when `window` is undefined, malformed JSON and non-array payloads, partial corruption tolerance, legacy model preservation via `loadPreservedWorkloads()`, and `localStorage.setItem` failure handling.

## Day 3 Suites (`tests/ai/`)

- `tests/ai/extraction-schema.test.ts`: Tests valid single- and multi-workload extraction payloads, rejection of empty/whitespace descriptions, rejection of descriptions exceeding `MAX_DESCRIPTION_LENGTH` (4,000 chars), preservation of `null` missing fields, and rejection of out-of-range AI outputs.
- `tests/ai/model-matcher.test.ts`: Tests unambiguous alias resolution, ambiguous family names (`"Claude Sonnet"`, `"Gemini Flash"`) requiring user choice, unpriced model preservation with warnings (`llama-3.1-8b-instant`), non-substitution of unsupported models (`"GPT-3.5 Turbo"`), and conflicting provider/model detection.
- `tests/ai/gemini-extractor.test.ts`: Tests provider selection (`gemini` default vs. `openai`), missing `GEMINI_API_KEY` (`503`), free-tier `429` / `RESOURCE_EXHAUSTED` quota handling, timeouts (`504`), invalid key, unavailable model, network failures, safety blocks and `MAX_TOKENS` truncation (`502`), `thought: true` part filtering, `thinkingConfig` configuration, `x-goog-api-key` header usage (not URL query params), and mocked Gemini structured output validation.
- `tests/ai/parse-workload-route.test.ts`: Tests the `POST` handler with mocked Gemini and OpenAI responses for `400` empty/oversized inputs, `503` missing API key fallback, `504` timeout handling, `502` malformed JSON and schema-invalid responses, `422` zero-workload descriptions, and `200` multi-workload extraction preserving `null` vague percentages and explicit numbers.
- `tests/ai/review-mapping.test.ts`: Tests keeping missing percentages blank instead of defaulting to `0`, requiring explicit confirmation of `inferredFields`, blocking ambiguous/unsupported models from canonical `Workload[]`, preserving existing workloads on append (never overwriting), and stale-results detection when a new workload is added after calculation.
