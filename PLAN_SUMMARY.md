# LockIn — Architecture & Decision Summary

Private 2-user (**Shabih** & **Shifa**) university discovery, application tracker, and relocation hub. Target cost: **$0–$2/mo**.

## Locked Stack & Source-of-Truth Docs
- **Stack:** Next.js (App Router, strict TS), Tailwind CSS, Supabase (PG 15+ `pg_trgm` + Auth + Realtime), Zod, Vercel.
- **AI SDK:** `@google/genai` + Google Search Grounding isolated in `src/lib/ai/gemini.ts` ONLY (never `@google/generative-ai`).
- **Docs:** `docs/schema.md` (DDL/RLS), `docs/contracts.md` (Zod/API/pipelines), `docs/milestones.md` (M1–M3 scope & checks).

## Locked Architectural Decisions
- **2-User Security Lock:** Public sign-up OFF; 2-slot `allowed_users` table + RESTRICTIVE RLS `allowlist_gate` on every table + server `requireAllowedUser()`. `anon` has zero grants. Service role restricted to seed script & FX cron.
- **Privacy Boundaries:** Shared read on `user_profiles`, assessments, visa rows, tracks, and checklists; owner-only write. `application_private_notes` is strictly owner-only (including `SELECT`) and excluded from Realtime. Never store portal passwords.
- **Offline-First Core (M1):** Tier 1 `pg_trgm` search (idempotent ROR v2 + Hipo seed; `data/seed/` gitignored), Tier 4 manual entry, shortlisting, dual tracks, and manual edits work with zero external AI calls and survive Gemini outages.
- **City Plans & `Not Applying` Invariant:** One `city_plans` row per `(country_id, city_id)`. `shortlist_university` RPC auto-attaches schools (`LI001` prompts city assignment for cityless Hipo rows) and creates a `not_started` track for the adder only. `not_applying` is excluded from active counts, alerts, and `my_active_applications`.
- **AI Quota & Grounding (M2–M3):** Billing-enabled Gemini project with Cloud budget alert + DB-enforced hard monthly cap (`ai_usage_log` + `reserve_ai_call`/`complete_ai_call` RPCs, default 300 calls / 3,000 grounded queries, `LI002`).
- **Zero Fabrication & Verification:** Unknown fields persist as `null` (`"Not found — add manually"`). Field-level Zod salvage discards bad fields without wiping cache. Verified atomic field groups (and relocation `field_provenance`) are never silently overwritten—conflicts stage in `pending_ai_update` for side-by-side approval.
- **URL Validation & FX:** Server-side `https://`-only, allowlist + SSRF-checked `HEAD`/`GET` (5s, ≤3 redirects) into `verified | needs_manual_link | unreachable` + Google search fallback. All amounts stored in original currency; daily USD `fx_rates` cron (`open.er-api.com` + `fawazahmed0` fallback) converts 150+ currencies at render time with `"as of"` date.

## Milestone Roadmap
1. **M1 — Offline Core:** Auth lock, DB/RLS, ROR+Hipo seed, Tier 1/4 discovery, City Plans cart, dual tracks, checklists, notes, Realtime.
2. **M2 — University Intelligence:** Module B refresh, Tier 3 lookup, `@google/genai` + quota cap, Zod salvage, URL validator, verified-lock diff UI.
3. **M3 — Relocation & Decision Tools:** Module C guides/visa, Tier 2 city scan, daily USD FX cron, Comparison Matrix, deadline alerts, mobile polish.
