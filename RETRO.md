# Retrospective

> **Author Completion Required:** Sections marked **[TODO — User input required]** ask for your personal hours, engineering lessons, subjective reflections, and product decisions. Do not treat placeholder notes as personal experience; replace every `TODO` with your own observations.

## Verified Project Snapshot (Pre-Reflection Facts)

- **Stack implemented:** Next.js `16.5.1` (App Router), React `19.3.1`, TypeScript `6.0.3`, Zod `4.6.7`, Vitest `5.1.2`, Tailwind CSS v4, Supabase Postgres + RLS + `SECURITY DEFINER` RPCs (`001`, `002`, `003`), Resend email, and GitHub Actions CI (`.github/workflows/ci.yml`).
- **Automated test status:** `15` test files (`104` mocked unit, component, route, and security tests) passing via `npm test`.
- **Git commit cadence checked:** Repository currently contains `12` commits across **3 distinct local calendar days** (`2026-12-12`, `2026-12-13`, `2026-12-14` in `+0530`; **2 distinct UTC days**, `2026-12-12` and `2026-12-13`), which is below the 5-distinct-day requirement.
- **Unfinished / gated items:**
  - `ENABLE_PUBLIC_AI_EXTRACTION` remains `false` in production because the hard **\$5/day provider-spend guarantee** remains conditional/unresolved against Gemini schema-grammar token accounting and project-level free-tier quotas.
  - Price-drop waitlist signups store `{ provider, modelId }` and email, **but automated price monitoring and alert emails are not implemented**.
  - High-savings call requests record leads privately without calendar booking or a live sales desk (Meterline is fictional).
  - Catalog mid-tier/flagship gaps remain documented in `PRICING_SOURCES.md` (Mistral mid-tier, DeepSeek mid-tier, Groq Llama models moved to Enterprise / Contact Sales).
  - `README.md` still needs `>= 3` repository screenshots and a demo video link from you.

---

## Personal Hours & Effort Summary

- **Total hours worked:** **[TODO — User input required]**
- **Day-by-day breakdown:** **[TODO — fill `Hours worked` entries in `BUILD_LOG.md`]**

## What Went Well

- **[TODO — User input required: What technical or product choices worked best for you?]**
  - *(Codebase anchor you can reference if accurate to your experience: separating pure TypeScript cost math from UI and AI extraction kept `104` tests deterministic without live API keys; separating `public.reports` from `public.leads` / `call_requests` / `price_alert_signups` isolated PII.)*

## What Didn't Go Smoothly / Surprises

- **[TODO — User input required: What surprised you or slowed you down?]**
  - *(Verified technical incidents from repo history you may wish to reflect on: Next.js/Turbopack Windows `EACCES` child-process workaround in `next.config.ts`; Vercel initial legacy Next.js 7 detection fixed in `package.json`; Gemini extraction timeouts & strict `\$5/day` token/quota verification blockers keeping public AI disabled.)*

## Decisions Made (Personal Judgment)

1. **[TODO — User input required: Explain why you prioritized keeping manual entry + safety gates over enabling unverified public AI.]**
2. **[TODO — User input required: Explain your choice of Supabase + Resend stack.]**
3. **[TODO — User input required: Add 2–3 additional architectural or scope tradeoff decisions in your own words.]**

## What I Learned

- **[TODO — User input required: Technical, security, pricing, or product lessons learned from building Meterline.]**

## What I Would Do Differently Next Time

- **[TODO — User input required: What would you change in sequencing, scope, or architecture?]**
