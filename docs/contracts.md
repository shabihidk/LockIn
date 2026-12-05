# docs/contracts.md — Zod AI Schemas, Pipelines & API Contracts

> **Status:** Locked (Phase 2–3 sign-off, 2026-12-05). Single source of truth for Zod AI contracts, partial-parse salvage, seed/URL/verified-merge pipelines, folder structure, Server Actions, and Route Handlers.
> Paired with [docs/schema.md](./schema.md) and [docs/milestones.md](./milestones.md).

---

## 1. Strict TypeScript + Zod AI Contracts

Every AI contract enforces four non-negotiable invariants:
1. **Zero fabrication:** unknown fields MUST be `null` (never `"Unknown"`, `"N/A"`, or `0`).
2. **In-schema provenance:** every contract requires `source_urls[]` inside the validated JSON payload itself (never relying solely on external grounding metadata).
3. **Original currency only:** AI outputs raw amounts + ISO-4217 currency codes; FX conversion happens server-side from `fx_rates`.
4. **Dynamic user keying:** per-user outputs are keyed by `user_id` (UUID injected dynamically from `user_profiles` — never hardcoded display names, GPAs, passports, or budgets).

### 1.1 Shared Primitives (`src/lib/ai/schemas/common.ts`)

```ts
import { z } from "zod";

export const HttpsUrlSchema = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine((u) => u.startsWith("https://"), "Must use https://");

export const IsoCountrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "ISO 3166-1 alpha-2");

export const IsoCurrencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "ISO 4217");

export const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export const SourceUrlsSchema = z.array(HttpsUrlSchema).min(1).max(20);

export const DegreeLevelSchema = z.enum([
  "foundation", "diploma", "certificate", "bachelor", "master", "phd", "other",
]);

export const PortalTypeSchema = z.enum([
  "direct_portal", "centralized_system", "email_other",
]);

export const TuitionCategorySchema = z.enum([
  "domestic", "eu_eea", "international", "unknown",
]);

export const EligibilityTagSchema = z.enum([
  "likely_eligible", "borderline", "verify_manually",
]);

export const FieldProvenanceItemSchema = z.object({
  basis: z.enum(["official_rule", "estimate"]),
  source_urls: z.array(HttpsUrlSchema).min(1).max(5),
  source_date: IsoDateSchema.nullable(),
});
export type FieldProvenanceItem = z.infer<typeof FieldProvenanceItemSchema>;
```

### 1.2 Contract A — Tier 2 City Discovery (`src/lib/ai/schemas/city-scan.ts`)

Invoked when clicking **"Scan Web for More Universities in [City]"** (auto-suggested when Tier 1 returns `< 5` rows). Prompt injects existing university names/domains in that city to prevent duplicates.

```ts
export const CityScanCandidateSchema = z.object({
  name: z.string().trim().min(2).max(250),
  aliases: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  institution_kind: z.enum([
    "research_university", "applied_sciences", "branch_campus", "college_institute",
  ]),
  website_url: HttpsUrlSchema.nullable(),
  admissions_url: HttpsUrlSchema.nullable(),
  city_name: z.string().trim().min(1).max(120),
  country_id: IsoCountrySchema,
  source_urls: z.array(HttpsUrlSchema).min(1).max(5),
});

export const CityScanResponseSchema = z.object({
  candidates: z.array(CityScanCandidateSchema).max(25),
  source_urls: SourceUrlsSchema,
});
export type CityScanResponse = z.infer<typeof CityScanResponseSchema>;
```

**Example JSON:**
```json
{
  "candidates": [
    {
      "name": "Constructor University",
      "aliases": ["Jacobs University Bremen"],
      "institution_kind": "research_university",
      "website_url": "https://constructor.university",
      "admissions_url": "https://constructor.university/admission-aid",
      "city_name": "Bremen",
      "country_id": "DE",
      "source_urls": ["https://constructor.university/admission-aid"]
    }
  ],
  "source_urls": ["https://constructor.university/admission-aid", "https://www.hochschulkompass.de/"]
}
```

### 1.3 Contract B — Tier 3 Direct Any-University Lookup (`src/lib/ai/schemas/direct-lookup.ts`)

Accepts `name + optional city/country` or an official `website_url` and resolves canonical institution identity.

```ts
export const DirectLookupResponseSchema = z
  .object({
    found: z.boolean(),
    name: z.string().trim().min(2).max(250).nullable(),
    aliases: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
    country_id: IsoCountrySchema.nullable(),
    city_name: z.string().trim().min(1).max(120).nullable(),
    admin1_name: z.string().trim().min(1).max(120).nullable(),
    website_url: HttpsUrlSchema.nullable(),
    domains: z.array(z.string().trim().toLowerCase().max(253)).max(8).default([]),
    admissions_url: HttpsUrlSchema.nullable(),
    portal_type: PortalTypeSchema.nullable(),
    centralized_portal_name: z.string().trim().min(1).max(80).nullable(),
    source_urls: z.array(HttpsUrlSchema).max(15), // may be [] only when found === false
  })
  .refine((d) => !d.found || (d.name !== null && d.country_id !== null && d.source_urls.length > 0), {
    message: "Found institution must include name, country_id, and at least one source_url",
  });
export type DirectLookupResponse = z.infer<typeof DirectLookupResponseSchema>;
```

