import type { Database } from "@/lib/db/types";
import type { RelocationScope } from "./schemas/relocation";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

export interface DynamicProfileContext {
  user_id: string;
  display_name: string;
  passport_country_id: string | null;
  residence_country_id: string | null;
  current_degree_level: string | null;
  current_degree_name: string | null;
  gpa: number | null;
  gpa_scale_min: number | null;
  gpa_scale_max: number | null;
  gpa_higher_is_better: boolean;
  gpa_scale_label: string | null;
  target_degree_level: string | null;
  target_fields: string[];
  english_test_type: string | null;
  english_overall_score: number | null;
  english_subscores: unknown;
  max_annual_tuition: number | null;
  living_budget_monthly: number | null;
  budget_currency: string | null;
  reference_currency: string;
}

export function serializeProfilesForPrompt(profiles: UserProfileRow[]): DynamicProfileContext[] {
  return profiles.map((p) => ({
    user_id: p.user_id,
    display_name: p.display_name,
    passport_country_id: p.passport_country_id,
    residence_country_id: p.residence_country_id,
    current_degree_level: p.current_degree_level,
    current_degree_name: p.current_degree_name,
    gpa: p.gpa,
    gpa_scale_min: p.gpa_scale_min,
    gpa_scale_max: p.gpa_scale_max,
    gpa_higher_is_better: p.gpa_higher_is_better,
    gpa_scale_label: p.gpa_scale_label,
    target_degree_level: p.target_degree_level,
    target_fields: p.target_fields,
    english_test_type: p.english_test_type,
    english_overall_score: p.english_overall_score,
    english_subscores: p.english_subscores,
    max_annual_tuition: p.max_annual_tuition,
    living_budget_monthly: p.living_budget_monthly,
    budget_currency: p.budget_currency,
    reference_currency: p.reference_currency,
  }));
}

export const UNIVERSITY_INTEL_SYSTEM_INSTRUCTION = `You are a meticulous international university admissions researcher.
Use Google Search Grounding to verify facts from official university websites and centralized admissions portals (such as UCAS, Uni-Assist, Studielink, Common App, OUAC, Campus France).
Strict rules:
1. NEVER fabricate dates, tuition fees, URLs, or requirements. If an authoritative figure cannot be found, set that field to null.
2. Output monetary amounts strictly in their ORIGINAL currency (ISO 4217 code); never convert currencies yourself.
3. Every URL in admissions_url, program_url, and source_urls MUST start with https://.
4. Include every primary official URL you relied on inside source_urls[] in the JSON output itself.
5. Produce one assessment entry per provided user_id, copying each user_id UUID verbatim.`;

export function buildUniversityIntelPrompt(params: {
  university: {
    name: string;
    aliases: string[];
    countryId: string;
    countryName: string | null;
    cityName: string | null;
    websiteUrl: string | null;
    domains: string[];
  };
  profiles: UserProfileRow[];
}): string {
  const serializedProfiles = serializeProfilesForPrompt(params.profiles);
  return `Research official admissions, degree programs, tuition, and tailored applicant eligibility for:
University: ${params.university.name}
Aliases: ${params.university.aliases.join(", ") || "None"}
Location: ${params.university.cityName ?? "Unknown city"}, ${params.university.countryName ?? params.university.countryId} (${params.university.countryId})
Official Website: ${params.university.websiteUrl ?? "Unknown"}
Known Official Domains: ${params.university.domains.join(", ") || "Unknown"}

Applicant Profiles (loaded dynamically; generate one assessment per user_id):
${JSON.stringify(serializedProfiles, null, 2)}

Return a single JSON object with keys:
- "shared": {
    "admissions_url": string|null (https://),
    "portal_type": "direct_portal"|"centralized_system"|"email_other"|null,
    "centralized_portal_name": string|null,
    "intakes": [{"label": string, "start_month": 1..12|null, "open_date": "YYYY-MM-DD"|null, "close_date": "YYYY-MM-DD"|null, "notes": string|null}] | null,
    "application_fee_amount": number|null,
    "application_fee_currency": "ISO-4217"|null,
    "programs": [{"name": string, "degree_level": "foundation"|"diploma"|"certificate"|"bachelor"|"master"|"phd"|"other"|null, "field_of_study": string|null, "language_of_instruction": string|null, "duration_months": number|null, "program_url": string|null}],
    "source_urls": string[] (min 1 https:// URL)
  }
- "assessments": [
    {
      "user_id": "<exact uuid from Applicant Profiles>",
      "best_matching_programs": [{"name": string, "degree_level": ...|null, "fit_note": string}],
      "tuition_category": "domestic"|"eu_eea"|"international"|"unknown"|null,
      "tuition_annual_amount": number|null,
      "tuition_currency": "ISO-4217"|null,
      "gpa_requirement": string|null,
      "english_requirement": string|null,
      "nationality_requirement": string|null,
      "credential_evaluation": string|null,
      "eligibility_tag": "likely_eligible"|"borderline"|"verify_manually"|null,
      "eligibility_rationale": string|null (<= 800 chars),
      "source_urls": string[] (min 1 https:// URL)
    }
  ]`;
}

