# docs/schema.md — Canonical PostgreSQL Schema & RLS

> **Status:** Locked (Phase 1–3 sign-off, 2026-12-05). This file is the single source of truth for every table, enum, trigger, RPC, and RLS policy.
> Do **not** add tables, columns or policies outside this file. Change this file first, then the migration.
> Target: Supabase PostgreSQL **15+** (requires `NULLS NOT DISTINCT`).

---

## 0. Decision Log

| # | Decision | Effect on the schema |
| :--- | :--- | :--- |
| D1 | Gemini grounding on a **billing-enabled** project, with a Cloud budget alert **and** an in-app hard monthly cap | `ai_usage_log` table + `reserve_ai_call` / `complete_ai_call` / `ai_quota_status` RPCs (§2.3 §8b, §2.4 §10k) |
| D2 | `fx_rates` keyed to **USD**, filled daily from a free 150+ currency feed (`open.er-api.com` primary, `fawazahmed0/currency-api` fallback), so PKR, AED, etc. are supported | `fx_rates.rate_per_usd` + `source` (§2.3 §8a) |
| D3 | **Shared read** on profiles, assessments, visa rows, tracks and checklists. **Owner-only write.** `application_private_notes` is strictly private. | RLS matrix (§3) |
| A-a | Shortlisting automatically creates a `not_started` track **only for the user who added it**. The partner is never forced to have a track. | Trigger `create_adder_track` |
| A-b | Custom degrees are `university_programs` rows with `is_custom = true`, so there is a single selection path | `user_applications.program_id` only |
| A-c | Collaborative notes live on `city_plans.shared_notes` and `shortlist_items.shared_notes`. `user_applications.shared_notes` is owner-written and partner-visible. | Column semantics |
| T1 | AI routes running as the authenticated user may insert and update cities (`source in ('manual','ai_lookup','ai_city_scan')`) | `cities` RLS (§3) |
| — | Tier 2 city scan moves to **M3** | No schema impact |

---

## 1. Conventions

- **Enums** are stored as `snake_case`. The UI maps them to labels:
  - `not_applying` → "Not Applying"
  - `direct_portal` → "Direct Portal"
  - `centralized_system` → "Centralized System"
  - `email_other` → "Email/Other"
  - `likely_eligible` → "Likely Eligible"
- **Zero fabrication.** Every nullable domain column means "Not found — add manually". Domain fields never get invented defaults.
- **Money** is stored as `numeric(12,2)` plus an ISO-4217 `char(3)` code, always in the **original currency**. Conversion happens only at render time, using `fx_rates`.
- **URLs:** AI-discovered admissions URLs must be `https://`. User-entered URLs may be `http(s)://`. `*_url_status` is `NULL` until the URL has been validated.
- **AI-enriched tables** all carry these columns:
  - `source_urls text[]`
  - `last_fetched_at timestamptz`
  - `verified_fields jsonb`, shaped as `{"<col>": {"by": "<uuid>", "at": "<iso-ts>"}}`. AI refreshes must never write a listed key.
  - `pending_ai_update jsonb`, shaped as `{"fetched_at": "<iso-ts>", "source_urls": [...], "fields": {"<group_key>": {"current": <v>, "proposed": <v>, "proposed_provenance"?: {"<col>": {"basis": "official_rule"|"estimate", "source_urls": [...], "source_date": "YYYY-MM-DD"|null}}}}}`. Conflicts are staged here for explicit approval (relocation tables also stage `proposed_provenance` so value and provenance update atomically).
- **Relocation tables** also carry `field_provenance jsonb`, shaped as `{"<col>": {"basis": "official_rule"|"estimate", "source_urls": [...], "source_date": "YYYY-MM-DD"}}`.
- **Staleness:** `profile_version_used < user_profiles.profile_version` means an assessment or visa row is stale.
- **Custom SQLSTATE codes** let the app map errors to typed results:

  | Code | Name | Raised by |
  | :--- | :--- | :--- |
  | `LI001` | `CITY_REQUIRED` | shortlist trigger |
  | `LI002` | `AI_QUOTA_EXCEEDED` | `reserve_ai_call` |
  | `LI003` | `PROGRAM_MISMATCH` | application trigger |
  | `LI004` | `AI_CALL_NOT_FOUND` | `complete_ai_call` |
  | `42501` | `NOT_ALLOWED` | RPC allowlist check |

---

## 2. Schema

### 2.1 Entity map

```mermaid
erDiagram
  allowed_users ||--|| user_profiles : "has"
  allowed_users ||--o{ ai_usage_log : "spends quota"
  countries ||--o{ cities : "contains"
  countries ||--o| country_relocation_guides : "guide"
  cities ||--o| city_relocation_guides : "guide"
  countries ||--o{ country_visa_assessments : "per-user visa"
  allowed_users ||--o{ country_visa_assessments : "for"
  countries ||--o{ universities : "located in"
  cities ||--o{ universities : "located in"
  universities ||--o{ university_programs : "offers"
  universities ||--o{ university_profile_assessments : "assessed for"
  allowed_users ||--o{ university_profile_assessments : "for"
  cities ||--o| city_plans : "one plan per city"
  city_plans ||--o{ shortlist_items : "groups"
  universities ||--o| shortlist_items : "shortlisted once"
  shortlist_items ||--o{ user_applications : "max 1 per user"
  allowed_users ||--o{ user_applications : "owns"
  university_programs ||--o{ user_applications : "selected degree"
  user_applications ||--o{ application_checklists : "items"
  user_applications ||--o| application_private_notes : "owner-only"
```

### 2.2 Table inventory

| Table | Purpose | Written by |
| :--- | :--- | :--- |
| `allowed_users` | 2-slot allowlist | Owner via SQL editor only |
| `user_profiles` | Dynamic academic, passport and budget profile | Owner |
| `countries` | ISO-3166 reference | Seed script (service role) |
| `cities` | GeoNames-backed cities + manual/AI cities | Seed, users, AI routes |
| `universities` | Directory + shared institutional AI data | Seed, users, AI routes |
| `university_programs` | Catalog + custom degrees | Users, AI routes |
| `university_profile_assessments` | Per-user tailored assessment per university | AI routes, users |
| `country_relocation_guides` | Shared country intelligence | AI routes, users |
| `city_relocation_guides` | Shared city cost-of-living intelligence | AI routes, users |
| `country_visa_assessments` | Per-user visa and financial proof per country | AI routes, users |
| `city_plans` | One shared plan per `(country_id, city_id)` | Trigger, users |
| `shortlist_items` | Shared shortlist cart | Users (`city_plan_id` set by trigger) |
| `user_applications` | Max 1 track per user per shortlisted university | Owner |
| `application_checklists` | Per-track checklist items | Owner (defaults set by trigger) |
| `application_private_notes` | Owner-only private notes | Owner |
| `fx_rates` | Daily USD-based FX rates | Vercel Cron (service role) |
| `ai_usage_log` | Hard monthly AI quota ledger | `reserve_ai_call` / `complete_ai_call` RPCs only |