**Example JSON:**
```json
{
  "found": true,
  "name": "CODE University of Applied Sciences",
  "aliases": ["CODE Berlin"],
  "country_id": "DE",
  "city_name": "Berlin",
  "admin1_name": "Berlin",
  "website_url": "https://code.berlin",
  "domains": ["code.berlin"],
  "admissions_url": "https://code.berlin/en/admissions/",
  "portal_type": "direct_portal",
  "centralized_portal_name": null,
  "source_urls": ["https://code.berlin/en/admissions/"]
}
```

### 1.4 Contract C — Profile-Aware University Intelligence (`src/lib/ai/schemas/university-intel.ts`)

Injects all rows from `user_profiles` (1 or 2 users) dynamically as JSON context (never private notes, never hardcoded user stats).

```ts
export const IntakeSchema = z.object({
  label: z.string().trim().min(1).max(60),
  start_month: z.number().int().min(1).max(12).nullable(),
  open_date: IsoDateSchema.nullable(),
  close_date: IsoDateSchema.nullable(),
  notes: z.string().trim().max(240).nullable(),
});

export const ProgramCandidateSchema = z.object({
  name: z.string().trim().min(2).max(250),
  degree_level: DegreeLevelSchema.nullable(),
  field_of_study: z.string().trim().max(120).nullable(),
  language_of_instruction: z.string().trim().max(80).nullable(),
  duration_months: z.number().int().min(1).max(120).nullable(),
  program_url: HttpsUrlSchema.nullable(),
});

export const BestMatchingProgramSchema = z.object({
  name: z.string().trim().min(2).max(250),
  degree_level: DegreeLevelSchema.nullable(),
  fit_note: z.string().trim().max(240),
});

export const UserAssessmentPayloadSchema = z
  .object({
    user_id: z.string().uuid(),
    best_matching_programs: z.array(BestMatchingProgramSchema).max(6),
    tuition_category: TuitionCategorySchema.nullable(),
    tuition_annual_amount: z.number().nonnegative().max(5_000_000).nullable(),
    tuition_currency: IsoCurrencySchema.nullable(),
    gpa_requirement: z.string().trim().max(300).nullable(),
    english_requirement: z.string().trim().max(300).nullable(),
    nationality_requirement: z.string().trim().max(300).nullable(),
    credential_evaluation: z.string().trim().max(300).nullable(),
    eligibility_tag: EligibilityTagSchema.nullable(),
    eligibility_rationale: z.string().trim().max(800).nullable(),
    source_urls: z.array(HttpsUrlSchema).min(1).max(10),
  })
  .refine(
    (a) => a.tuition_annual_amount === null || a.tuition_currency !== null,
    "tuition_currency required when tuition_annual_amount is set"
  );

export const UniversityIntelResponseSchema = z.object({
  shared: z
    .object({
      admissions_url: HttpsUrlSchema.nullable(),
      portal_type: PortalTypeSchema.nullable(),
      centralized_portal_name: z.string().trim().max(80).nullable(),
      intakes: z.array(IntakeSchema).max(8).nullable(),
      application_fee_amount: z.number().nonnegative().max(100_000).nullable(),
      application_fee_currency: IsoCurrencySchema.nullable(),
      programs: z.array(ProgramCandidateSchema).max(20),
      source_urls: SourceUrlsSchema,
    })
    .refine(
      (s) => s.application_fee_amount === null || s.application_fee_currency !== null,
      "application_fee_currency required when application_fee_amount is set"
    ),
  assessments: z.array(UserAssessmentPayloadSchema).min(1).max(2),
});
export type UniversityIntelResponse = z.infer<typeof UniversityIntelResponseSchema>;
```

**Example JSON:**
```json
{
  "shared": {
    "admissions_url": "https://www.tum.de/en/studies/application",
    "portal_type": "centralized_system",
    "centralized_portal_name": "TUMonline + Uni-Assist (VPD)",
    "intakes": [
      { "label": "Winter Semester", "start_month": 10, "open_date": "2027-04-01", "close_date": "2027-05-31", "notes": "VPD via uni-assist required for non-EU degrees" }
    ],
    "application_fee_amount": 75,
    "application_fee_currency": "EUR",
    "programs": [
      {
        "name": "M.Sc. Informatics",
        "degree_level": "master",
        "field_of_study": "Computer Science",
        "language_of_instruction": "English",
        "duration_months": 24,
        "program_url": "https://www.tum.de/en/studies/degree-programs/detail/informatics-master-of-science-msc"
      }
    ],
    "source_urls": ["https://www.tum.de/en/studies/application", "https://www.tum.de/en/studies/fees/tuition"]
  },
  "assessments": [
    {
      "user_id": "11111111-1111-4111-8111-111111111111",
      "best_matching_programs": [
        { "name": "M.Sc. Informatics", "degree_level": "master", "fit_note": "Matches CS target field and English instruction" }
      ],
      "tuition_category": "international",
      "tuition_annual_amount": 12000,
      "tuition_currency": "EUR",
      "gpa_requirement": "Aptitude assessment (curriculum match + grade conversion via Bavarian formula)",
      "english_requirement": "IELTS Academic 6.5 overall or TOEFL iBT 88",
      "nationality_requirement": "Non-EU/EEA tuition fees apply (€6,000/semester for M.Sc.)",
      "credential_evaluation": "Uni-Assist VPD required prior to TUMonline deadline",
      "eligibility_tag": "borderline",
      "eligibility_rationale": "Meets English threshold; module equivalency in theoretical CS must be verified manually.",
      "source_urls": ["https://www.tum.de/en/studies/fees/tuition"]
    }
  ]
}
```

