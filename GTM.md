# Go-To-Market Plan (GTM)

> **Assignment Note:** Meterline is a fictional company and prototype built for this assignment. Target metrics and commercial motions below are unvalidated hypotheses, not observed traction.

## Ideal Customer Profile (ICP)

- **Primary buyer:** Engineering leads, founders, and AI product teams at seed-to-Series B startups spending **\$1,000–\$25,000/month** across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, or Groq.
- **Trigger pain:** Unpredictable token bills from defaulting to flagship models (`gpt-5.4`, `claude-opus-5-5`, `gemini-3.1-pro-preview`), uncached system prompts, synchronous batch-eligible jobs, and no side-by-side comparison across providers.

## Positioning

Meterline turns rough usage numbers—or plain-English descriptions—into a **transparent, deterministic savings breakdown** without requiring API keys, SDK installs, or account creation. Manual entries stay local in browser storage; public reports isolate lead PII from shareable results.

## Distribution Channels (Low-Budget Launch)

1. **Developer communities (Organic):** Launch walkthroughs on Hacker News ("Show HN"), Reddit (`r/LocalLLaMA`, `r/MachineLearning`), and engineering blogs highlighting deterministic anti-double-counting math and transparent pricing sources.
2. **Shareable public reports (Product-led loop):** Engineers email and share `/report/[reportId]` links (with savings Open Graph cards) internally with CTOs or finance reviewers to justify model downgrades, caching, and batching.
3. **Outbound benchmark tear-downs:** Publish teardown posts comparing real task costs (support chat, classification, RAG) across the six modeled providers.

## Conversion Funnel

1. **Free local calculator:** Immediate value on `/` with zero login barrier.
2. **Report capture (`/api/reports`):** Email-gated saved snapshot and shareable URL for stakeholder buy-in.
3. **Segmented next steps:**
   - **> \$1,000/mo savings (complete, non-stale):** Surfaces **Request a call** (`/api/call-requests`) for hypothetical capacity commitment leads.
   - **< \$50/mo or efficient stack:** Captures **Tell me when prices drop** waitlist signups (`/api/price-alerts`; automated alerts not yet built).

## Explicit Assumptions

- Assumes developers distrust opaque "AI says you save 80%" calculators and convert better when math, caveats, and source URLs are inspectable.
- Assumes the **20% committed-capacity discount** is a fictional assignment assumption; no live brokerage desk or reseller contracts exist yet.
- Assumes zero paid ad budget; customer acquisition relies on technical content and shared reports.