### 2.3 DDL

```sql
-- =====================================================================
-- 0. EXTENSIONS
-- =====================================================================
create extension if not exists pg_trgm  with schema extensions;
create extension if not exists unaccent with schema extensions;

-- =====================================================================
-- 1. ENUMS
-- =====================================================================
create type public.application_status as enum (
  'not_applying','not_started','researching','in_progress',
  'submitted','offer_received','waitlisted','rejected');
create type public.portal_type        as enum ('direct_portal','centralized_system','email_other');
create type public.eligibility_tag    as enum ('likely_eligible','borderline','verify_manually');
create type public.link_status        as enum ('verified','needs_manual_link','unreachable'); -- NULL = not yet checked
create type public.degree_level       as enum ('foundation','diploma','certificate','bachelor','master','phd','other');
create type public.record_source      as enum ('seed_ror','seed_hipo','seed_ror_hipo','ai_city_scan','ai_lookup','manual');
create type public.tuition_category   as enum ('domestic','eu_eea','international','unknown');
create type public.english_test_type  as enum ('ielts_academic','toefl_ibt','pte_academic','duolingo','cambridge','other','none');
create type public.checklist_item_key as enum ('sop','cv','transcripts','lor','english_test','fee_paid','portal_reference_id','custom');
create type public.ai_operation       as enum ('university_refresh','university_lookup','city_scan',
                                               'country_guide','city_guide','visa_assessment');
create type public.ai_call_outcome    as enum ('reserved','success','partial','failed','timeout');

-- =====================================================================
-- 2. HELPER FUNCTIONS
-- =====================================================================
-- Accent/case/punctuation-insensitive normalizer (keeps non-Latin scripts intact).
create or replace function public.normalize_text(input text)
returns text language sql stable parallel safe set search_path = '' as $$
  select nullif(btrim(regexp_replace(
           lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(input, ''))),
           '[[:punct:][:space:]]+', ' ', 'g')), '');
$$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

-- name_norm + search_doc for tables with (name, aliases)
create or replace function public.build_search_fields()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.name_norm  := public.normalize_text(new.name);
  new.search_doc := coalesce(public.normalize_text(
                      concat_ws(' ', new.name, array_to_string(new.aliases, ' '))), '');
  return new;
end; $$;

create or replace function public.set_name_norm()
returns trigger language plpgsql set search_path = '' as $$
begin new.name_norm := public.normalize_text(new.name); return new; end; $$;

-- =====================================================================
-- 3. ALLOWLIST (exactly 2 slots; IDs inserted manually by the owner)
-- =====================================================================
create table public.allowed_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  slot       smallint not null unique check (slot in (1, 2)),   -- hard cap: 2 rows
  created_at timestamptz not null default now()
);

create or replace function public.is_allowed_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.allowed_users au where au.user_id = auth.uid());
$$;
revoke all on function public.is_allowed_user() from public, anon;
grant execute on function public.is_allowed_user() to authenticated;

-- =====================================================================
-- 4. GEOGRAPHY
-- =====================================================================
create table public.countries (
  id             char(2) primary key check (id ~ '^[A-Z]{2}$'),          -- ISO 3166-1 alpha-2
  name           text not null,
  name_norm      text not null,
  aliases        text[] not null default '{}',                            -- 'UK', 'Deutschland'
  search_doc     text not null,
  currency_code  char(3) check (currency_code ~ '^[A-Z]{3}$'),
  continent_code char(2),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.cities (
  id          uuid primary key default gen_random_uuid(),
  country_id  char(2) not null references public.countries(id) on delete restrict,
  name        text not null check (char_length(name) between 1 and 120),
  name_norm   text not null,
  admin1_code text,
  admin1_name text,
  aliases     text[] not null default '{}',                               -- 'München'
  search_doc  text not null,
  geonames_id bigint unique,
  latitude    numeric(9,6),
  longitude   numeric(9,6),
  source      public.record_source not null default 'manual',
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint cities_name_uq       unique nulls not distinct (country_id, name_norm, admin1_code),
  constraint cities_id_country_uq unique (id, country_id)                 -- target for composite FKs
);

-- =====================================================================
-- 5. USER PROFILES (dynamic; never hardcoded)
-- =====================================================================
create table public.user_profiles (
  user_id               uuid primary key references public.allowed_users(user_id) on delete cascade,
  display_name          text not null check (char_length(display_name) between 1 and 60),
  passport_country_id   char(2) references public.countries(id) on delete restrict,
  residence_country_id  char(2) references public.countries(id) on delete restrict,
  current_degree_level  public.degree_level,
  current_degree_name   text,
  current_institution   text,
  gpa                   numeric(6,2),
  gpa_scale_min         numeric(6,2),
  gpa_scale_max         numeric(6,2),
  gpa_higher_is_better  boolean not null default true,                    -- false for e.g. German 1.0–5.0
  gpa_scale_label       text,
  target_degree_level   public.degree_level,
  target_fields         text[] not null default '{}',
  english_test_type     public.english_test_type,
  english_overall_score numeric(5,1),
  english_subscores     jsonb,
  english_test_date     date,
  english_valid_until   date,
  max_annual_tuition    numeric(12,2) check (max_annual_tuition >= 0),
  living_budget_monthly numeric(12,2) check (living_budget_monthly >= 0),
  budget_currency       char(3) check (budget_currency ~ '^[A-Z]{3}$'),
  reference_currency    char(3) not null default 'USD' check (reference_currency ~ '^[A-Z]{3}$'),
  profile_version       integer not null default 1,                       -- bumped on AI-relevant edits
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint gpa_scale_valid  check (gpa_scale_min is null or gpa_scale_max is null or gpa_scale_min < gpa_scale_max),
  constraint gpa_within_scale check (gpa is null
                                     or ((gpa_scale_min is null or gpa >= gpa_scale_min)
                                     and (gpa_scale_max is null or gpa <= gpa_scale_max))),
  constraint english_dates    check (english_valid_until is null or english_test_date is null
                                     or english_valid_until >= english_test_date),
  constraint english_sub_obj  check (english_subscores is null or jsonb_typeof(english_subscores) = 'object')
);

-- =====================================================================
-- 6. UNIVERSITIES + PROGRAMS + PER-USER ASSESSMENTS (Modules A & B)
-- =====================================================================
create table public.universities (
  id                         uuid primary key default gen_random_uuid(),
  name                       text not null check (char_length(name) between 2 and 250),
  name_norm                  text not null,
  aliases                    text[] not null default '{}',                -- acronyms, native-language names
  search_doc                 text not null,
  country_id                 char(2) not null references public.countries(id) on delete restrict,
  city_id                    uuid,                                        -- NULL allowed (Hipo-only rows)
  website_url                text check (website_url ~* '^https?://'),
  domains                    text[] not null default '{}',                -- lowercase hostnames for URL validation
  ror_id                     text unique check (ror_id ~ '^0[a-hj-km-np-tv-z0-9]{6}[0-9]{2}$'),
  source                     public.record_source not null,
  created_by                 uuid default auth.uid() references auth.users(id) on delete set null,
  -- Shared institutional data (AI-enriched, all nullable)
  admissions_url             text check (admissions_url ~ '^https://'),
  admissions_url_status      public.link_status,
  admissions_url_checked_at  timestamptz,
  portal_type                public.portal_type,
  centralized_portal_name    text,                                        -- 'UCAS', 'Uni-Assist', 'Studielink'
  intakes                    jsonb,  -- [{label, start_month, open_date, close_date, notes}]
  application_fee_amount     numeric(10,2) check (application_fee_amount >= 0),
  application_fee_currency   char(3) check (application_fee_currency ~ '^[A-Z]{3}$'),
  source_urls                text[] not null default '{}',
  last_fetched_at            timestamptz,
  verified_fields            jsonb not null default '{}',
  pending_ai_update          jsonb,
  created_at                 timestamptz not null default now(),
  updated_at                 timestamptz not null default now(),
  constraint universities_city_fk foreign key (city_id, country_id)
    references public.cities(id, country_id) on delete restrict,           -- city must be in same country
  constraint universities_intakes_arr check (intakes is null or jsonb_typeof(intakes) = 'array'),
  constraint universities_fee_ccy     check (application_fee_amount is null or application_fee_currency is not null),
  constraint universities_verified    check (jsonb_typeof(verified_fields) = 'object'),
  constraint universities_pending     check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);
create unique index universities_dedupe_uq on public.universities (country_id, city_id, name_norm) nulls not distinct;

create table public.university_programs (
  id                      uuid primary key default gen_random_uuid(),
  university_id           uuid not null references public.universities(id) on delete cascade,
  name                    text not null check (char_length(name) between 2 and 250),
  name_norm               text not null,
  degree_level            public.degree_level,
  field_of_study          text,
  language_of_instruction text,
  duration_months         smallint check (duration_months between 1 and 120),
  program_url             text check (program_url ~* '^https?://'),
  program_url_status      public.link_status,
  is_custom               boolean not null default false,                 -- user-added degree
  created_by              uuid default auth.uid() references auth.users(id) on delete set null,
  source_urls             text[] not null default '{}',
  last_fetched_at         timestamptz,
  verified_fields         jsonb not null default '{}',
  pending_ai_update       jsonb,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint programs_uq       unique nulls not distinct (university_id, name_norm, degree_level),
  constraint programs_verified check (jsonb_typeof(verified_fields) = 'object'),
  constraint programs_pending  check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);

create table public.university_profile_assessments (
  id                       uuid primary key default gen_random_uuid(),
  university_id            uuid not null references public.universities(id) on delete cascade,
  user_id                  uuid not null references public.allowed_users(user_id) on delete cascade,
  best_matching_programs   jsonb,   -- [{program_id|null, name, degree_level, fit_note}]
  tuition_category         public.tuition_category,
  tuition_annual_amount    numeric(12,2) check (tuition_annual_amount >= 0),
  tuition_currency         char(3) check (tuition_currency ~ '^[A-Z]{3}$'),   -- original currency only
  gpa_requirement          text,
  english_requirement      text,
  nationality_requirement  text,
  credential_evaluation    text,    -- e.g. APS / anabin / WES
  eligibility_tag          public.eligibility_tag,
  eligibility_rationale    text check (char_length(eligibility_rationale) <= 800),
  profile_version_used     integer,                                       -- < profile.profile_version ⇒ "stale"
  source_urls              text[] not null default '{}',
  last_fetched_at          timestamptz,
  verified_fields          jsonb not null default '{}',
  pending_ai_update        jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint upa_user_uq      unique (university_id, user_id),
  constraint upa_tuition_ccy  check (tuition_annual_amount is null or tuition_currency is not null),
  constraint upa_programs_arr check (best_matching_programs is null or jsonb_typeof(best_matching_programs) = 'array'),
  constraint upa_verified     check (jsonb_typeof(verified_fields) = 'object'),
  constraint upa_pending      check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);

-- =====================================================================
-- 7. RELOCATION INTELLIGENCE (Module C)
-- =====================================================================
create table public.country_relocation_guides (
  country_id                  char(2) primary key references public.countries(id) on delete cascade,
  local_currency              char(3) check (local_currency ~ '^[A-Z]{3}$'),
  psw_permit_name             text,
  psw_duration_months         smallint check (psw_duration_months between 0 and 120),
  psw_eligibility             text,
  psw_job_search_rules        text,           -- job-search / sponsorship rules
  work_hours_term_weekly      numeric(4,1) check (work_hours_term_weekly between 0 and 168),
  work_hours_break_weekly     numeric(4,1) check (work_hours_break_weekly between 0 and 168),
  work_rights_notes           text,
  student_wage_hourly_min     numeric(8,2) check (student_wage_hourly_min >= 0),
  student_wage_hourly_typical numeric(8,2) check (student_wage_hourly_typical >= 0),
  pr_min_years                numeric(4,1) check (pr_min_years >= 0),
  pr_requirements             text,           -- salary / language hurdles
  citizenship_min_years       numeric(4,1) check (citizenship_min_years >= 0),
  citizenship_requirements    text,
  dual_citizenship_allowed    boolean,
  healthcare_summary          text,
  dependent_visa_rules        text,
  field_provenance            jsonb not null default '{}',
  source_urls                 text[] not null default '{}',
  last_fetched_at             timestamptz,
  verified_fields             jsonb not null default '{}',
  pending_ai_update           jsonb,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),   -- serves as last_updated_at
  constraint crg_provenance check (jsonb_typeof(field_provenance) = 'object'),
  constraint crg_verified   check (jsonb_typeof(verified_fields) = 'object'),
  constraint crg_pending    check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);

create table public.city_relocation_guides (
  city_id                  uuid primary key references public.cities(id) on delete cascade,
  cost_currency            char(3) check (cost_currency ~ '^[A-Z]{3}$'),
  rent_shared_room_monthly numeric(10,2) check (rent_shared_room_monthly >= 0),
  rent_studio_monthly      numeric(10,2) check (rent_studio_monthly >= 0),
  groceries_monthly        numeric(10,2) check (groceries_monthly >= 0),
  transit_pass_monthly     numeric(10,2) check (transit_pass_monthly >= 0),
  insurance_monthly        numeric(10,2) check (insurance_monthly >= 0),
  local_language_for_jobs  text,
  graduate_job_market      text,
  safety_summary           text,
  climate_summary          text,
  field_provenance         jsonb not null default '{}',
  source_urls              text[] not null default '{}',
  last_fetched_at          timestamptz,
  verified_fields          jsonb not null default '{}',
  pending_ai_update        jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint cityg_cost_ccy   check (cost_currency is not null or (rent_shared_room_monthly is null and rent_studio_monthly is null
                                    and groceries_monthly is null and transit_pass_monthly is null and insurance_monthly is null)),
  constraint cityg_provenance check (jsonb_typeof(field_provenance) = 'object'),
  constraint cityg_verified   check (jsonb_typeof(verified_fields) = 'object'),
  constraint cityg_pending    check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);

create table public.country_visa_assessments (
  id                       uuid primary key default gen_random_uuid(),
  country_id               char(2) not null references public.countries(id) on delete cascade,
  user_id                  uuid not null references public.allowed_users(user_id) on delete cascade,
  passport_country_id      char(2) references public.countries(id) on delete restrict, -- snapshot used
  student_visa_name        text,
  visa_rules_summary       text,
  financial_proof_amount   numeric(12,2) check (financial_proof_amount >= 0),
  financial_proof_currency char(3) check (financial_proof_currency ~ '^[A-Z]{3}$'),
  financial_proof_period   text,           -- 'per year', 'per month', 'total'
  financial_proof_method   text,           -- 'blocked account', 'bank statement', ...
  visa_fee_amount          numeric(10,2) check (visa_fee_amount >= 0),
  visa_fee_currency        char(3) check (visa_fee_currency ~ '^[A-Z]{3}$'),
  processing_days_min      smallint check (processing_days_min >= 0),
  processing_days_max      smallint check (processing_days_max >= 0),
  required_documents       text[] not null default '{}',
  scholarship_eligibility  text,
  profile_version_used     integer,
  field_provenance         jsonb not null default '{}',
  source_urls              text[] not null default '{}',
  last_fetched_at          timestamptz,
  verified_fields          jsonb not null default '{}',
  pending_ai_update        jsonb,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint cva_user_uq    unique (country_id, user_id),
  constraint cva_processing check (processing_days_min is null or processing_days_max is null
                                   or processing_days_min <= processing_days_max),
  constraint cva_proof_ccy  check (financial_proof_amount is null or financial_proof_currency is not null),
  constraint cva_fee_ccy    check (visa_fee_amount is null or visa_fee_currency is not null),
  constraint cva_provenance check (jsonb_typeof(field_provenance) = 'object'),
  constraint cva_verified   check (jsonb_typeof(verified_fields) = 'object'),
  constraint cva_pending    check (pending_ai_update is null or jsonb_typeof(pending_ai_update) = 'object')
);

-- =====================================================================
-- 8. COLLABORATION: CITY PLANS, SHORTLIST, DUAL TRACKS (Module D)
-- =====================================================================
create table public.city_plans (
  id                   uuid primary key default gen_random_uuid(),
  country_id           char(2) not null,
  city_id              uuid not null,
  priority_rank        smallint check (priority_rank > 0),
  shared_notes         text check (char_length(shared_notes) <= 20000),
  campus_transit_notes text check (char_length(campus_transit_notes) <= 5000),
  created_by           uuid default auth.uid() references auth.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint city_plans_city_fk     foreign key (city_id, country_id)
    references public.cities(id, country_id) on delete restrict,
  constraint city_plans_location_uq unique (country_id, city_id)
);

create table public.shortlist_items (
  id                    uuid primary key default gen_random_uuid(),
  city_plan_id          uuid not null references public.city_plans(id) on delete cascade, -- TRIGGER-POPULATED
  university_id         uuid not null unique references public.universities(id) on delete restrict,
  added_by              uuid default auth.uid() references public.allowed_users(user_id) on delete set null,
  priority_rank         smallint check (priority_rank > 0),
  shared_notes          text check (char_length(shared_notes) <= 20000),   -- truly collaborative notes
  campus_distance_notes text check (char_length(campus_distance_notes) <= 5000),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.user_applications (
  id                  uuid primary key default gen_random_uuid(),
  shortlist_item_id   uuid not null references public.shortlist_items(id) on delete cascade,
  user_id             uuid not null default auth.uid() references public.allowed_users(user_id) on delete cascade,
  status              public.application_status not null default 'not_started',
  status_changed_at   timestamptz not null default now(),
  program_id          uuid references public.university_programs(id) on delete set null, -- catalog or is_custom
  program_url         text check (program_url ~* '^https?://'),
  program_url_status  public.link_status,
  portal_url          text check (portal_url ~* '^https?://'),
  portal_url_status   public.link_status,
  portal_type         public.portal_type,
  portal_reference_id text check (char_length(portal_reference_id) <= 120),  -- NEVER a password
  target_intake       text check (char_length(target_intake) <= 60),
  deadline            date,
  shared_notes        text check (char_length(shared_notes) <= 10000),       -- owner-authored, partner-visible
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint ua_one_track_per_user unique (shortlist_item_id, user_id),
  constraint ua_id_user_uq         unique (id, user_id)                      -- composite FK target
);

create table public.application_checklists (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  user_id        uuid not null default auth.uid(),
  item_key       public.checklist_item_key not null,
  label          text not null check (char_length(label) between 1 and 120),
  is_done        boolean not null default false,
  done_at        timestamptz,
  due_date       date,
  sort_order     smallint not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint checklist_app_fk foreign key (application_id, user_id)
    references public.user_applications(id, user_id) on delete cascade,     -- owner can't diverge
  constraint checklist_done   check ((is_done and done_at is not null) or (not is_done and done_at is null))
);
-- one of each standard item; LORs and custom items may repeat
create unique index checklist_std_item_uq on public.application_checklists (application_id, item_key)
  where item_key not in ('lor', 'custom');

create table public.application_private_notes (
  application_id uuid primary key,
  user_id        uuid not null default auth.uid(),
  body           text not null default '' check (char_length(body) <= 20000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint private_notes_app_fk foreign key (application_id, user_id)
    references public.user_applications(id, user_id) on delete cascade
);

-- =====================================================================
-- 8a. FX RATES (D2) — USD base, 150+ currencies, written only by server cron (service role)
--     Primary feed:  https://open.er-api.com/v6/latest/USD   (free, daily; attribution required in UI)
--     Fallback feed: fawazahmed0/currency-api (jsDelivr / Cloudflare mirrors; codes upper-cased on ingest)
--     Conversion:    amount_in_B = amount_in_A / rate_per_usd(A) * rate_per_usd(B)
-- =====================================================================
create table public.fx_rates (
  currency     char(3) primary key check (currency ~ '^[A-Z]{3}$'),
  rate_per_usd numeric(24,10) not null check (rate_per_usd > 0),    -- units of `currency` per 1 USD
  as_of        date not null,
  source       text not null check (source in ('open.er-api.com', 'fawazahmed0/currency-api')),
  updated_at   timestamptz not null default now()
);

-- =====================================================================
-- 8b. AI USAGE LEDGER (D1) — hard monthly cap shared by all stateless Vercel functions
--     Rows are written ONLY via reserve_ai_call() / complete_ai_call() (security definer, §10k).
--     grounded_queries holds the ESTIMATE while outcome='reserved', then the ACTUAL count
--     (len(groundingMetadata.webSearchQueries)) on completion. Abandoned reservations keep
--     their estimate, so crashes/timeouts are counted conservatively.
-- =====================================================================
create table public.ai_usage_log (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references public.allowed_users(user_id) on delete cascade,
  operation        public.ai_operation not null,
  target_ref       text check (char_length(target_ref) <= 100),          -- university uuid / country code / city uuid
  usage_month      date not null check (extract(day from usage_month) = 1), -- UTC month bucket
  grounded_queries smallint not null check (grounded_queries between 0 and 500),
  prompt_tokens    integer check (prompt_tokens >= 0),
  output_tokens    integer check (output_tokens >= 0),
  outcome          public.ai_call_outcome not null default 'reserved',
  error_code       text check (char_length(error_code) <= 100),
  created_at       timestamptz not null default now(),
  completed_at     timestamptz,
  constraint ai_usage_completion check ((outcome = 'reserved') = (completed_at is null))
);

-- =====================================================================
-- 9. INDEXES (pg_trgm + FK/filter paths)
-- =====================================================================
create index countries_search_trgm     on public.countries    using gin (search_doc extensions.gin_trgm_ops);
create index cities_search_trgm        on public.cities       using gin (search_doc extensions.gin_trgm_ops);
create index cities_country_idx        on public.cities (country_id);
create index universities_search_trgm  on public.universities using gin (search_doc extensions.gin_trgm_ops);
create index universities_location_idx on public.universities (country_id, city_id);
create index universities_domains_gin  on public.universities using gin (domains);
create index programs_university_idx   on public.university_programs (university_id);
create index programs_name_trgm        on public.university_programs using gin (name_norm extensions.gin_trgm_ops);
create index cva_user_idx              on public.country_visa_assessments (user_id);
create index upa_user_idx              on public.university_profile_assessments (user_id);
create index shortlist_plan_idx        on public.shortlist_items (city_plan_id);
create index ua_active_deadline_idx    on public.user_applications (user_id, deadline)
  where status <> 'not_applying';                                          -- My Applications fast path
create index ua_program_idx            on public.user_applications (program_id);
create index checklist_app_idx         on public.application_checklists (application_id);
create index ai_usage_month_idx        on public.ai_usage_log (usage_month);

-- =====================================================================
-- 10. TRIGGERS & DOMAIN FUNCTIONS
-- =====================================================================
-- 10a. updated_at on every table that has it (ai_usage_log uses completed_at instead)
do $$
declare t text;
begin
  foreach t in array array[
    'countries','cities','user_profiles','universities','university_programs',
    'university_profile_assessments','country_relocation_guides','city_relocation_guides',
    'country_visa_assessments','city_plans','shortlist_items','user_applications',
    'application_checklists','application_private_notes','fx_rates'] loop
    execute format('create trigger %I before update on public.%I
                    for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- 10b. normalized search fields
create trigger countries_search    before insert or update of name, aliases on public.countries
  for each row execute function public.build_search_fields();
create trigger cities_search       before insert or update of name, aliases on public.cities
  for each row execute function public.build_search_fields();
create trigger universities_search before insert or update of name, aliases on public.universities
  for each row execute function public.build_search_fields();
create trigger programs_name_norm  before insert or update of name on public.university_programs
  for each row execute function public.set_name_norm();

-- 10c. client sessions cannot rewrite provenance identity of a university (seed runs as service_role)
create or replace function public.guard_university_identity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    new.source     := old.source;
    new.ror_id     := old.ror_id;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end; $$;
create trigger universities_guard before update on public.universities
  for each row execute function public.guard_university_identity();

-- 10d. profile_version bump → marks assessments/visa rows stale
create or replace function public.bump_profile_version()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.profile_version := old.profile_version;  -- clients cannot set it directly
  if (to_jsonb(new) - array['display_name','reference_currency','profile_version','created_at','updated_at'])
     is distinct from
     (to_jsonb(old) - array['display_name','reference_currency','profile_version','created_at','updated_at']) then
    new.profile_version := old.profile_version + 1;
  end if;
  return new;
end; $$;
create trigger user_profiles_version before update on public.user_profiles
  for each row execute function public.bump_profile_version();

-- 10e. Shortlist → auto-create/reuse City Plan (client sends only university_id)
create or replace function public.attach_shortlist_to_city_plan()
returns trigger language plpgsql set search_path = '' as $$
declare v_country char(2); v_city uuid;
begin
  select u.country_id, u.city_id into v_country, v_city
  from public.universities u where u.id = new.university_id;

  if v_city is null then
    raise exception 'CITY_REQUIRED'
      using errcode = 'LI001',
            detail  = new.university_id::text,
            hint    = 'Set the university''s city before shortlisting';
  end if;

  insert into public.city_plans (country_id, city_id)
  values (v_country, v_city)
  on conflict (country_id, city_id) do nothing;

  select cp.id into new.city_plan_id
  from public.city_plans cp where cp.country_id = v_country and cp.city_id = v_city;
  return new;
end; $$;
create trigger shortlist_attach before insert or update of university_id on public.shortlist_items
  for each row execute function public.attach_shortlist_to_city_plan();

-- 10f. If a university's city is corrected, move its shortlist item to the right City Plan
create or replace function public.reattach_on_university_move()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.city_id, new.country_id) is distinct from (old.city_id, old.country_id) then
    update public.shortlist_items set university_id = new.id where university_id = new.id; -- re-fires 10e
  end if;
  return new;
end; $$;
create trigger universities_reattach after update of city_id, country_id on public.universities
  for each row execute function public.reattach_on_university_move();

-- 10g. Adder gets their own track automatically; partner is NOT forced (A-a)
create or replace function public.create_adder_track()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.added_by is not null then
    insert into public.user_applications (shortlist_item_id, user_id, status)
    values (new.id, new.added_by, 'not_started')
    on conflict (shortlist_item_id, user_id) do nothing;
  end if;
  return new;
end; $$;
create trigger shortlist_adder_track after insert on public.shortlist_items
  for each row execute function public.create_adder_track();

-- 10h. Selected program must belong to the shortlisted university; track status timestamp
create or replace function public.validate_application_program()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.program_id is not null and not exists (
       select 1 from public.university_programs p
       join public.shortlist_items s on s.university_id = p.university_id
       where p.id = new.program_id and s.id = new.shortlist_item_id) then
    raise exception 'PROGRAM_MISMATCH' using errcode = 'LI003';
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end; $$;
create trigger ua_validate before insert or update on public.user_applications
  for each row execute function public.validate_application_program();

-- 10i. Default checklist per new track
create or replace function public.seed_default_checklist()
returns trigger language plpgsql set search_path = '' as $$
begin
  insert into public.application_checklists (application_id, user_id, item_key, label, sort_order) values
    (new.id, new.user_id, 'sop',                 'Statement of Purpose',         1),
    (new.id, new.user_id, 'cv',                  'CV / Résumé',                  2),
    (new.id, new.user_id, 'transcripts',         'Transcripts',                  3),
    (new.id, new.user_id, 'lor',                 'Letter of Recommendation',     4),
    (new.id, new.user_id, 'english_test',        'English Test Score',           5),
    (new.id, new.user_id, 'fee_paid',            'Application Fee Paid',         6),
    (new.id, new.user_id, 'portal_reference_id', 'Portal Reference ID Recorded', 7);
  return new;
end; $$;
create trigger ua_seed_checklist after insert on public.user_applications
  for each row execute function public.seed_default_checklist();

-- 10j. done_at bookkeeping
create or replace function public.sync_checklist_done_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.is_done then
    new.done_at := case when tg_op = 'UPDATE' and old.is_done then coalesce(old.done_at, now()) else now() end;
  else
    new.done_at := null;
  end if;
  return new;
end; $$;
create trigger checklist_done_at before insert or update of is_done on public.application_checklists
  for each row execute function public.sync_checklist_done_at();

-- 10k. AI hard monthly cap (D1). Caps are app config (not user data); edit here + migrate to change.
--      Default: 300 calls and 3,000 grounded queries per UTC month (60% of the ~5k free grounded allowance).
create or replace function public.ai_quota_limits(out max_calls integer, out max_grounded_queries integer)
language sql immutable set search_path = '' as $$
  select 300, 3000;
$$;

create or replace function public.ai_quota_status(
  out usage_month date, out calls_used integer, out calls_cap integer,
  out grounded_queries_used integer, out grounded_queries_cap integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_allowed_user() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  usage_month := date_trunc('month', now() at time zone 'utc')::date;
  select l.max_calls, l.max_grounded_queries into calls_cap, grounded_queries_cap from public.ai_quota_limits() l;
  select count(*)::integer, coalesce(sum(a.grounded_queries), 0)::integer
    into calls_used, grounded_queries_used
  from public.ai_usage_log a where a.usage_month = ai_quota_status.usage_month;
end; $$;

-- Call BEFORE any Gemini request. Atomic across concurrent functions via a transaction-scoped advisory lock.
create or replace function public.reserve_ai_call(
  p_operation         public.ai_operation,
  p_target_ref        text     default null,
  p_estimated_queries smallint default 5)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare
  v_month   date := date_trunc('month', now() at time zone 'utc')::date;
  v_calls   integer;
  v_queries integer;
  v_cap     record;
  v_id      bigint;
begin
  if not public.is_allowed_user() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_estimated_queries is null or p_estimated_queries < 0 or p_estimated_queries > 50 then
    raise exception 'BAD_ESTIMATE' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('lockin_ai_quota')::bigint);

  select * into v_cap from public.ai_quota_limits();
  select count(*), coalesce(sum(grounded_queries), 0) into v_calls, v_queries
  from public.ai_usage_log where usage_month = v_month;

  if v_calls >= v_cap.max_calls or v_queries + p_estimated_queries > v_cap.max_grounded_queries then
    raise exception 'AI_QUOTA_EXCEEDED'
      using errcode = 'LI002',
            detail  = format('calls %s/%s, grounded queries %s/%s',
                             v_calls, v_cap.max_calls, v_queries, v_cap.max_grounded_queries);
  end if;

  insert into public.ai_usage_log (user_id, operation, target_ref, usage_month, grounded_queries)
  values (auth.uid(), p_operation, left(p_target_ref, 100), v_month, p_estimated_queries)
  returning id into v_id;
  return v_id;
end; $$;

-- Call AFTER the Gemini request (success OR failure) with actual usage.
create or replace function public.complete_ai_call(
  p_id               bigint,
  p_outcome          public.ai_call_outcome,
  p_grounded_queries smallint,
  p_prompt_tokens    integer default null,
  p_output_tokens    integer default null,
  p_error_code       text    default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_allowed_user() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_outcome = 'reserved' then
    raise exception 'BAD_OUTCOME' using errcode = '22023';
  end if;

  update public.ai_usage_log
     set outcome          = p_outcome,
         grounded_queries = least(greatest(coalesce(p_grounded_queries, grounded_queries), 0), 500),
         prompt_tokens    = greatest(p_prompt_tokens, 0),
         output_tokens    = greatest(p_output_tokens, 0),
         error_code       = left(p_error_code, 100),
         completed_at     = now()
   where id = p_id and user_id = auth.uid() and outcome = 'reserved';

  if not found then
    raise exception 'AI_CALL_NOT_FOUND' using errcode = 'LI004';
  end if;
end; $$;

revoke all on function public.ai_quota_limits()  from public, anon;
revoke all on function public.ai_quota_status()  from public, anon;
revoke all on function public.reserve_ai_call(public.ai_operation, text, smallint) from public, anon;
revoke all on function public.complete_ai_call(bigint, public.ai_call_outcome, smallint, integer, integer, text) from public, anon;
grant execute on function public.ai_quota_limits()  to authenticated;
grant execute on function public.ai_quota_status()  to authenticated;
grant execute on function public.reserve_ai_call(public.ai_operation, text, smallint) to authenticated;
grant execute on function public.complete_ai_call(bigint, public.ai_call_outcome, smallint, integer, integer, text) to authenticated;

-- 10l. Shortlist RPC (SECURITY INVOKER so RLS runs directly; avoids TS cast on trigger-set city_plan_id)
create or replace function public.shortlist_university(
  p_university_id uuid,
  p_priority_rank smallint default null,
  p_shared_notes  text     default null)
returns table (
  shortlist_item_id uuid,
  city_plan_id      uuid,
  application_id    uuid
)
language plpgsql volatile security invoker set search_path = '' as $$
declare
  v_item_id uuid;
  v_plan_id uuid;
  v_app_id  uuid;
begin
  if not public.is_allowed_user() then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  insert into public.shortlist_items (university_id, priority_rank, shared_notes)
  values (p_university_id, p_priority_rank, p_shared_notes)
  returning id, shortlist_items.city_plan_id into v_item_id, v_plan_id;

  select ua.id into v_app_id
  from public.user_applications ua
  where ua.shortlist_item_id = v_item_id
    and ua.user_id = auth.uid();

  return query select v_item_id, v_plan_id, v_app_id;
end; $$;

revoke all on function public.shortlist_university(uuid, smallint, text) from public, anon;
grant execute on function public.shortlist_university(uuid, smallint, text) to authenticated;

-- =====================================================================
-- 11. VIEW: My Applications (enforces the Not Applying invariant)
-- =====================================================================
create view public.my_active_applications with (security_invoker = true) as
select ua.*, si.university_id, si.city_plan_id, u.name as university_name,
       cp.country_id, cp.city_id
from public.user_applications ua
join public.shortlist_items si on si.id = ua.shortlist_item_id
join public.universities    u  on u.id  = si.university_id
join public.city_plans      cp on cp.id = si.city_plan_id
where ua.user_id = auth.uid()
  and ua.status <> 'not_applying';

-- =====================================================================
-- 12. REALTIME (private notes + ai_usage_log deliberately excluded)
-- =====================================================================
alter publication supabase_realtime add table
  public.city_plans, public.shortlist_items, public.user_applications, public.application_checklists;
```