### 1.5 Contract D — Profile-Aware Country & City Relocation Guide (`src/lib/ai/schemas/relocation.ts`)

Composable sub-schemas supporting `scope: "country" | "city" | "visa" | "all"`. Every `.refine()` mirrors its corresponding Postgres `CHECK` constraint in `docs/schema.md`.

```ts
export const CountryGuidePayloadSchema = z.object({
  local_currency: IsoCurrencySchema.nullable(),
  psw_permit_name: z.string().trim().max(140).nullable(),
  psw_duration_months: z.number().int().min(0).max(120).nullable(),
  psw_eligibility: z.string().trim().max(600).nullable(),
  psw_job_search_rules: z.string().trim().max(600).nullable(),
  work_hours_term_weekly: z.number().min(0).max(168).nullable(),
  work_hours_break_weekly: z.number().min(0).max(168).nullable(),
  work_rights_notes: z.string().trim().max(600).nullable(),
  student_wage_hourly_min: z.number().nonnegative().max(1000).nullable(),
  student_wage_hourly_typical: z.number().nonnegative().max(1000).nullable(),
  pr_min_years: z.number().min(0).max(50).nullable(),
  pr_requirements: z.string().trim().max(700).nullable(),
  citizenship_min_years: z.number().min(0).max(50).nullable(),
  citizenship_requirements: z.string().trim().max(700).nullable(),
  dual_citizenship_allowed: z.boolean().nullable(),
  healthcare_summary: z.string().trim().max(600).nullable(),
  dependent_visa_rules: z.string().trim().max(600).nullable(),
  field_provenance: z.record(z.string(), FieldProvenanceItemSchema),
  source_urls: SourceUrlsSchema,
});

export const CityGuidePayloadSchema = z
  .object({
    cost_currency: IsoCurrencySchema.nullable(),
    rent_shared_room_monthly: z.number().nonnegative().max(1_000_000).nullable(),
    rent_studio_monthly: z.number().nonnegative().max(1_000_000).nullable(),
    groceries_monthly: z.number().nonnegative().max(500_000).nullable(),
    transit_pass_monthly: z.number().nonnegative().max(200_000).nullable(),
    insurance_monthly: z.number().nonnegative().max(200_000).nullable(),
    local_language_for_jobs: z.string().trim().max(500).nullable(),
    graduate_job_market: z.string().trim().max(600).nullable(),
    safety_summary: z.string().trim().max(500).nullable(),
    climate_summary: z.string().trim().max(500).nullable(),
    field_provenance: z.record(z.string(), FieldProvenanceItemSchema),
    source_urls: SourceUrlsSchema,
  })
  .refine(
    (c) =>
      c.cost_currency !== null ||
      (c.rent_shared_room_monthly === null &&
        c.rent_studio_monthly === null &&
        c.groceries_monthly === null &&
        c.transit_pass_monthly === null &&
        c.insurance_monthly === null),
    "cost_currency required when any monthly cost field is non-null"
  );

export const VisaAssessmentPayloadSchema = z
  .object({
    user_id: z.string().uuid(),
    student_visa_name: z.string().trim().max(140).nullable(),
    visa_rules_summary: z.string().trim().max(800).nullable(),
    financial_proof_amount: z.number().nonnegative().max(10_000_000).nullable(),
    financial_proof_currency: IsoCurrencySchema.nullable(),
    financial_proof_period: z.string().trim().max(60).nullable(),
    financial_proof_method: z.string().trim().max(140).nullable(),
    visa_fee_amount: z.number().nonnegative().max(100_000).nullable(),
    visa_fee_currency: IsoCurrencySchema.nullable(),
    processing_days_min: z.number().int().min(0).max(730).nullable(),
    processing_days_max: z.number().int().min(0).max(730).nullable(),
    required_documents: z.array(z.string().trim().min(1).max(160)).max(25),
    scholarship_eligibility: z.string().trim().max(600).nullable(),
    field_provenance: z.record(z.string(), FieldProvenanceItemSchema),
    source_urls: SourceUrlsSchema,
  })
  .refine(
    (v) => v.financial_proof_amount === null || v.financial_proof_currency !== null,
    "financial_proof_currency required when financial_proof_amount is set"
  )
  .refine(
    (v) => v.visa_fee_amount === null || v.visa_fee_currency !== null,
    "visa_fee_currency required when visa_fee_amount is set"
  )
  .refine(
    (v) =>
      v.processing_days_min === null ||
      v.processing_days_max === null ||
      v.processing_days_min <= v.processing_days_max,
    "processing_days_min must be <= processing_days_max"
  );

export const RelocationResponseSchema = z.object({
  country: CountryGuidePayloadSchema.optional(),
  city: CityGuidePayloadSchema.optional(),
  visa_assessments: z.array(VisaAssessmentPayloadSchema).max(2).optional(),
});
export type RelocationResponse = z.infer<typeof RelocationResponseSchema>;
```

