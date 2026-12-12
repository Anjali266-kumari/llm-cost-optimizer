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
