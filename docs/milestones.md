# docs/milestones.md — Milestone Scope, Task Breakdown & Verification Gates

> **Status:** Locked (Phase 3 sign-off, 2026-12-05). Implement **only** the requested milestone in strict dependency order (`Database → Backend → Frontend`). Do not start the next milestone or invent tables outside [docs/schema.md](./schema.md).
> **Definition of Done (Every Milestone):** Run `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, and `pnpm build` with zero failures, and verify every item in the active milestone's Verification Checklist.

---

## Milestone 1 — Offline Core (Zero External AI Dependency)

### Objective & Exit State
Both Shabih and Shifa can log in under a strict 2-user lock, configure their dynamic academic/passport/budget profiles, search ~40k+ seeded universities offline via `pg_trgm` fuzzy matching, add missing schools manually, shortlist universities into auto-created shared **City Plans** (including assigning a city to cityless Hipo rows), manage independent application tracks (`Not Applying` excluded from active views/counts), checklists, private notes, and shared notes, and see live cross-browser updates via Supabase Realtime—**with zero external AI or Hipo runtime API calls**.

### Ordered Task Breakdown (`Database → Backend → Frontend`)

#### Layer 1 — Project Scaffold & Database *(Sequential)*
1. **[Sequential] Bootstrap Next.js + Tooling:** Initialize Next.js (App Router, strict TypeScript), Tailwind CSS, Zod, `@supabase/ssr`, `@supabase/supabase-js`, Vitest, ESLint, `.env.example` (no secrets), `.gitignore` (explicitly including `data/seed/` so raw ROR v2 / Hipo dumps are never committed to Git), and `pnpm` scripts (`dev`, `lint`, `test`, `build`, `seed:universities`).
2. **[Sequential] Author Canonical SQL Migration:** Create `supabase/migrations/0001_initial_schema.sql` directly from `docs/schema.md` (extensions, enums, tables, triggers, `shortlist_university` + quota RPCs with `REVOKE/GRANT` hardening, `my_active_applications` view, RLS restrictive allowlist gate + policies, Realtime publication). Generate `src/lib/db/types.ts`.
3. **[Sequential] DB Security & Trigger Verification Suite:** Add SQL test suite (`supabase/tests/rls_and_triggers.sql`) impersonating User 1, User 2, and Outsider JWTs to verify all RLS boundaries, `LI001` (`CITY_REQUIRED`), `LI003` (`PROGRAM_MISMATCH`), `my_active_applications` view, and 2-slot `allowed_users` cap.
4. **[Sequential] ROR v2 + Hipo Idempotent Seed Pipeline:** Implement `scripts/seed-universities.ts` reading local snapshots from gitignored `data/seed/` (with an explicit opt-in `--download` flag or helper script to fetch ROR v2 + Hipo snapshots cleanly without committing raw dumps), performing ROR primary → Hipo domain/name/cityless merge, batched upserts, `--dry-run` report, and deduplication unit tests.

#### Layer 2 — Backend Auth, Actions & Keep-Alive *(Parallel after Layer 1)*
5. **[Sequential] Supabase Clients & 2-User Auth Gate:** Implement `src/lib/supabase/{client,server,admin}.ts`, `requireAllowedUser()`, `src/middleware.ts` (session refresh + allowlist enforcement, redirect unauthenticated/non-allowlisted to `/login`), and `src/app/auth/callback/route.ts`.
6. **[Parallel Group A — Server Actions]:**
   - `src/actions/profile.ts` (`updateProfile`, Zod-validated GPA scales/dates/currencies).
   - `src/actions/universities.ts` (`createManualUniversity`, `setUniversityCity`, `addCustomProgram`, `updateManualField`, Tier 1 fuzzy search query helper).
   - `src/actions/shortlist.ts` (`shortlistUniversity` via `shortlist_university` RPC catching `LI001`, `setCityAndShortlist`, `removeShortlistItem` chaining `.delete().eq("id", id).select("id")` to distinguish `PARTNER_ACTIVE_TRACK` vs `NOT_FOUND`, `updateCityPlan`, `updateShortlistItem`).
   - `src/actions/applications.ts` (`upsertMyApplication` mapping `LI003`, `deleteMyApplication`, checklist toggle/add/delete, `savePrivateNotes`).
7. **[Parallel Group A — Health Route]:** Implement `src/app/api/health/route.ts` (`select 1` keep-alive for Supabase Free 7-day pause prevention).

#### Layer 3 — Frontend UI & Realtime *(Parallel after Layer 2)*
8. **[Sequential] Auth & App Shell:** Build `/login` (email/password only, no sign-up UI), `(app)/layout.tsx` (navigation shell, Realtime subscription provider on `city_plans`, `shortlist_items`, `user_applications`, `application_checklists`), `/page.tsx` redirect, and shared `src/components/ui/*` primitives (including `EmptyNull` rendering `"Not found — add manually"`).
9. **[Parallel Group B — Core Views]:**
   - `/settings`: Editable `user_profiles` form (all fields dynamic, zero hardcoded user data).
   - `/discover`: Tier 1 instant `pg_trgm` search (by university, alias, acronym, city, country), `UniversityCard`, Tier 4 `+ Add Custom University` modal, and `SetCityDialog` (triggered on `LI001` when shortlisting cityless Hipo rows).
   - `/universities/[id]`: Offline institutional profile view with manual inline editing, `ProgramPicker` (add/view custom degrees), `"Add to Shortlist"` button, and placeholder banners for M2 AI / M3 Relocation tabs.
   - `/my-applications` (View 1): Active tracks for authenticated user (strictly excluding `Not Applying`), sorted by nearest deadline, inline checklist toggles, private notes box, and edit drawer.
   - `/city-plans` (View 2): `Country → City Plan → Shortlisted Universities` cards showing both users' statuses/intakes/deadlines, shared notes, independent `"Start My Track"` / `"Mark Not Applying"` actions, and Realtime updates.

### Verification Checklist
- **Automated Commands:** `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm build`.
- **Automated DB & Unit Tests (Positive + Negative):**
  - [ ] Outsider JWT gets `0` rows on every table and `42501` (`NOT_ALLOWED`) on `shortlist_university` / quota RPCs; `anon` has zero table grants.
  - [ ] Inserting a 3rd row into `allowed_users` fails `slot in (1, 2)` constraint.
  - [ ] User A cannot read or write User B's `application_private_notes`, and cannot `UPDATE`/`DELETE` User B's `user_profiles`, `user_applications`, or `application_checklists`.
  - [ ] `removeShortlistItem` returns `{ ok: false, code: "PARTNER_ACTIVE_TRACK" }` when partner has an active track, `{ ok: false, code: "NOT_FOUND" }` for a missing ID, and succeeds when partner has no track or `not_applying`.
  - [ ] `Not Applying` rows are excluded from `my_active_applications`, active counts, and progress bars.
  - [ ] Shortlisting a cityless university (`city_id = null`) returns `{ ok: false, code: "CITY_REQUIRED" }` (`LI001`); assigning city + retrying creates/reuses exactly one `city_plans` row and creates a `not_started` track for the adder only (partner untouched).
  - [ ] Seed deduplicator unit tests pass (ROR primary, Hipo domain match, Hipo name match, cityless insert); running `pnpm run seed:universities` twice yields `0` net row growth and preserves manual/AI fields; `data/seed/` is gitignored.
- **Manual Verification:**
  - [ ] Public sign-up is disabled in Supabase Auth; both allowlisted accounts sign in and update Settings.
  - [ ] Two-browser Realtime test: shortlisting, status change, and checklist toggle sync in `< 1s`; private notes typed in Browser A never appear in Browser B or WebSocket payloads.
  - [ ] With `GEMINI_API_KEY` unset, all M1 flows (search, manual add, shortlist, track, edit) work with zero errors.

### Exact Files to Create / Touch
- `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`, `src/middleware.ts`
- `supabase/migrations/0001_initial_schema.sql`, `supabase/tests/rls_and_triggers.sql`
- `scripts/seed-universities.ts`, `scripts/__tests__/seed-dedupe.test.ts`
- `src/lib/db/types.ts`, `src/lib/supabase/{client,server,admin}.ts`, `src/lib/validation/common.ts`
- `src/actions/{profile,universities,shortlist,applications}.ts`
- `src/app/layout.tsx`, `src/app/globals.css`, `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/api/health/route.ts`
- `src/app/(app)/{layout,page}.tsx`, `src/app/(app)/discover/page.tsx`, `src/app/(app)/universities/[id]/page.tsx`, `src/app/(app)/my-applications/page.tsx`, `src/app/(app)/city-plans/page.tsx`, `src/app/(app)/settings/page.tsx`
- `src/components/ui/*`, `src/components/discover/{SearchBar,UniversityCard,ManualAddModal,SetCityDialog}.tsx`, `src/components/university/ProgramPicker.tsx`, `src/components/board/{MyApplicationsList,CityPlanCard,TrackDrawer,ChecklistPanel,PrivateNotesBox}.tsx`

---

## Milestone 2 — Universal University Intelligence

### Objective & Exit State
Either user can click **"Fetch / Refresh Live Data"** on any university page to populate official admissions URLs, portals, intakes, fees, selectable degrees, and separate tailored assessments for both Shabih and Shifa (dynamically loaded from `user_profiles`), or run a **Tier 3 Direct Lookup** by university name or official URL. Every AI output is field-level Zod-salvaged, URL-validated server-side with Google search fallbacks, protected by atomic `verified_fields` locks + side-by-side conflict approval, and hard-capped monthly via `ai_usage_log`—degrading cleanly on quota exhaustion or Gemini outage without losing cached data.

### Ordered Task Breakdown (`Database → Backend → Frontend`)

#### Layer 1 — Database Quota Verification *(Sequential)*
1. **[Sequential] Quota RPC & Concurrency Tests:** Add `supabase/tests/ai_quota.sql` verifying `reserve_ai_call` atomic cap enforcement (`LI002` at 300 calls or 3,000 grounded queries), `complete_ai_call` ownership check (`LI004`), `ai_quota_status` accuracy, and rejection of direct client `INSERT`/`UPDATE`/`DELETE` on `ai_usage_log`.

#### Layer 2 — AI Core, URL Validator, Merge Engine & Routes *(Parallel where independent)*
2. **[Parallel Group A — Core Libraries]:**
   - `src/lib/ai/gemini.ts` — ONLY file importing `@google/genai` (strictly NO `@google/generative-ai`), supporting Google Search Grounding + JSON Schema with markdown-fence fallback, 45s abort timeout, and extraction of `groundingMetadata.webSearchQueries.length` + token counts.
   - `src/lib/ai/schemas/{common,direct-lookup,university-intel}.ts` — Zod schemas with bounds and in-schema `source_urls[]`.
   - `src/lib/url/{portal-allowlist,validator}.ts` — `https://`-only, domain/portal allowlist, pre-fetch & per-hop DNS SSRF blocking, `HEAD`→`GET` 5s / max-3-redirect probe, `verified | needs_manual_link | unreachable`, and `buildAdmissionsFallbackUrl`.
   - `src/lib/ai/verified-merge.ts` — atomic field-group locking (`mergeAiUpdate`), zero-wipe on AI `null`, conflict staging/resolution.
3. **[Sequential] Partial-Parse, Prompts & Job Wrapper:**
   - `src/lib/ai/partial-parse.ts` (`salvageObject` with atomic pair handling + hallucinated `user_id` stripping).
   - `src/lib/ai/prompts.ts` (dynamic `user_profiles` serializer—never hardcodes user stats; never includes private notes).
   - `src/lib/ai/runner.ts` (`runGroundedAiJob`: `requireAllowedUser` → 12h cooldown → `reserve_ai_call` → Gemini → salvage → URL validation → `mergeAiUpdate` → persist → `complete_ai_call` in `finally`).
4. **[Parallel Group B — Route Handlers & Server Actions]:**
   - `src/app/api/ai/university/refresh/route.ts` (`maxDuration = 60`).
   - `src/app/api/ai/university/lookup/route.ts` (`maxDuration = 60`, dedupes by domain/`(country, name_norm)`, creates city `source='ai_lookup'` if needed).
   - `src/actions/verification.ts` (`toggleVerifiedField`, `resolvePendingUpdate`) + add `revalidateUrl` to `src/actions/universities.ts`.

#### Layer 3 — Frontend AI UX *(Parallel after Layer 2)*
5. **[Parallel Group C — University Intelligence & Lookup UI]:**
   - `src/components/university/{ProfileAssessments,VerifiedBadge,LinkStatusBadge,PendingDiffModal}.tsx`: dual assessment cards (with stale badge when `profile_version_used < profile_version`), `"Fetch / Refresh Live Data"` button (showing cooldown/partial-parse/quota banners), atomic verified-lock toggles, side-by-side Approve/Dismiss conflict modal, link status badges with Google admissions fallback link and manual `"Re-check Link"`.
   - `src/components/discover/LookupDialog.tsx`: Tier 3 `"Lookup Any University (Name or URL)"` on `/discover` redirecting to `/universities/[id]`.
   - Wire AI monthly quota meter into `(app)/layout.tsx` and `/settings`.

### Verification Checklist
- **Automated Commands:** `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm build`.
- **Automated Unit, Security & Negative Tests:**
  - [ ] Dependency guard: verify `@google/generative-ai` is absent from `package.json` and codebase; `@google/genai` is imported ONLY in `src/lib/ai/gemini.ts`.
  - [ ] Partial-parse unit tests: invalid currency drops only the atomic `(amount, currency)` pair; invalid `program_url` drops only that URL; hallucinated `user_id` is stripped; 0 surviving fields aborts without wiping valid cache.
  - [ ] `mergeAiUpdate` unit tests: verified atomic field group (`tuition_annual_amount` + `tuition_currency`) is NEVER overwritten on refresh and is staged in `pending_ai_update`; AI `null` never wipes existing non-null value; Accept updates columns + retains lock; Dismiss clears staged conflict.
  - [ ] URL validator unit tests: rejects `http://`, rejects non-allowlisted hosts with zero network call, blocks SSRF private IPs (`127.0.0.1`, `169.254.169.254`, `10.0.0.1`, `::1`), caps redirects at 3, maps `403/429` bot-wall → `needs_manual_link`, `404/timeout` → `unreachable`, generates Google search fallback URL.
  - [ ] Quota SQL/integration test: hitting `ai_usage_log` monthly cap returns `LI002` (`AI_QUOTA_EXCEEDED`); direct client insert into `ai_usage_log` fails RLS.
  - [ ] Outage simulation test: mocked Gemini `429` / 45s timeout logs `failed`/`timeout` via `complete_ai_call` in `finally`, leaves Postgres cache intact, and returns typed graceful error.
- **Manual Verification:**
  - [ ] Live Fetch/Refresh populates shared facts + both users' tailored assessments with clickable `source_urls[]`.
  - [ ] Lock tuition → trigger Refresh with conflicting value → review side-by-side diff modal → verify Accept/Dismiss behavior.
  - [ ] Tier 3 lookup by URL creates/dedupes record and opens its detail page.

### Exact Files to Create / Touch
- **New:** `supabase/tests/ai_quota.sql`, `src/lib/ai/{gemini,prompts,partial-parse,verified-merge,runner}.ts`, `src/lib/ai/schemas/{common,direct-lookup,university-intel}.ts`, `src/lib/url/{portal-allowlist,validator}.ts`, `src/app/api/ai/university/{refresh,lookup}/route.ts`, `src/actions/verification.ts`, `src/components/university/{ProfileAssessments,VerifiedBadge,LinkStatusBadge,PendingDiffModal}.tsx`, `src/components/discover/LookupDialog.tsx`, `src/lib/ai/__tests__/{partial-parse,verified-merge,runner}.test.ts`, `src/lib/url/__tests__/validator.test.ts`
- **Modify:** `package.json` (add `@google/genai` after user confirmation), `src/actions/universities.ts` (add `revalidateUrl`), `src/app/(app)/{layout,discover/page,universities/[id]/page,settings/page}.tsx`

---

## Milestone 3 — Relocation Hub, City Scan & Decision Tools

### Objective & Exit State
Every university page and City Plan card provides a shared, cached **Country & City Relocation Tab** (post-study work permits, work rights/wages, PR/passport timelines, city living costs, and per-user passport-specific visa & financial proof rules) with `official_rule` vs `estimate` provenance and verified-field protection. Users can run **Tier 2 Live City Web Scans** when Tier 1 returns `< 5` schools, view all monetary figures converted to their preferred reference currency (including PKR, AED, EUR, etc.) using daily USD FX rates, and compare shortlisted universities/City Plans side-by-side in the **Comparison Matrix**, with deadline alerts, dashboard filters, and mobile polish.

### Ordered Task Breakdown (`Database → Backend → Frontend`)

#### Layer 1 — Database Checks *(Sequential)*
1. **[Sequential] Relocation & City-Scan SQL Tests:** Add `supabase/tests/relocation_and_city_scan.sql` verifying `cities` RLS allows authenticated `source in ('ai_lookup', 'ai_city_scan')` inserts while blocking seeded city updates, and verifying `city_relocation_guides` / `country_visa_assessments` `CHECK` constraints.

#### Layer 2 — FX Pipeline, Relocation & City Scan Routes *(Parallel after Layer 1)*
2. **[Parallel Group A — Libraries & Schemas]:**
   - `src/lib/ai/schemas/{city-scan,relocation}.ts` (including all 4 Contract D `.refine()` constraints).
   - Extend `src/lib/ai/partial-parse.ts` and `src/lib/ai/verified-merge.ts` with Contract D atomic groups and **provenance-aware staging** (preserving `field_provenance[col]` on verified fields and staging `proposed_provenance` in `pending_ai_update`).
   - `src/lib/fx/convert.ts` (pure USD-pivot conversion `amount / rate(A) * rate(B)`, graceful fallback when rate missing, `"as of YYYY-MM-DD"` + attribution formatter).
3. **[Parallel Group B — API Routes & Cron Config]:**
   - `src/app/api/cron/fx/route.ts` (`Authorization: Bearer $CRON_SECRET`, fetches `open.er-api.com/v6/latest/USD`, falls back to `fawazahmed0/currency-api`, upserts `fx_rates` via `lib/supabase/admin.ts`).
   - `vercel.json` (daily cron schedule for `/api/health` and `/api/cron/fx`).
   - `src/app/api/ai/city-scan/route.ts` (`maxDuration = 60`, dedupes candidates against existing city universities, inserts `source = 'ai_city_scan'`).
   - `src/app/api/ai/relocation/refresh/route.ts` (`maxDuration = 60`, supports `scope: "country" | "city" | "visa" | "all"`, runs provenance-aware `mergeAiUpdate`).

#### Layer 3 — Frontend Relocation, Comparison & Polish *(Parallel after Layer 2)*
4. **[Parallel Group C — Relocation, Tier 2 & Matrix Views]:**
   - `src/components/university/RelocationTab.tsx`: Shared Country Guide, Shared City Guide (costs converted to caller's `reference_currency` + original currency), Per-User Visa & Financial Proof cards (stale badge on passport/profile version change or guide `> 180d` / source `> 12m`), `official_rule` vs `estimate` badges, verified-field locks + provenance-aware conflict modal, manual edit support.
   - Tier 2 `"Scan Web for More Universities in [City]"` banner/button on `/discover` (auto-suggested when Tier 1 returns `< 5` results).
   - `/compare` + `src/components/compare/ComparisonMatrixTable.tsx`: side-by-side comparison of shortlisted universities & City Plans (individual & combined annual tuition, monthly city living cost, PSW duration, PR/citizenship years, individual eligibility tags, FX `"as of"` footer + attribution), explicitly rendering `"Not found — add manually"` for every `null`.
5. **[Sequential] Decision Polish & Mobile Pass:**
   - Campus distance/transit notes UX on City Plans & shortlist cards.
   - Deadline countdown badges & upcoming deadline alerts on `/my-applications` and `/city-plans` (strictly excluding `Not Applying`).
   - Filter bar on `/city-plans` & `/compare` (country, city, intake, status).
   - Mobile responsive pass across `/discover`, `/universities/[id]`, `/my-applications`, `/city-plans`, `/compare`, and `/settings`.

### Verification Checklist
- **Automated Commands:** `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`, `pnpm build`.
- **Automated Unit & Negative Tests:**
  - [ ] Contract D Zod & partial-salvage tests: `processing_days_min > max` dropped atomically; city monthly cost without `cost_currency` rejected/dropped; visa fee/financial proof pairs enforced atomically.
  - [ ] Provenance-aware `mergeAiUpdate` tests: refreshing a verified relocation field preserves both column value AND `field_provenance[col]` while staging proposed value + `proposed_provenance`; accepting updates both atomically.
  - [ ] FX tests: USD-pivot conversion across non-ECB currencies (`EUR → PKR`, `GBP → AED`, `USD → USD`); missing rate returns raw amount without crashing; `/api/cron/fx` falls back to `fawazahmed0/currency-api` when primary fails and preserves yesterday's cache on double failure.
  - [ ] Deadline alert & Comparison Matrix tests: `Not Applying` rows never trigger deadline alerts or count toward combined tuition; `null` fields render `"Not found — add manually"` (never `$0` or fabricated defaults).
- **Manual Verification:**
  - [ ] Tier 2 scan on a city with `< 5` Tier 1 hits adds missing schools without duplicating existing ones.
  - [ ] Relocation tab shows shared country/city guide across two different universities in the same city (cache hit, no duplicate AI call), plus separate passport-specific visa cards for Shabih and Shifa.
  - [ ] Switching `reference_currency` in Settings (e.g., `USD` → `PKR`) immediately updates rendered costs across Relocation Tab and Comparison Matrix with `"as of"` date.
  - [ ] Mobile viewport (`390px`) layout check across all 6 app routes.

### Exact Files to Create / Touch
- **New:** `vercel.json`, `supabase/tests/relocation_and_city_scan.sql`, `src/lib/ai/schemas/{city-scan,relocation}.ts`, `src/lib/fx/convert.ts`, `src/app/api/cron/fx/route.ts`, `src/app/api/ai/{city-scan,relocation/refresh}/route.ts`, `src/app/(app)/compare/page.tsx`, `src/components/university/RelocationTab.tsx`, `src/components/compare/ComparisonMatrixTable.tsx`, `src/lib/fx/__tests__/convert.test.ts`, `src/lib/ai/__tests__/relocation-merge.test.ts`
- **Modify:** `src/lib/ai/{prompts,partial-parse,verified-merge}.ts`, `src/actions/verification.ts` (atomic provenance commit on approval), `src/app/(app)/{discover/page,universities/[id]/page,my-applications/page,city-plans/page}.tsx`, `src/components/board/{CityPlanCard,MyApplicationsList}.tsx`
