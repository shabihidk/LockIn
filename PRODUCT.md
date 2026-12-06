# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Strictly two allowlisted individuals — **Shabih** and **Shifa** — jointly researching universities abroad, managing independent degree applications, and coordinating relocation to shared cities.
- **Non-users:** Public visitors and third-party tenants are explicitly excluded; public sign-up is disabled and every database table enforces a 2-slot allowlist gate.

## Product Purpose

LockIn is a private 2-user university discovery, application tracking, and relocation decision hub built to run at **$0/month**. It lets Shabih and Shifa search global institutions offline, enrich schools and relocation guides via a Tavily search-first + free-tier Gemini extraction pipeline without risking hallucinated facts or silent overwrites, coordinate shared City Plans while maintaining independent application tracks and private notes, compare shortlisted options in their own reference currencies, and store/share application documents. Success means making high-stakes admissions and relocation decisions from verified, transparent data without spreadsheets, broken portal links, or surprise API costs.

## Positioning

Unlike generic project trackers, public university aggregators, or ungrounded AI chat tools, LockIn combines:
- An **offline-first global university catalog** (~40k+ seeded ROR v2 + Hipo institutions searchable via `pg_trgm`) that works with zero AI calls and survives both Tavily and Gemini outages.
- **Shared City Plans paired with independent per-user tracks**: shortlisting a school auto-attaches it to a single normalized `(country, city)` plan for joint relocation planning without forcing both users to apply, while `Not Applying` rows stay strictly excluded from active counts, progress bars, deadline alerts, combined tuition, and `My Applications`.
- **Verified-field protection and zero-fabrication AI**: Tavily search-first + free-tier Gemini extraction refreshes undergo field-level Zod salvage, server-side official/portal URL validation with Google search fallbacks, and atomic `verified_fields` locking that stages conflicting AI values in `pending_ai_update` for side-by-side approval instead of silently overwriting trusted entries.

## Operating Context

- **Device usage:** Equal split between **desktop and mobile** across the entire workflow — both environments must support full-depth discovery, university intelligence review, relocation research, City Plans coordination, application tracking, side-by-side comparison, settings, and document management.
- **Core routes & workflows:**
  - `/login` — Email/password sign-in only (no sign-up UI).
  - `/my-applications` — Caller's active tracks (strictly excluding `Not Applying`), sorted by nearest deadline, with deadline alerts/countdowns, inline checklists, owner-only private notes, and track editor.
  - `/city-plans` — Shared `Country → City Plan → Shortlisted Universities` board showing both users' statuses, intakes, deadlines, shared/transit notes, independent `"Start My Track"` / `"Mark Not Applying"` actions, filters, and live cross-browser sync via Supabase Realtime.
  - `/discover` — 4-tier discovery funnel: Tier 1 instant offline `pg_trgm` fuzzy search, Tier 2 AI live city web scan (suggested when Tier 1 returns `< 5` hits), Tier 3 direct AI lookup by university name or official URL, Tier 4 manual entry, plus city assignment (`SetCityDialog`) for cityless seeded rows.
  - `/universities/[id]` — Institutional profile with selectable degree programs (`ProgramPicker`), manual inline edits, `"Fetch / Refresh Live Data"` live web intelligence refresh (Tavily search-first + free-tier Gemini extraction), dual tailored profile assessments (dynamically loaded from `user_profiles`), atomic verified-field locks + side-by-side conflict approval (`PendingDiffModal`), validated official/portal URL badges (`verified | needs_manual_link | unreachable`) with Google search fallback, and shared **Country & City Relocation Tab** (post-study work permits, work rights/wages, PR/citizenship timelines, city living costs, and per-user passport-specific visa & financial proof rules with `official_rule` vs `estimate` provenance).
  - `/compare` — Side-by-side Comparison Matrix of shortlisted universities and City Plans (individual and combined annual tuition, monthly living cost converted to preferred reference currency with FX `"as of"` date, PSW duration, PR/citizenship years, eligibility tags).
  - `/settings` — Dynamic `user_profiles` editor (academic, passport, budget, preferred reference currency), monthly AI quota meter, and private **Documents Vault** (`user_documents` for CV/resume, transcripts, SOP, LOR, English tests, passport/ID, with per-document opt-in partner sharing).