**Example JSON (abbreviated `all` scope for Munich, Germany):**
```json
{
  "country": {
    "local_currency": "EUR",
    "psw_permit_name": "Residence Permit for Jobseekers (§20 Abs. 3 Nr. 1 AufenthG)",
    "psw_duration_months": 18,
    "psw_eligibility": "Graduates of recognized German higher-education degrees.",
    "psw_job_search_rules": "Unrestricted work allowed during 18-month search; must secure degree-matched role before converting to work permit/EU Blue Card.",
    "work_hours_term_weekly": 20,
    "work_hours_break_weekly": 40,
    "work_rights_notes": "140 full days or 280 half days per calendar year (or up to 20h/week during term).",
    "student_wage_hourly_min": 12.82,
    "student_wage_hourly_typical": 15.5,
    "pr_min_years": 2,
    "pr_requirements": "24 months of pension-insured employment after a German degree (or 21–27 months on EU Blue Card with B1/A1 German).",
    "citizenship_min_years": 5,
    "citizenship_requirements": "5 years lawful residence, B1 German, Einbürgerungstest, financial self-sufficiency.",
    "dual_citizenship_allowed": true,
    "healthcare_summary": "Mandatory statutory student insurance (~€130–145/mo under age 30).",
    "dependent_visa_rules": "Spouse family reunion allowed if living space and financial proof cover both.",
    "field_provenance": {
      "psw_duration_months": { "basis": "official_rule", "source_urls": ["https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/prospects-after"], "source_date": "2026-01-15" },
      "student_wage_hourly_typical": { "basis": "estimate", "source_urls": ["https://www.study-in-germany.de/en/plan-your-studies/financing/working/"], "source_date": null }
    },
    "source_urls": ["https://www.make-it-in-germany.com/en/study-vocational-training/studies-in-germany/prospects-after"]
  },
  "city": {
    "cost_currency": "EUR",
    "rent_shared_room_monthly": 750,
    "rent_studio_monthly": 1350,
    "groceries_monthly": 300,
    "transit_pass_monthly": 38,
    "insurance_monthly": 140,
    "local_language_for_jobs": "English viable in tech/research; B1–B2 German expected in most other sectors.",
    "graduate_job_market": "Strong engineering, automotive, and AI hub; competitive entry-level market.",
    "safety_summary": "Consistently among the safest major European cities.",
    "climate_summary": "Continental; cold snowy winters (-3 to 4°C) and warm summers (18–26°C).",
    "field_provenance": {
      "rent_shared_room_monthly": { "basis": "estimate", "source_urls": ["https://www.studierendenwerk-muenchen-oberbayern.de/en/accommodation/"], "source_date": null }
    },
    "source_urls": ["https://www.studierendenwerk-muenchen-oberbayern.de/en/accommodation/"]
  },
  "visa_assessments": [
    {
      "user_id": "11111111-1111-4111-8111-111111111111",
      "student_visa_name": "German National Visa for Study Purposes (Type D)",
      "visa_rules_summary": "Requires embassy appointment in country of residence plus admission letter and blocked account.",
      "financial_proof_amount": 11904,
      "financial_proof_currency": "EUR",
      "financial_proof_period": "per year",
      "financial_proof_method": "Blocked account (Sperrkonto) — €992/month",
      "visa_fee_amount": 75,
      "visa_fee_currency": "EUR",
      "processing_days_min": 30,
      "processing_days_max": 90,
      "required_documents": ["Passport", "University admission letter", "Sperrkonto confirmation", "Health insurance proof", "Degree transcripts"],
      "scholarship_eligibility": "Eligible for DAAD postgraduate scholarships; state-funded BAföG generally not available.",
      "field_provenance": {
        "financial_proof_amount": { "basis": "official_rule", "source_urls": ["https://www.auswaertiges-amt.de/en/visa-service"], "source_date": "2026-01-01" }
      },
      "source_urls": ["https://www.auswaertiges-amt.de/en/visa-service"]
    }
  ]
}
```

### 1.6 Graceful Failure & Field-Level Partial-Parse Pipeline (`src/lib/ai/partial-parse.ts`)

1. **Resilient JSON Extraction:** Call `@google/genai` with `responseMimeType: "application/json"` + `responseJsonSchema` + `tools: [{ googleSearch: {} }]`. If a model version returns an API error on combined schema + tool use, fall back once to prompt-enforced JSON + `tools: [{ googleSearch: {} }]` and extract the outermost `{ ... }` block (stripping markdown fences).
2. **Per-Field Partial Salvage (`salvageObject`):**
   - Run the strict schema first (`schema.safeParse(raw)`). On full pass, persist all fields (`outcome = "success"`).
   - On failure, validate field-by-field while keeping **coupled atomic groups** together so DB `CHECK` constraints can never be violated:
     - `universities`: `["application_fee_amount", "application_fee_currency"]`
     - `university_profile_assessments`: `["tuition_annual_amount", "tuition_currency"]`
     - `city_relocation_guides`: `["cost_currency", "rent_shared_room_monthly", "rent_studio_monthly", "groceries_monthly", "transit_pass_monthly", "insurance_monthly"]` (if `cost_currency` fails validation or is `null` while any cost is non-null, drop the entire cost group atomically)
     - `country_visa_assessments`: `["financial_proof_amount", "financial_proof_currency"]`, `["visa_fee_amount", "visa_fee_currency"]`, and `["processing_days_min", "processing_days_max"]` (if `min > max`, drop both atomically)
   - Validate array elements item-by-item (`programs`, `candidates`, `intakes`, `assessments`) so 1 malformed item never discards valid siblings.
   - Filter `assessments[].user_id` and `visa_assessments[].user_id` strictly against the allowlisted user IDs passed into the prompt; discard any hallucinated UUID.
   - If zero usable fields survive, or `source_urls` is empty when data was returned, abort persistence without touching existing cache and log `outcome = "failed"`.
   - If ≥ 1 field survives with drops, persist via `mergeAiUpdate`, log `outcome = "partial"`, and return `{ ok: true, partial: true, droppedFields }`.