### 2.4 Cascade summary

- `auth.users` → `allowed_users` → that user's `user_profiles`, `user_applications`, assessments, visa rows and `ai_usage_log` rows (**cascade**).
- `city_plans` → `shortlist_items` → `user_applications` → `application_checklists` and `application_private_notes` (**cascade**).
- A university **cannot be deleted while shortlisted** (`restrict`). Programs and assessments cascade with their university.
- Countries and cities are always **restrict**.

---

## 3. RLS

### 3.1 Permission matrix

The two users have symmetric rights, so "Own" and "Partner's" apply the same way to Shabih and Shifa. **Outsiders** (any authenticated user not on the allowlist) and `anon` get **nothing** on every table and RPC.

| Table | Own row (R/W) | Partner's row (R/W) | Rules |
| :--- | :--- | :--- | :--- |
| `allowed_users` | R | R | Inserts through the SQL editor only. Max 2 slots. |
| `user_profiles` | R / W (no delete) | **R** | D3: shared read, owner write |
| `countries`, `fx_rates` | R | R | Only the seed script or cron (service role) writes |
| `cities` | R / W | R / W | **T1:** insert/update only when `source in ('manual','ai_lookup','ai_city_scan')`. Seeded rows are read-only. |
| `universities` | R / W | R / W | Insert must use a non-seed `source`. Identity columns are guarded. Delete only custom rows you created that are not shortlisted. |
| `university_programs` | R / W | R / W | Delete only custom programs you created |
| `university_profile_assessments` | R / W | R / W | Derived, shared data. Either user's refresh writes both rows. No client delete. |
| `country_relocation_guides`, `city_relocation_guides` | R / W | R / W | Shared cache. No client delete. |
| `country_visa_assessments` | R / W | R / W | Same as assessments |
| `city_plans` | R / W | R / W | Delete only when the plan has no shortlist items |
| `shortlist_items` | R / W | R / W | Remove only if the **partner has no active track** on it |
| `user_applications` | R / W / D | **R only** | Insert/update/delete only when `user_id = auth.uid()` |
| `application_checklists` | R / W / D | **R only** | The composite FK ties each item to its owner's track |
| `application_private_notes` | R / W / D | **— (none)** | Strictly owner-only and not in Realtime |
| `ai_usage_log` | R | R | **No direct writes.** Only `reserve_ai_call` / `complete_ai_call` (security definer) write. `complete_ai_call` only touches the caller's own row. |
| `my_active_applications` (view) | R | — | `security_invoker`, so the base-table RLS above applies |

