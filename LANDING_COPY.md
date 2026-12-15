# Landing Copy

> **Alignment:** Summarizes the copy currently implemented across the
> landing page, AI intake, results, and lead-capture forms.
> `src/app/page.tsx`, `src/components/NaturalLanguageIntake.tsx`, `src/components/results/OpportunityMessage.tsx`, `SaveReportForm.tsx`, `PriceAlertSignupForm.tsx`, and `RequestCallForm.tsx`.

## Hero & Primary Navigation

- **Nav links:** `How it works` · `My workloads` · `Trust & resources` · CTA: `Analyze my workload`
- **Eyebrow:** `LLM COST INTELLIGENCE`
- **Headline:** _Find out what your LLM stack is costing you._
- **Subheadline:** _Describe your AI workloads and explore deterministic estimates for model switching, prompt caching, batch processing, routing, and capacity discounts._
- **Primary CTA:** `Analyze my workload` | **Secondary link:** `Explore the workflow`
- **Trust micro-copy:** _No login required. Manual entries stay in your browser; optional AI extraction sends your submitted description to the configured AI provider (Google by default). Results are estimates and depend on the assumptions used._
- **Provider strip:** `BUILT FOR OpenAI · Anthropic · Google Gemini · Mistral · DeepSeek · Groq`

## Workflow & Trust Sections

1. **How It Works (`From raw usage to structured cost data`):**
   - _1. Describe workloads_ — Record provider, model, monthly requests, tokens, task type, and quality bar.
   - _2. Validate & persist_ — Entries validate into structured data and stay in browser storage.
   - _3. Calculate savings_ — Deterministic TypeScript models swaps, caching, batching, routing, and discounts without double counting.
2. **Trust (`Built for engineering trust`):** Explains independent input/output token pricing (`Model`, `Tokens`, `Repeated context`, `Delay tolerance`) and privacy guarantees (`Manual entries stay in browser · AI intake keys stay on server · No account required`).

## Intake, Results & Lead Capture Copy

- **AI Intake (`Describe your workload`):** _Tell us how you use LLMs. We'll extract the details for you to review._ Discloses Gemini Free Tier terms and warns users not to submit sensitive data (`ENABLE_PUBLIC_AI_EXTRACTION=true` on live Production with `gemini-3.5-flash-lite`; code defaults keep `ENABLE_PUBLIC_AI_EXTRACTION=false`, showing a disabled notice with manual fallback when unconfigured).
- **Results Headline & Disclaimer:** _Optimization results_ — _Results depend on your token/request inputs, published provider list prices, and modeling assumptions. The 20% Meterline committed-capacity discount is a fictional assignment assumption, not a verified offer._
- **Threshold Messaging:**
  - **> \$1,000/mo (complete, non-stale):** Shows `Request a call` with explicit note: _Submitting this form records a request only—it does not automatically book a meeting... Meterline is a fictional assignment company._
  - **< \$50/mo or efficient (complete):** Shows `Tell me when prices drop for my stack` disclosing that _Automated background price monitoring and alert emails are not active yet._
  - **Save Report (`Save and email my report`):** Discloses that report URLs are public (`anyone with the unique link`) while `email`, `company`, `role`, and `spend band` remain private.

## Copy Assumptions

- Developer buyers respond better to explicit caveats (unpriced exclusions, fictional discount disclosure, unbuilt-feature honesty) than inflated percentage claims.
