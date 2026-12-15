## Day 1 — 2026-12-11

**Hours worked:** 4 hours

**Shipped today:**
- Built the landing page and workload input form.
- Added validation for workload details and saved form data in the browser.
- Built the first version of the cost engine and model recommendations.
- Added calculations for model switching, prompt caching, batching,
  routing, and the hypothetical Meterline discount.
- Added tests for the cost engine and workload validation.

**Learned:**
- I learned how request volume and token counts can be used to estimate
  the monthly cost of an LLM workload.
- I learned why optimization savings must be calculated in sequence
  to avoid counting the same savings twice.

**Stuck on:**
- I encountered a Next.js build issue on Windows and investigated the
  configuration needed to get the build working.

**Tomorrow:**
- Build the plain-English workload intake and improve the results page.


## Day 2 — 2026-12-12

**Hours worked:** 6 hours

**Shipped today:**
- Added plain-English workload input using Gemini.
- Added structured-output validation and a review screen so users can
  check inferred or missing values before calculating costs.
- Added a manual-entry fallback for AI errors.
- Built the results page with savings summaries, model comparisons,
  charts, assumptions, and pricing warnings.
- Added Supabase storage for reports and leads.
- Added the public report page, email delivery, rate limiting, and an
  internal daily AI budget reservation.
- Added tests for AI extraction, reports, results, and security controls.

**Learned:**
- I learned why AI-generated output should be validated and reviewed
  before it is used in calculations.
- I learned how a saved report can have a public version while keeping
  the user's contact information private.

**Stuck on:**
- I spent time understanding how to protect the AI endpoint and what
  a daily spending limit can and cannot guarantee.

**Tomorrow:**
- Test the deployed app and improve the experience for users with
  low or high estimated savings.


## Day 3 — 2026-12-13

**Hours worked:** 5 hours

**Shipped today:**
- Added a price-alert waitlist for users with low estimated savings.
- Added a call-request form for users with high estimated savings.
- Applied the related Supabase migrations and tested that both forms
  saved records successfully.
- Tested duplicate prevention, missing-price warnings, and private
  database access.
- Added GitHub Actions checks for linting, type-checking, and tests.
- Tested the deployed website and checked its mobile Lighthouse scores.

**Learned:**
- I learned the difference between recording a call request and
  actually scheduling a meeting.
- I learned that a price-alert waitlist must clearly say when automatic
  monitoring and emails are not active.
- I learned how GitHub Actions can run checks after code is pushed.

**Stuck on:**
- I needed to understand why an anonymous database query returned
  "permission denied" and confirmed that it was the expected result
  for private tables.
- I investigated Gemini timeouts during extraction.

**Tomorrow:**
- Review provider prices and model tiers, then continue testing AI
  extraction and deployment safety.


## Day 4 — 2026-12-14

**Hours worked:** 6 hours
**Shipped today:**
- Reviewed provider pricing sources and documented pricing conditions
  and gaps in the model catalog.
- Added Ministral 3 3B and updated model-matching and pricing tests.
- Improved Supabase timeout handling and bounded the AI route's total
  execution time while keeping rate-limit and budget checks fail-closed.
- Added support for Gemini 3.5 Flash Lite with an expiring pricing ceiling.
- Tested AI extraction locally and on a protected Vercel Preview.
- Pushed the tested changes to `main` and checked the Production
  deployment and GitHub Actions.
- Prepared the remaining engineering and business-document drafts.

**Learned:**
- I learned that a budget alert or application-side reservation is not
  the same as an unconditional provider-enforced spending cap.
- I learned why provider prices, model availability, and quality-tier
  assumptions need sources and periodic review.
- I learned how a separate Preview deployment can be used to test
  changes before they reach the live site.

**Stuck on:**
- Gemini extraction timed out in some local and Preview tests.
  I compared the request settings and tested an alternative model.
- Supabase rate limiting returned an error during one local test,
  so I investigated the connection and timeout handling.

**Tomorrow:**
- Complete my personal reflections, add screenshots and a demo video,
  conduct user interviews, and review the final submission requirements.


## Day 5 — 2026-12-15

**Hours worked:** 3 hours

**Shipped today:**

- Updated the README to explain the report-email limitation.
- Fixed the issue where optimization results disappeared after opening a
  saved report and returning to the app.
- Added a warning when pricing changes or expires after a calculation.
- Removed the BETA label, made the navbar sticky, and increased the
  heading and text sizes.
- Added three screenshots and a demo video link to the README.
- Reviewed the submission documents and updated the AI configuration
  details and test count.
- Completed my personal reflections and reviewed the final submission
  requirements.

**Learned:**

- I learned that information displayed on a page can disappear when
  navigating away if it is not saved and restored.
- I learned why saved results need a warning when pricing changes.
- I learned how to add screenshots and a shareable video link to a
  GitHub README.

**Stuck on:**

- I spent time understanding why the optimization results disappeared
  after returning from a saved report.
- I also checked why report emails were not reaching other addresses
  and found that the testing sender had a recipient restriction.

**Tomorrow:**

- Complete any remaining submission checks and review the customer
  interview notes.