### 3.2 Policies

```sql
-- =====================================================================
-- Enable RLS, strip anon, add RESTRICTIVE allowlist gate on every table
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'allowed_users','user_profiles','countries','cities','universities','university_programs',
    'university_profile_assessments','country_relocation_guides','city_relocation_guides',
    'country_visa_assessments','city_plans','shortlist_items','user_applications',
    'application_checklists','application_private_notes','fx_rates','ai_usage_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy allowlist_gate on public.%I as restrictive for all to authenticated
         using ((select public.is_allowed_user())) with check ((select public.is_allowed_user()))', t);
  end loop;
end $$;
revoke all on public.my_active_applications from anon;

-- ---------- Reference / allowlist / AI ledger (read-only to clients) ----------
create policy read_all on public.allowed_users for select to authenticated using (true);
create policy read_all on public.countries     for select to authenticated using (true);
create policy read_all on public.fx_rates      for select to authenticated using (true);
create policy read_all on public.ai_usage_log  for select to authenticated using (true);
-- ai_usage_log: intentionally NO insert/update/delete policies (RPC-only writes)

-- ---------- Profiles: shared read, owner write (D3) ----------
create policy read_all  on public.user_profiles for select to authenticated using (true);
create policy owner_ins on public.user_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy owner_upd on public.user_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Cities (T1: manual + AI-discovered cities) ----------
create policy read_all     on public.cities for select to authenticated using (true);
create policy nonseed_ins  on public.cities for insert to authenticated
  with check (source in ('manual','ai_lookup','ai_city_scan') and created_by = (select auth.uid()));
create policy nonseed_upd  on public.cities for update to authenticated
  using      (source in ('manual','ai_lookup','ai_city_scan'))
  with check (source in ('manual','ai_lookup','ai_city_scan'));

-- ---------- Universities ----------
create policy read_all   on public.universities for select to authenticated using (true);
create policy shared_ins on public.universities for insert to authenticated
  with check (source in ('manual','ai_lookup','ai_city_scan') and created_by = (select auth.uid()));
create policy shared_upd on public.universities for update to authenticated using (true) with check (true);
create policy custom_del on public.universities for delete to authenticated
  using (source in ('manual','ai_lookup','ai_city_scan') and created_by = (select auth.uid()));
  -- FK RESTRICT from shortlist_items blocks deleting shortlisted schools

-- ---------- Programs ----------
create policy read_all   on public.university_programs for select to authenticated using (true);
create policy shared_ins on public.university_programs for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy shared_upd on public.university_programs for update to authenticated using (true) with check (true);
create policy custom_del on public.university_programs for delete to authenticated
  using (is_custom and created_by = (select auth.uid()));

-- ---------- Shared AI caches (assessments, guides, visa) ----------
do $$
declare t text;
begin
  foreach t in array array['university_profile_assessments','country_relocation_guides',
                           'city_relocation_guides','country_visa_assessments'] loop
    execute format('create policy read_all   on public.%I for select to authenticated using (true)', t);
    execute format('create policy shared_ins on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy shared_upd on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ---------- City Plans ----------
create policy read_all   on public.city_plans for select to authenticated using (true);
create policy shared_ins on public.city_plans for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy shared_upd on public.city_plans for update to authenticated using (true) with check (true);
create policy empty_del  on public.city_plans for delete to authenticated
  using (not exists (select 1 from public.shortlist_items si where si.city_plan_id = city_plans.id));

-- ---------- Shortlist ----------
create policy read_all   on public.shortlist_items for select to authenticated using (true);
create policy shared_ins on public.shortlist_items for insert to authenticated
  with check (added_by = (select auth.uid()));
create policy shared_upd on public.shortlist_items for update to authenticated using (true) with check (true);
create policy safe_del   on public.shortlist_items for delete to authenticated
  using (not exists (
    select 1 from public.user_applications ua
    where ua.shortlist_item_id = shortlist_items.id
      and ua.user_id <> (select auth.uid())
      and ua.status <> 'not_applying'));

-- ---------- Applications: partner read-only ----------
create policy read_all  on public.user_applications for select to authenticated using (true);
create policy owner_ins on public.user_applications for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy owner_upd on public.user_applications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_del on public.user_applications for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Checklists: partner read-only ----------
create policy read_all  on public.application_checklists for select to authenticated using (true);
create policy owner_ins on public.application_checklists for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy owner_upd on public.application_checklists for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_del on public.application_checklists for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------- Private notes: owner-only, including SELECT ----------
create policy owner_all on public.application_private_notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- User Documents Vault (0002_user_documents.sql) ----------
-- Private bucket `user-documents` (public=false, 10MB max, PDF/DOC/DOCX/PNG/JPEG) + public.user_documents:
-- Restrictive `allowlist_gate`, owner-only INSERT/UPDATE/DELETE, SELECT when `user_id = auth.uid() OR is_shared_with_partner = true`,
-- and matching `storage.objects` policies scoped to folder `<user_id>/...` (served exclusively via short-lived signed URLs).
```