3. **Failure Taxonomy (Typed Responses — Never 500 Crashes):**
   - `AI_QUOTA_EXCEEDED` (`LI002`) → HTTP `429`
   - `COOLDOWN_ACTIVE` (`< 12h` since `last_fetched_at`, unless `force: true`) → HTTP `429` with `retryAfterSeconds`
   - `UPSTREAM_RATE_LIMIT` (Gemini `429`) / `UPSTREAM_TIMEOUT` (`> 45s`) / `UPSTREAM_UNAVAILABLE` → HTTP `503`, logged via `complete_ai_call` in `finally`, existing Postgres cache untouched.

---

## 2. Core Pipelines & Algorithms

### 2.1 ROR v2 + Hipo Idempotent Seed Pipeline (`scripts/seed-universities.ts`)

Invoked via `pnpm run seed:universities` (supports `--dry-run`, `--limit=N`, and `--download` / `pnpm run seed:download`). Runs locally/CI with `SUPABASE_SERVICE_ROLE_KEY`. **Never called at runtime.**

- **Snapshot Hygiene:** `data/seed/` MUST stay in `.gitignore`. Raw ROR v2 dumps and Hipo JSON files are never committed to Git; `scripts/seed-universities.ts` reads local snapshots from `data/seed/` (or downloads fresh snapshots on explicit opt-in via `--download`).
- **Inputs:**
  1. `countries.json` — ISO 3166-1 alpha-2, official name, common aliases (`UK`, `USA`, `Deutschland`), ISO-4217 currency, continent.
  2. `ror-v2-data.json` — ROR Schema v2.1 dump filtered to `status === "active"` and `types` containing `"education"` (case-insensitive).
  3. `world_universities_and_domains.json` — Hipo static JSON snapshot.
- **Deterministic Deduplication Order:**
  1. **Upsert `countries`** (batch 250).
  2. **Pass 1 — ROR Primary:** extract `ror_id`, `ror_display` name, `aliases` (`alias` + `label` + `acronym`), `website_url`, normalized `domains[]` (lowercase, strip `www.`), and primary GeoNames location `locations[0]` → upsert `cities` (`on conflict (geonames_id)`, fallback `(country_id, name_norm, admin1_code)`), then upsert `universities` on `ror_id` (`source = 'seed_ror'`). `DO UPDATE` updates *only* seed identity columns and **never overwrites** AI-enriched columns (`admissions_url`, `intakes`, `verified_fields`, `pending_ai_update`, etc.). Build in-memory `domainIndex<"${country_id}:${domain}", univId>` (excluding generic hosts like `wordpress.com`, `blogspot.com`, `sites.google.com` and domains shared by `> 1` ROR org) and `nameIndex<"${country_id}:${name_norm}", univId>`.
  3. **Pass 2 — Hipo Merge:**
     - **Step 2a (Domain match):** match `${country_id}:${domain}` in `domainIndex` → union `domains[]`/`aliases[]`, backfill `website_url` if null, upgrade `source` to `'seed_ror_hipo'`.
     - **Step 2b (Exact normalized name match):** else match `${country_id}:${name_norm}` in `nameIndex` → same merge & upgrade.
     - **Step 2c (Unmatched Hipo row):** insert with `city_id = null`, `source = 'seed_hipo'`, `on conflict (country_id, city_id, name_norm)` (using `universities_dedupe_uq` with `NULLS NOT DISTINCT`).
- **Chunking & Verification:** Batch 500 rows per upsert. Print deterministic stats; double-running yields `0` net row growth.

### 2.2 Lightweight Server-Side URL Validator (`src/lib/url/validator.ts`)

