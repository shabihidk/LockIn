import type { Database } from "@/lib/db/types";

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
- ONLY cite URLs in source_urls[] that appeared verbatim in the retrieved [SOURCE ...] URL lines.`;
}

export function appendWebSearchContext(prompt: string, formattedContext: string): string {
  return `${prompt}

Retrieved Web Search Context (cite ONLY verbatim URLs from these sources):
${formattedContext}`;
}