- **Privacy & external portals:** `application_private_notes` is strictly owner-only (never shared, excluded from Realtime and AI prompts). External university portals are tracked by URL and application reference ID only — external portal passwords are never stored.

## Capabilities and Constraints

- **Shipped scope:** Offline Core (M1), Universal University Intelligence (M2), Relocation Hub, City Scan & Decision Tools (M3), and Private/Shareable Documents Vault (`user_documents`).
- **2-user security lock:** 2-slot `allowed_users` table, RESTRICTIVE `allowlist_gate` RLS on every table, server-side `requireAllowedUser()`, zero `anon` grants, no multi-tenant SaaS abstractions.
- **Operating cost & quota bounds:** Target **$0/month**; live web intelligence runs via a Tavily search-first + free-tier Gemini extraction pipeline (resilient to both Tavily and Gemini outages) with a DB-enforced monthly AI quota cap (default 300 calls / 3,000 grounded queries) plus 12-hour refresh cooldown; `@google/genai` isolated strictly server-side in `src/lib/ai/gemini.ts`.
- **Dynamic user data only:** Never hardcode either user's GPA, degree, nationality, passport, or budget in code, UI copy, or AI prompts; always load from `user_profiles`.
- **Zero fabrication:** Unknown values persist as `null` and render verbatim as `"Not found — add manually"` (never `$0` or invented defaults).
- **Verified-field & provenance locks:** AI `null` never wipes cached non-null data; verified atomic field groups and relocation `field_provenance` (`official_rule` vs `estimate`) are never silently overwritten during refreshes.
- **URL safety:** AI-discovered admissions/program URLs are validated server-side (`https://`-only, official domain or allowlisted centralized portal such as UCAS/Uni-Assist/Studielink, SSRF-checked, 5s timeout, max 3 redirects) with a Google admissions search fallback link on failure.
- **Multi-currency FX:** Monetary values are stored in original currency and converted at render time via daily USD-pivot `fx_rates` (`open.er-api.com` + `fawazahmed0` fallback) displaying the `"as of"` date and attribution.
- **`Not Applying` invariant:** Strictly excluded from active counts, progress bars, deadline alerts, combined tuition, and `My Applications`.
- **Canonical domain terminology:** `City Plan`, `My Applications`, `Shared City Plans`, `Not Applying`, `Verified`, `official_rule` / `estimate`, `Not found — add manually`, `Documents Vault`.

## Brand Commitments

- **Name:** **LockIn**.
- **Voice:** Factual, concise, evidence-grounded, and candid about uncertainty — no marketing hype, filler, or fabricated confidence.
- **Visual/asset status:** No binding logo, typography, color palette, or legacy design assets to carry forward. The current visual design is intentionally slated for full replacement from scratch in later design work.

## Evidence on Hand

- **Canonical product & engineering docs:** `PLAN_SUMMARY.md`, `AGENTS.md`, `docs/schema.md`, `docs/contracts.md`, `docs/milestones.md`.
- **Seed pipeline:** `scripts/seed-universities.ts` (idempotent ROR v2 + Hipo ingestion from gitignored `data/seed/`).
- **Working application & test suites:** Full Next.js App Router frontend, server actions, live AI intelligence routes, FX cron, and Vitest/SQL verification suites under `src/` and `supabase/`.
- **Absences not to fabricate:** No public testimonials, customer counts, press quotes, bespoke brand photography/illustrations, or hardcoded personal academic/passport/budget figures for Shabih or Shifa.

## Product Principles

1. **Truth over completeness:** Prefer explicit `"Not found — add manually"`, clickable `source_urls[]`, `official_rule` vs `estimate` provenance, and FX `"as of"` dates over guessed or defaulted numbers.
2. **Human verification outranks AI:** Once verified, facts are locked against silent AI overwrites; conflicting AI updates are staged for side-by-side user approval.
3. **Shared city coordination, independent application sovereignty:** Shabih and Shifa share city-level research and shortlists while owning separate tracks, private notes, documents, and the freedom to mark `Not Applying` without skewing active metrics or alerts.
4. **Offline-first, outage-resilient core:** Searching seeded universities, manual entry, shortlisting, tracking, checklists, and edits must stay fast and dependable at $0/month even when AI quota is exhausted or Tavily and/or Gemini are unreachable.
5. **Full-workflow parity across desktop and mobile:** Desktop and phone are equally primary across every workflow — mobile is not a stripped-down companion view.
