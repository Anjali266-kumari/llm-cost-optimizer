# Landing Copy

> **Alignment:** Reflects the exact copy currently implemented across `src/app/page.tsx`, `src/components/NaturalLanguageIntake.tsx`, `src/components/results/OpportunityMessage.tsx`, `SaveReportForm.tsx`, `PriceAlertSignupForm.tsx`, and `RequestCallForm.tsx`.

## Hero & Primary Navigation

- **Nav links:** `How it works` · `My workloads` · `Trust & resources` · CTA: `Analyze my workload`
- **Eyebrow:** `LLM COST INTELLIGENCE`
- **Headline:** *Find out what your LLM stack is costing you.*
- **Subheadline:** *Describe your AI workloads and explore deterministic estimates for model switching, prompt caching, batch processing, routing, and capacity discounts.*
- **Primary CTA:** `Analyze my workload` | **Secondary link:** `Explore the workflow`
- **Trust micro-copy:** *No login required. Manual entries stay in your browser; optional AI extraction sends your submitted description to the configured AI provider (Google by default). Results are estimates and depend on the assumptions used.*
- **Provider strip:** `BUILT FOR OpenAI · Anthropic · Google Gemini · Mistral · DeepSeek · Groq`

## Workflow & Trust Sections

1. **How It Works (`From raw usage to structured cost data`):**
   - *1. Describe workloads* — Record provider, model, monthly requests, tokens, task type, and quality bar.
   - *2. Validate & persist* — Entries validate into structured data and stay in browser storage.
   - *3. Calculate savings* — Deterministic TypeScript models swaps, caching, batching, routing, and discounts without double counting.
2. **Trust (`Built for engineering trust`):** Explains independent input/output token pricing (`Model`, `Tokens`, `Repeated context`, `Delay tolerance`) and privacy guarantees (`Manual entries stay in browser · AI intake keys stay on server · No account required`).

## Intake, Results & Lead Capture Copy

- **AI Intake (`Describe your workload`):** *Tell us how you use LLMs. We'll extract the details for you to review.* Discloses Gemini Free Tier terms and warns users not to submit sensitive data (`ENABLE_PUBLIC_AI_EXTRACTION=true` on live Production with `gemini-3.5-flash-lite`; code defaults keep `ENABLE_PUBLIC_AI_EXTRACTION=false`, showing a disabled notice with manual fallback when unconfigured).
- **Results Headline & Disclaimer:** *Optimization results* — *Results depend on your token/request inputs, published provider list prices, and modeling assumptions. The 20% Meterline committed-capacity discount is a fictional assignment assumption, not a verified offer.*
- **Threshold Messaging:**
  - **> \$1,000/mo (complete, non-stale):** Shows `Request a call` with explicit note: *Submitting this form records a request only—it does not automatically book a meeting... Meterline is a fictional assignment company.*
  - **< \$50/mo or efficient (complete):** Shows `Tell me when prices drop for my stack` disclosing that *Automated background price monitoring and alert emails are not active yet.*
  - **Save Report (`Save and email my report`):** Discloses that report URLs are public (`anyone with the unique link`) while `email`, `company`, `role`, and `spend band` remain private.

## Copy Assumptions

- Developer buyers respond better to explicit caveats (unpriced exclusions, fictional discount disclosure, unbuilt-feature honesty) than inflated percentage claims.
