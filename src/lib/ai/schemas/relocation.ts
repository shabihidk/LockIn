import { z } from "zod";
import {
  FieldProvenanceItemSchema,
  IsoCurrencySchema,
  SourceUrlsSchema,
} from "./common";

export type RelocationScope = "country" | "city" | "visa" | "all";

export const CountryGuideObjectSchema = z.object({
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

export const CountryGuidePayloadSchema = CountryGuideObjectSchema;

export const CityGuideObjectSchema = z.object({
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
});

// Contract D Refine #1: cityg_cost_ccy
export const CityGuidePayloadSchema = CityGuideObjectSchema.refine(
  (c) =>
    c.cost_currency !== null ||
    (c.rent_shared_room_monthly === null &&
      c.rent_studio_monthly === null &&
      c.groceries_monthly === null &&
      c.transit_pass_monthly === null &&
      c.insurance_monthly === null),
  "cost_currency required when any monthly cost field is non-null"
);

export const VisaAssessmentObjectSchema = z.object({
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
});

// Contract D Refines #2, #3, #4: cva_proof_ccy, cva_fee_ccy, cva_processing
export const VisaAssessmentPayloadSchema = VisaAssessmentObjectSchema.refine(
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

export type CountryGuidePayload = z.infer<typeof CountryGuidePayloadSchema>;
export type CityGuidePayload = z.infer<typeof CityGuidePayloadSchema>;
export type VisaAssessmentPayload = z.infer<typeof VisaAssessmentPayloadSchema>;
export type RelocationResponse = z.infer<typeof RelocationResponseSchema>;

export const COUNTRY_GUIDE_KEYS = [
  "local_currency",
  "psw_permit_name",
  "psw_duration_months",
  "psw_eligibility",
  "psw_job_search_rules",
  "work_hours_term_weekly",
  "work_hours_break_weekly",
  "work_rights_notes",
  "student_wage_hourly_min",
  "student_wage_hourly_typical",
  "pr_min_years",
  "pr_requirements",
  "citizenship_min_years",
  "citizenship_requirements",
  "dual_citizenship_allowed",
  "healthcare_summary",
  "dependent_visa_rules",
] as const;

export const CITY_GUIDE_KEYS = [
  "cost_currency",
  "rent_shared_room_monthly",
  "rent_studio_monthly",
  "groceries_monthly",
  "transit_pass_monthly",
  "insurance_monthly",
  "local_language_for_jobs",
  "graduate_job_market",
  "safety_summary",
  "climate_summary",
] as const;

export const VISA_ASSESSMENT_KEYS = [
  "student_visa_name",
  "visa_rules_summary",
  "financial_proof_amount",
  "financial_proof_currency",
  "financial_proof_period",
  "financial_proof_method",
  "visa_fee_amount",
  "visa_fee_currency",
  "processing_days_min",
  "processing_days_max",
  "required_documents",
  "scholarship_eligibility",
] as const;

const PROVENANCE_ITEM_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["basis", "source_urls", "source_date"],
  properties: {
    basis: { type: "string", enum: ["official_rule", "estimate"] },
    source_urls: { type: "array", items: { type: "string" } },
    source_date: { type: ["string", "null"] },
  },
};

function buildFieldProvenanceJsonSchema(keys: readonly string[]): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const key of keys) {
    properties[key] = PROVENANCE_ITEM_JSON_SCHEMA;
  }
  return {
    type: "object",
    additionalProperties: false,
    properties,
  };
}

const COUNTRY_GUIDE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [...COUNTRY_GUIDE_KEYS, "field_provenance", "source_urls"],
  properties: {
    local_currency: { type: ["string", "null"] },
    psw_permit_name: { type: ["string", "null"] },
    psw_duration_months: { type: ["integer", "null"] },
    psw_eligibility: { type: ["string", "null"] },
    psw_job_search_rules: { type: ["string", "null"] },
    work_hours_term_weekly: { type: ["number", "null"] },
    work_hours_break_weekly: { type: ["number", "null"] },
    work_rights_notes: { type: ["string", "null"] },
    student_wage_hourly_min: { type: ["number", "null"] },
    student_wage_hourly_typical: { type: ["number", "null"] },
    pr_min_years: { type: ["number", "null"] },
    pr_requirements: { type: ["string", "null"] },
    citizenship_min_years: { type: ["number", "null"] },
    citizenship_requirements: { type: ["string", "null"] },
    dual_citizenship_allowed: { type: ["boolean", "null"] },
    healthcare_summary: { type: ["string", "null"] },
    dependent_visa_rules: { type: ["string", "null"] },
    field_provenance: buildFieldProvenanceJsonSchema(COUNTRY_GUIDE_KEYS),
    source_urls: { type: "array", items: { type: "string" } },
  },
};

const CITY_GUIDE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [...CITY_GUIDE_KEYS, "field_provenance", "source_urls"],
  properties: {
    cost_currency: { type: ["string", "null"] },
    rent_shared_room_monthly: { type: ["number", "null"] },
    rent_studio_monthly: { type: ["number", "null"] },
    groceries_monthly: { type: ["number", "null"] },
    transit_pass_monthly: { type: ["number", "null"] },
    insurance_monthly: { type: ["number", "null"] },
    local_language_for_jobs: { type: ["string", "null"] },
    graduate_job_market: { type: ["string", "null"] },
    safety_summary: { type: ["string", "null"] },
    climate_summary: { type: ["string", "null"] },
    field_provenance: buildFieldProvenanceJsonSchema(CITY_GUIDE_KEYS),
    source_urls: { type: "array", items: { type: "string" } },
  },
};

const VISA_ASSESSMENTS_JSON_SCHEMA: Record<string, unknown> = {
  type: "array",
  items: {
    type: "object",
    additionalProperties: false,
    required: ["user_id", ...VISA_ASSESSMENT_KEYS, "field_provenance", "source_urls"],
    properties: {
      user_id: { type: "string" },
      student_visa_name: { type: ["string", "null"] },
      visa_rules_summary: { type: ["string", "null"] },
      financial_proof_amount: { type: ["number", "null"] },
      financial_proof_currency: { type: ["string", "null"] },
      financial_proof_period: { type: ["string", "null"] },
      financial_proof_method: { type: ["string", "null"] },
      visa_fee_amount: { type: ["number", "null"] },
      visa_fee_currency: { type: ["string", "null"] },
      processing_days_min: { type: ["integer", "null"] },
      processing_days_max: { type: ["integer", "null"] },
      required_documents: { type: "array", items: { type: "string" } },
      scholarship_eligibility: { type: ["string", "null"] },
      field_provenance: buildFieldProvenanceJsonSchema(VISA_ASSESSMENT_KEYS),
      source_urls: { type: "array", items: { type: "string" } },
    },
  },
};

export function buildRelocationResponseJsonSchema(
  scope: RelocationScope,
  includeCity: boolean
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  if (scope === "country" || scope === "all") {
    properties.country = COUNTRY_GUIDE_JSON_SCHEMA;
    required.push("country");
  }
  if ((scope === "city" || scope === "all") && includeCity) {
    properties.city = CITY_GUIDE_JSON_SCHEMA;
    required.push("city");
  }
  if (scope === "visa" || scope === "all") {
    properties.visa_assessments = VISA_ASSESSMENTS_JSON_SCHEMA;
    required.push("visa_assessments");
  }

  return {
    type: "object",
    additionalProperties: false,
    required,
    properties,
  };
}