1. **Scheme Gate:** `new URL(raw)` must use `protocol === "https:"`, no credentials, and port empty or `"443"`. Failure → `{ status: "needs_manual_link", reason: "invalid_scheme" }` (no network call).
2. **Allowlist Gate (Pre-Fetch):** normalized `hostname` must equal or be a subdomain (`*.d`) of `university.domains` (or `website_url` host) OR match `CENTRALIZED_PORTAL_ALLOWLIST` in `src/lib/url/portal-allowlist.ts` (`ucas.com`, `uni-assist.de`, `hochschulstart.de`, `studielink.nl`, `commonapp.org`, `ouac.on.ca`, `applyalberta.ca`, `educationplannerbc.ca`, `universityadmissions.se`, `antagning.se`, `studyinfo.fi`, `opintopolku.fi`, `campusfrance.org`, `parcoursup.fr`, `universitaly.it`, `cao.ie`, `vtac.edu.au`, `uac.edu.au`, `qtac.edu.au`, `tisc.edu.au`, `satac.edu.au`, `samordnaopptak.no`, `optagelse.dk`, `dges.gov.pt`, `applytexas.org`, `calstate.edu`, `universityofcalifornia.edu`). Failure → `{ status: "needs_manual_link", reason: "domain_not_allowlisted" }` (zero network call).
3. **SSRF Protection (Pre-Fetch & Every Redirect Hop):** `dns.lookup(hostname, { all: true })` must reject loopback, link-local, RFC1918, CGNAT (`100.64.0.0/10`), multicast, and IPv6 ULA/loopback (`127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `::1`, `fc00::/7`, `fe80::/10`).
4. **Bounded Probe:** Shared `AbortSignal.timeout(5000)`, `redirect: "manual"`, max **3 redirects** (re-running Gates 1–3 on each hop). Try `HEAD`; on `405`/`501`/`400`/`403`, try one `GET` with `Range: bytes=0-2047` and cancel body stream immediately.
5. **Classification & Fallback:**
   - `200–299` on allowlisted final host → **`verified`**
   - `403`/`429` bot-wall on allowlisted domain, `> 3` redirects, non-HTTPS/off-allowlist redirect → **`needs_manual_link`**
   - `404`/`410`/`5xx`/DNS/TLS/timeout → **`unreachable`**
   - **Fallback Link:** `buildAdmissionsFallbackUrl(uniName, cityName?)` → `https://www.google.com/search?q=<encoded "${uniName} official admissions portal">`.

### 2.3 `verified_fields` + `pending_ai_update` + Provenance Merge (`src/lib/ai/verified-merge.ts`)

Pure, unit-tested helper shared across all AI-enriched tables (`universities`, `university_programs`, `university_profile_assessments`, `country_relocation_guides`, `city_relocation_guides`, `country_visa_assessments`).

**Atomic Field Groups (Constraint Safety):**
Paired/dependent columns are locked, staged, and resolved atomically:
- `application_fee`: `["application_fee_amount", "application_fee_currency"]`
- `tuition`: `["tuition_annual_amount", "tuition_currency"]`
- `city_costs`: `["cost_currency", "rent_shared_room_monthly", "rent_studio_monthly", "groceries_monthly", "transit_pass_monthly", "insurance_monthly"]`
- `financial_proof`: `["financial_proof_amount", "financial_proof_currency"]`
- `visa_fee`: `["visa_fee_amount", "visa_fee_currency"]`
- `processing_days`: `["processing_days_min", "processing_days_max"]`

**Merge & Provenance Rules:**
```ts
for (const group of fieldGroups) {
  const incomingVal  = pickGroup(incoming, group);
  const existingVal  = pickGroup(existingRow, group);
  const incomingProv = pickProvenance(incomingProvenance, group); // relocation tables only

  // 1. Dropped during partial parse -> skip
  if (isUndefinedGroup(incomingVal)) continue;

  // 2. Zero-wipe invariant: AI returning null NEVER erases an existing non-null value
  if (isNullGroup(incomingVal) && !isNullGroup(existingVal)) continue;

  // 3. No semantic change -> clear any obsolete staged conflict; update provenance only if unverified
  if (deepNormalizedEqual(existingVal, incomingVal)) {
    delete nextPendingFields[group.key];
    if (!isLocked(group, verifiedFields) && incomingProv) {
      Object.assign(nextFieldProvenance, incomingProv);
    }
    continue;
  }

  // 4. Verified field protection -> NEVER overwrite column OR field_provenance[col]; stage both
  if (isLocked(group, verifiedFields)) {
    nextPendingFields[group.key] = {
      current: existingVal,
      proposed: incomingVal,
      ...(incomingProv ? { proposed_provenance: incomingProv } : {}),
    };
  } else {
    // 5. Unverified field -> apply value + provenance immediately and clear stale pending entry
    Object.assign(directUpdates, incomingVal);
    if (incomingProv) Object.assign(nextFieldProvenance, incomingProv);
    delete nextPendingFields[group.key];
  }
}
```

**Resolution Actions:**
- **Manual Edit:** updates column(s), auto-locks `verified_fields[col] = { by: userId, at: now }` (optional unlock), clears group from `pending_ai_update`, and marks `field_provenance[col]` updated if edited on relocation tables.
- **Approve Proposed (field or all):** applies `proposed` into column(s) AND applies `proposed_provenance` into `field_provenance` atomically (if present), refreshes `verified_fields[col]` timestamp/user (preserving the lock), and deletes the group from `pending_ai_update` (`null` when empty).
- **Dismiss / Keep Verified (field or all):** leaves column(s), lock, and `field_provenance` untouched; removes the group from `pending_ai_update` (`null` when empty).

---

## 3. Next.js App Router Folder Structure

```text
src/
├── app/
│   ├── layout.tsx                        # Root layout, theme, toast provider
│   ├── login/page.tsx                    # Email/password login (no signup link)
│   ├── auth/callback/route.ts            # Supabase auth callback + allowlist gate
│   ├── (app)/                            # Protected route group (middleware + layout gate)
│   │   ├── layout.tsx                    # Nav shell, Realtime provider, AI quota pill
│   │   ├── page.tsx                      # Redirect -> /my-applications
│   │   ├── discover/page.tsx             # Tier 1 search, Tier 2 city scan, Tier 3 lookup, Tier 4 modal
│   │   ├── universities/[id]/page.tsx    # University detail + Assessments + Relocation tab
│   │   ├── my-applications/page.tsx      # View 1: Active tracks (excludes Not Applying)
│   │   ├── city-plans/page.tsx           # View 2: Country -> City Plan -> Shortlist board
│   │   ├── compare/page.tsx              # View 3: Comparison Matrix (FX converted, nulls explicit)
│   │   └── settings/page.tsx             # Editable user_profiles + AI monthly usage meter
│   └── api/
│       ├── health/route.ts               # Daily keep-alive (`select 1`) for Supabase Free
│       ├── cron/fx/route.ts              # Daily USD FX ingest (CRON_SECRET + service role)
│       └── ai/
│           ├── university/refresh/route.ts   # Module B refresh (maxDuration = 60)
│           ├── university/lookup/route.ts    # Tier 3 direct lookup (maxDuration = 60)
│           ├── city-scan/route.ts            # Tier 2 city web scan (maxDuration = 60, M3)
│           └── relocation/refresh/route.ts   # Module C guide/visa refresh (maxDuration = 60, M3)
├── actions/                              # Server Actions (offline-safe CRUD)
│   ├── profile.ts                        # updateProfile
│   ├── universities.ts                   # createManualUniversity, setUniversityCity, updateManualField, addCustomProgram, revalidateUrl
│   ├── shortlist.ts                      # shortlistUniversity, setCityAndShortlist, removeShortlistItem, updateCityPlan, updateShortlistItem
│   ├── applications.ts                   # upsertMyApplication, deleteMyApplication, toggleChecklistItem, addChecklistItem, deleteChecklistItem, savePrivateNotes
│   └── verification.ts                   # toggleVerifiedField, resolvePendingUpdate
├── components/
│   ├── discover/                         # SearchBar, UniversityCard, ManualAddModal, SetCityDialog, LookupDialog
│   ├── university/                       # ProfileAssessments, ProgramPicker, RelocationTab, PendingDiffModal, VerifiedBadge, LinkStatusBadge
│   ├── board/                            # MyApplicationsList, CityPlanCard, TrackDrawer, ChecklistPanel, PrivateNotesBox
│   ├── compare/                          # ComparisonMatrixTable
│   └── ui/                               # Minimal Tailwind primitives (Button, Badge, Dialog, EmptyNull)
├── lib/
│   ├── supabase/
│   │   ├── client.ts                     # Browser client (anon key, Realtime)
│   │   ├── server.ts                     # Server Component / Action / Route client + requireAllowedUser()
│   │   └── admin.ts                      # Service-role client (ONLY scripts/ & api/cron/fx/)
│   ├── ai/
│   │   ├── gemini.ts                     # ONLY file importing `@google/genai` (never `@google/generative-ai`)
│   │   ├── prompts.ts                    # Dynamic prompt builders injecting user_profiles from DB
│   │   ├── partial-parse.ts              # Field-level Zod salvage + atomic pair handling
│   │   ├── verified-merge.ts             # verified_fields + pending_ai_update + provenance merge engine
│   │   ├── runner.ts                     # 6-step runGroundedAiJob wrapper + 12h cooldown
│   │   └── schemas/                      # common.ts, city-scan.ts, direct-lookup.ts, university-intel.ts, relocation.ts
│   ├── url/
│   │   ├── validator.ts                  # HTTPS + allowlist + SSRF + 5s/3-hop probe + fallback helper
│   │   └── portal-allowlist.ts           # Centralized admissions portal domains
│   ├── fx/convert.ts                     # Pure USD-pivot currency conversion + "as of" formatter
│   ├── validation/common.ts              # Shared Server Action input schemas
│   └── db/types.ts                       # Generated Supabase Database types
└── middleware.ts                         # Session refresh + redirect unauthenticated/non-allowlisted to /login
scripts/
└── seed-universities.ts                  # Idempotent ROR v2 + Hipo seed (`pnpm run seed:universities`)
supabase/
├── migrations/                           # Canonical SQL migrations from docs/schema.md
└── tests/                                # SQL RLS, trigger, and quota verification suites
```

---

## 4. Server Action & Route Handler Contracts

### 4.1 Server Action Envelope & Contracts (Offline-Safe, Authenticated)

Every Server Action calls `requireAllowedUser()`, validates input with Zod, runs under the caller's Supabase JWT (RLS active), and returns:

```ts
export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "UNAUTHENTICATED"
        | "FORBIDDEN"
        | "VALIDATION_ERROR"
        | "CITY_REQUIRED"
        | "PARTNER_ACTIVE_TRACK"
        | "PROGRAM_MISMATCH"
        | "NOT_FOUND"
        | "CONFLICT"
        | "INTERNAL";
      message: string;
      meta?: Record<string, unknown>;
    };
```

| File | Action | Input (Zod) | Behavior & Error Mapping |
| :--- | :--- | :--- | :--- |
| `profile.ts` | `updateProfile` | Partial profile fields (validated scales/dates/currencies) | Upserts caller's `user_profiles`; trigger bumps `profile_version` on AI-relevant edits. |
| `universities.ts` | `createManualUniversity` | `{ name, countryId, cityId?, newCityName?, websiteUrl? }` | Resolves/creates `cities(source='manual')` if needed; inserts `universities(source='manual')`. 100% offline. |
| `universities.ts` | `setUniversityCity` | `{ universityId, cityId?, newCityName? }` | Sets `city_id` on cityless Hipo row (matching `country_id`). |
| `universities.ts` | `addCustomProgram` | `{ universityId, name, degreeLevel?, programUrl? }` | Inserts `university_programs(is_custom=true)`. |
| `universities.ts` | `updateManualField` | `{ table, recordId, fields, lockVerified? }` | Updates editable columns; auto-locks `verified_fields` by default and clears matching `pending_ai_update` keys. |
| `universities.ts` | `revalidateUrl` | `{ table, recordId, column }` | Re-runs `lib/url/validator.ts` on demand and updates `*_url_status` + `*_url_checked_at`. |
| `shortlist.ts` | `shortlistUniversity` | `{ universityId, priorityRank?, sharedNotes? }` | Calls `public.shortlist_university` RPC (`SECURITY INVOKER`). Catches SQLSTATE `LI001` → `{ ok: false, code: "CITY_REQUIRED", meta: { universityId, countryId } }`. |
| `shortlist.ts` | `setCityAndShortlist` | `{ universityId, cityId?, newCityName? }` | Resolves/creates city, updates `universities.city_id`, retries `shortlist_university` RPC once. |
| `shortlist.ts` | `removeShortlistItem` | `{ shortlistItemId }` | Chains `.delete().eq("id", shortlistItemId).select("id")`. If `0` rows returned (RLS silent delete), queries `shortlist_items` by `id`: if row still exists → `PARTNER_ACTIVE_TRACK`; else → `NOT_FOUND`. |
| `shortlist.ts` | `updateCityPlan` / `updateShortlistItem` | `{ id, priorityRank?, sharedNotes?, campusNotes? }` | Shared collaborative updates; triggers Realtime push. |
| `applications.ts` | `upsertMyApplication` | `{ shortlistItemId, status, programId?, programUrl?, portalUrl?, portalType?, portalReferenceId?, targetIntake?, deadline?, sharedNotes? }` | Upserts caller's track (`user_id = auth.uid()`). Maps `LI003` → `PROGRAM_MISMATCH`. Never accepts passwords (only `portalReferenceId`). |
| `applications.ts` | `toggleChecklistItem` / `addChecklistItem` / `deleteChecklistItem` | `{ itemId, isDone }` / `{ applicationId, itemKey, label, dueDate? }` | Owner-only via RLS; triggers Realtime push. |
| `applications.ts` | `savePrivateNotes` | `{ applicationId, body }` | Upserts `application_private_notes` (`user_id = auth.uid()`). Never broadcast via Realtime. |
| `verification.ts` | `toggleVerifiedField` | `{ table, recordId, fieldGroupKey, locked }` | Locks/unlocks atomic field group in `verified_fields`. |
| `verification.ts` | `resolvePendingUpdate` | `{ table, recordId, decision: "accept" \| "dismiss", fieldGroupKeys?: string[] }` | Applies or discards staged conflicts in `pending_ai_update`, updating `field_provenance` atomically on accept and keeping verified locks intact. |

### 4.2 Route Handler Contracts & RPC Hardening

- **RPC Security:** `shortlist_university` (`SECURITY INVOKER`) and `reserve_ai_call`, `complete_ai_call`, `ai_quota_status`, `ai_quota_limits` (`SECURITY DEFINER`) all revoke execute from `public, anon` and grant execute only to `authenticated`. Every `SECURITY DEFINER` quota RPC enforces `public.is_allowed_user()` (`42501`) as its first statement.
- **6-Step AI Execution Wrapper (`runGroundedAiJob`):**
  1. `requireAllowedUser()` (`401`/`403`)
  2. 12h per-row cooldown check (`429 COOLDOWN_ACTIVE` unless `force: true`)
  3. `reserve_ai_call(op, targetRef, estimatedQueries)` (`LI002` → `429 AI_QUOTA_EXCEEDED`)
  4. `try`: `lib/ai/gemini.ts` (`@google/genai`, 45s timeout) → `salvageObject` → `lib/url/validator.ts` → `mergeAiUpdate` → persist under caller JWT
  5. `finally`: `complete_ai_call(logId, outcome, actualWebSearchQueries, promptTokens, outputTokens, errorCode)`
  6. Return typed JSON (`{ ok, partial?, droppedFields?, pendingConflictsCount?, quota }`).

| Route | Method | Auth | Request | Response / Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Daily Vercel Cron | — | Runs `select 1` to prevent 7-day Supabase Free pause. Returns `{ ok: true }`. |
| `/api/cron/fx` | `GET` | `Authorization: Bearer $CRON_SECRET` | — | Fetches `open.er-api.com/v6/latest/USD` (fallback `fawazahmed0/currency-api`), upserts `fx_rates` via `lib/supabase/admin.ts`. |
| `/api/ai/university/refresh` | `POST` | Allowed user | `{ universityId, force?: boolean }` | `maxDuration = 60`. Injects both `user_profiles`, runs Contract C, validates URLs, merges shared + programs + 2 assessments. Est. queries: `6`. |
| `/api/ai/university/lookup` | `POST` | Allowed user | `{ query?, city?, countryId?, websiteUrl? }` | `maxDuration = 60`. Runs Contract B, dedupes against existing `universities`, resolves/creates `cities(source='ai_lookup')` + `universities(source='ai_lookup')`. Est. queries: `4`. |
| `/api/ai/city-scan` *(M3)* | `POST` | Allowed user | `{ cityId, force?: boolean }` | `maxDuration = 60`. Loads existing schools in `cityId`, runs Contract A, dedupes, inserts `source='ai_city_scan'`. Est. queries: `5`. |
| `/api/ai/relocation/refresh` *(M3)* | `POST` | Allowed user | `{ countryId, cityId?, scope: "country" \| "city" \| "visa" \| "all", force?: boolean }` | `maxDuration = 60`. Loads both `user_profiles`, runs Contract D, merges guides + visa rows with provenance-aware verified protection. Est. queries: `6`. |