export const DIRECT_LOOKUP_SYSTEM_INSTRUCTION = `You are a global higher-education directory resolver.
Use Google Search Grounding to identify the exact accredited university or college requested by name, city/country, or official website URL.
Strict rules:
1. If no real, verifiable higher-education institution matches, set "found": false and other nullable fields to null with "source_urls": [].
2. Never invent URLs or countries. All URLs must start with https://.
3. Include official verification URLs in source_urls[].`;

export function buildDirectLookupPrompt(params: {
  query?: string;
  city?: string;
  countryId?: string;
  websiteUrl?: string;
}): string {
  return `Resolve the canonical university record for this lookup request:
- Query / Name: ${params.query ?? "Not provided"}
- City hint: ${params.city ?? "Not provided"}
- Country hint (ISO-2): ${params.countryId ?? "Not provided"}
- Official Website URL hint: ${params.websiteUrl ?? "Not provided"}

Return a single JSON object with keys:
{
  "found": boolean,
  "name": string | null,
  "aliases": string[],
  "country_id": "ISO-2" | null,
  "city_name": string | null,
  "admin1_name": string | null,
  "website_url": string | null (https://),
  "domains": string[] (lowercase hostnames without www.),
  "admissions_url": string | null (https://),
  "portal_type": "direct_portal" | "centralized_system" | "email_other" | null,
  "centralized_portal_name": string | null,
  "source_urls": string[] (https://)
}`;
}

export function buildTavilySystemInstruction(baseInstruction: string): string {
  return `${baseInstruction}

WEB SEARCH CONTEXT RULES (STRICT ZERO-FABRICATION):
- Extract facts ONLY from the [SOURCE ...] blocks provided in the user prompt.
- If a figure, date, fee, requirement, or URL is NOT explicitly stated in the provided [SOURCE ...] context, set that field to null (or "found": false if the institution cannot be verified).
- ONLY cite URLs in source_urls[] and field_provenance[*].source_urls[] that appeared verbatim in the retrieved [SOURCE ...] URL lines.`;
}

export function appendWebSearchContext(prompt: string, formattedContext: string): string {
  return `${prompt}

Retrieved Web Search Context (cite ONLY verbatim URLs from these sources):
${formattedContext}`;
}

export const CITY_SCAN_SYSTEM_INSTRUCTION = `You are a global higher-education directory researcher.
Use Google Search Grounding to find accredited universities, universities of applied sciences, branch campuses, and degree-granting colleges in the specified city.
Strict rules:
1. Do NOT repeat institutions already listed in the existing-universities exclusion list.
2. NEVER fabricate institutions or URLs. Every website_url, admissions_url, and source_urls[] entry must start with https://.
3. Return at most 25 verifiable institutions actually located in that city and country.`;

export function buildCityScanPrompt(params: {
  cityName: string;
  admin1Name?: string | null;
  countryName: string | null;
  countryId: string;
  existingUniversities: Array<{ name: string; domains: string[] }>;
}): string {
  const location = [params.cityName, params.admin1Name, params.countryName ?? params.countryId]
    .filter(Boolean)
    .join(", ");

  const existingList =
    params.existingUniversities.length > 0
      ? params.existingUniversities
          .slice(0, 100)
          .map((u) => `- ${u.name}${u.domains.length ? ` (${u.domains.join(", ")})` : ""}`)
          .join("\n")
      : "None";

  return `Discover accredited higher-education institutions in:
City: ${location} (${params.countryId})

Already in our database for this city (DO NOT repeat these):
${existingList}

Return a single JSON object:
{
  "candidates": [
    {
      "name": string,
      "aliases": string[],
      "institution_kind": "research_university"|"applied_sciences"|"branch_campus"|"college_institute",
      "website_url": string|null (https://),
      "admissions_url": string|null (https://),
      "city_name": string,
      "country_id": "${params.countryId}",
      "source_urls": string[] (1..5 https:// URLs)
    }
  ],
  "source_urls": string[] (1..20 https:// URLs)
}`;
}

export const RELOCATION_SYSTEM_INSTRUCTION = `You are a meticulous international student relocation, immigration, and cost-of-living researcher.
Use Google Search Grounding to verify official government immigration rules, post-study work rights, PR/citizenship timelines, student visa financial proof rules, and realistic city living costs.
Strict rules:
1. NEVER fabricate numbers, currencies, durations, or URLs. If an authoritative figure cannot be found, set that field to null.
2. Output monetary amounts strictly in their ORIGINAL local/official currency (ISO 4217 code); never convert currencies yourself.
3. Every URL in source_urls[] and field_provenance[*].source_urls[] MUST start with https://.
4. For field_provenance, tag official government/statutory rules as "official_rule" (with source_date "YYYY-MM-DD" if known, else null) and market/living-cost ranges as "estimate".
5. Produce one visa_assessments entry per provided user_id when visa data is requested, copying each user_id UUID verbatim and tailoring to their passport_country_id and residence_country_id.`;