### 3.3 Layered 2-user lock

1. **Supabase Auth:** "Allow new users to sign up" is **off**. Both accounts are created through dashboard invites. Their IDs are then inserted into `allowed_users` (slots 1 and 2) through the SQL editor.
2. **Database:** `allowed_users` has a 2-slot cap, and a RESTRICTIVE `allowlist_gate` sits on every table. Security-definer RPCs re-check `is_allowed_user()`.
3. **Server:** Next.js middleware/server helper calls `is_allowed_user()` on every protected request and signs out non-allowlisted sessions. AI routes repeat the check before `reserve_ai_call`.
4. **Secrets:** `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are server-only env vars. The service role is used **only** by the seed script and the FX cron, never by user-facing routes.

---

## 4. API & RPC Integration Notes (See `docs/contracts.md`)

1. **`CITY_REQUIRED` (`LI001`) when shortlisting a Hipo-only university (`city_id = null`):**
   - `shortlistUniversity` calls `public.shortlist_university(...)` and catches `error.code === 'LI001'`, returning `{ ok: false, code: 'CITY_REQUIRED', meta: { universityId, countryId } }`.
   - The UI opens `SetCityDialog` (Tier 1 trigram search over `cities` in the university's country, or `+ Add city` with `source = 'manual'`), updates `universities.city_id`, and retries the RPC once.
2. **Trigger-populated `shortlist_items.city_plan_id`:**
   - Never insert into `shortlist_items` directly from TypeScript; always call `public.shortlist_university(p_university_id, p_priority_rank, p_shared_notes)` (§10l). It runs as `SECURITY INVOKER` (RLS active), enforces `is_allowed_user()`, and returns `(shortlist_item_id, city_plan_id, application_id)`.
3. **Silent RLS Delete on `shortlist_items`:**
   - Postgres RLS `USING` on `DELETE` silently deletes `0` rows when the partner has an active track. `removeShortlistItem` chains `.delete().eq('id', id).select('id')` and checks row existence when `0` rows return to distinguish `PARTNER_ACTIVE_TRACK` from `NOT_FOUND`.
4. **AI Quota Flow:**
   - Every `/api/ai/*` route runs `reserve_ai_call` → Gemini → partial Zod salvage → URL validator → `mergeAiUpdate` → persist → `complete_ai_call` (inside `finally`), mapping `LI002` to `AI_QUOTA_EXCEEDED`.
5. **FX Cron:**
   - Daily Vercel Cron upserts `open.er-api.com/v6/latest/USD` (fallback `fawazahmed0/currency-api`) into `fx_rates` via service role; UI always renders `as_of` and feed attribution.
