# AGENTS.md

## Project & Stack
Private 2-user (**Shabih** & **Shifa**) university discovery, application tracker, and relocation hub. Target operating cost: **$0/month**.
- **Stack:** Next.js (App Router, TypeScript strict), Tailwind CSS, Supabase (PostgreSQL + `pg_trgm` + Auth + Realtime), Zod, Vercel.
- **AI SDK:** Use `@google/genai` with Google Search Grounding on server-side routes ONLY. **DO NOT** install or import the legacy `@google/generative-ai` package.

## Source-of-Truth Docs (Read Before Editing)
- `PLAN_SUMMARY.md` — Locked architectural decisions.
- `docs/schema.md` — Canonical PostgreSQL DDL and RLS policies.
- `docs/contracts.md` — Zod AI schemas, API/Server Action contracts, and seed/URL pipelines.
- `docs/milestones.md` — Active milestone scope and verification checklist.

## Commands
- Install: `npm install`
- Dev server: `npm run dev`
- Typecheck: `npx tsc --noEmit`
- Lint: `npm run lint`
- Test: `npm test`
- Build: `npm run build`
- Seed universities (idempotent): `npm run seed:universities`

## Security & Privacy (Non-Negotiable)
- **2-User Lock:** Public sign-up stays disabled. Enforce the 2-user allowlist in **both** server code and PostgreSQL RLS—never rely on client checks or display names.
- **No Hardcoded User Data:** Never hardcode either user's GPA, degree, nationality, passport, or budget in code or AI prompts; always load dynamically from `user_profiles`.
- **Private vs. Shared Boundaries:** Keep `user_profiles`, private notes, and `user_applications` write access scoped strictly to the owning user via RLS.
- **Secrets & Passwords:** Keep all AI/Supabase service-role keys strictly server-side (never `NEXT_PUBLIC_*`). Never store external university portal passwords—store portal URLs and application reference IDs only.

## Domain & Data Integrity Rules
- **Built for 2 Users:** Do NOT add multi-tenant SaaS abstractions, polymorphic audit tables, or speculative multi-provider AI wrappers.
- **City Plans:** `city_plans` are unique per normalized `(country_id, city_id)` and can hold multiple universities. Shortlisting a school auto-attaches it to its City Plan without forcing both users to apply.
- **`Not Applying` Invariant:** Exclude `Not Applying` rows from active application counts, progress bars, deadline alerts, and the `My Applications` view.
- **Zero Fabrication:** Unknown values must be persisted as `null` and rendered in the UI as `"Not found — add manually"`.
- **Verified-Field Protection:** Never silently overwrite keys listed in `verified_fields` during AI refreshes. Stage conflicting AI values in `pending_ai_update` for explicit user approval.
- **Offline / Outage Resilience:** Local Tier 1 search, Tier 4 manual entry, shortlisting, tracking, and editing MUST work with zero external AI calls and survive Gemini quota/network failures.

## AI Grounding & URL Validation
- Validate every AI response with Zod before persistence; discard malformed fields instead of crashing or overwriting valid cache.
- Require `source_urls[]` inside the validated JSON schema itself (do not rely solely on external grounding metadata).
- Validate AI-discovered admissions/program URLs server-side: `https://` only, hostname match against the official university domain or allowlisted centralized portals (e.g., UCAS, Uni-Assist, Studielink), `HEAD`/`GET` with 5s timeout and max 3 redirects. Classify as `verified | needs_manual_link | unreachable`, with a Google admissions search fallback link on failure.

## Milestone Workflow & Definition of Done
- Implement **only** the requested milestone in dependency order (`Database -> Backend -> Frontend`). Do not start the next milestone or invent tables outside `docs/schema.md`.
- Run `npx tsc --noEmit`, `npm run lint`, `npm test`, and `npm run build` after changes; fix all failures before reporting completion.
- Report exact files touched, commands run, and pass/fail status against the active milestone's Verification Checklist.
- Ask before installing new dependencies, running destructive DB resets, or pushing to remote.