export function buildRelocationPrompt(params: {
  countryId: string;
  countryName: string | null;
  localCurrencyHint: string | null;
  cityName: string | null;
  scope: RelocationScope;
  includeCity: boolean;
  profiles: UserProfileRow[];
  passportCountryNames?: Record<string, string>;
}): string {
  const countryLabel = `${params.countryName ?? params.countryId} (${params.countryId})`;
  const serializedProfiles = serializeProfilesForPrompt(params.profiles);
  const passportLines = serializedProfiles
    .map((p) => {
      const passportName = p.passport_country_id
        ? (params.passportCountryNames?.[p.passport_country_id] ?? p.passport_country_id)
        : "Not specified";
      return `- user_id=${p.user_id} (${p.display_name}): passport=${passportName} (${p.passport_country_id ?? "null"}), residence=${p.residence_country_id ?? "null"}, target_degree=${p.target_degree_level ?? "null"}`;
    })
    .join("\n");

  const sections: string[] = [];
  if (params.scope === "country" || params.scope === "all") {
    sections.push(`- "country": {
    "local_currency": "ISO-4217"|null (hint: ${params.localCurrencyHint ?? "unknown"}),
    "psw_permit_name": string|null,
    "psw_duration_months": integer|null,
    "psw_eligibility": string|null,
    "psw_job_search_rules": string|null,
    "work_hours_term_weekly": number|null,
    "work_hours_break_weekly": number|null,
    "work_rights_notes": string|null,
    "student_wage_hourly_min": number|null,
    "student_wage_hourly_typical": number|null,
    "pr_min_years": number|null,
    "pr_requirements": string|null,
    "citizenship_min_years": number|null,
    "citizenship_requirements": string|null,
    "dual_citizenship_allowed": boolean|null,
    "healthcare_summary": string|null,
    "dependent_visa_rules": string|null,
    "field_provenance": { "<column_name>": { "basis": "official_rule"|"estimate", "source_urls": string[], "source_date": "YYYY-MM-DD"|null } },
    "source_urls": string[] (min 1 https:// URL)
  }`);
  }

  if ((params.scope === "city" || params.scope === "all") && params.includeCity && params.cityName) {
    sections.push(`- "city": {
    "cost_currency": "ISO-4217"|null (required if any monthly cost is non-null),
    "rent_shared_room_monthly": number|null,
    "rent_studio_monthly": number|null,
    "groceries_monthly": number|null,
    "transit_pass_monthly": number|null,
    "insurance_monthly": number|null,
    "local_language_for_jobs": string|null,
    "graduate_job_market": string|null,
    "safety_summary": string|null,
    "climate_summary": string|null,
    "field_provenance": { "<column_name>": { "basis": "official_rule"|"estimate", "source_urls": string[], "source_date": "YYYY-MM-DD"|null } },
    "source_urls": string[] (min 1 https:// URL)
  }`);
  }

  if (params.scope === "visa" || params.scope === "all") {
    sections.push(`- "visa_assessments": [
    {
      "user_id": "<exact uuid from Applicant Profiles>",
      "student_visa_name": string|null,
      "visa_rules_summary": string|null,
      "financial_proof_amount": number|null,
      "financial_proof_currency": "ISO-4217"|null (required when financial_proof_amount is non-null),
      "financial_proof_period": string|null ("per year" | "per month" | "total"),
      "financial_proof_method": string|null,
      "visa_fee_amount": number|null,
      "visa_fee_currency": "ISO-4217"|null (required when visa_fee_amount is non-null),
      "processing_days_min": integer|null,
      "processing_days_max": integer|null (must be >= processing_days_min when both set),
      "required_documents": string[],
      "scholarship_eligibility": string|null,
      "field_provenance": { "<column_name>": { "basis": "official_rule"|"estimate", "source_urls": string[], "source_date": "YYYY-MM-DD"|null } },
      "source_urls": string[] (min 1 https:// URL)
    }
  ]`);
  }

  return `Research relocation, living cost, and student visa intelligence for:
Destination Country: ${countryLabel}
Destination City: ${params.cityName ?? "N/A (country-level scope)"}
Requested Scope: ${params.scope}

Applicant Profiles (loaded dynamically):
${passportLines || "None"}

Full Profile JSON:
${JSON.stringify(serializedProfiles, null, 2)}

Return a single JSON object containing ONLY these top-level keys:
${sections.join("\n")}`;
}
