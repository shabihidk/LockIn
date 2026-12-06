import { z } from "zod";
import {
  DegreeLevelSchema,
  EligibilityTagSchema,
  HttpsUrlSchema,
  IsoCurrencySchema,
  IsoDateSchema,
  PortalTypeSchema,
  SourceUrlsSchema,
  TuitionCategorySchema,
} from "./common";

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

export const UserAssessmentObjectSchema = z.object({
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
});

export const UserAssessmentPayloadSchema = UserAssessmentObjectSchema.refine(
  (a) => a.tuition_annual_amount === null || a.tuition_currency !== null,
  "tuition_currency required when tuition_annual_amount is set"
);

export const SharedUniversityIntelObjectSchema = z.object({
  admissions_url: HttpsUrlSchema.nullable(),
  portal_type: PortalTypeSchema.nullable(),
  centralized_portal_name: z.string().trim().max(80).nullable(),
  intakes: z.array(IntakeSchema).max(8).nullable(),
  application_fee_amount: z.number().nonnegative().max(100_000).nullable(),
  application_fee_currency: IsoCurrencySchema.nullable(),
  programs: z.array(ProgramCandidateSchema).max(20),
  source_urls: SourceUrlsSchema,
});

export const UniversityIntelResponseSchema = z.object({
  shared: SharedUniversityIntelObjectSchema.refine(
    (s) => s.application_fee_amount === null || s.application_fee_currency !== null,
    "application_fee_currency required when application_fee_amount is set"
  ),
  assessments: z.array(UserAssessmentPayloadSchema).min(1).max(2),
});

export type IntakePayload = z.infer<typeof IntakeSchema>;
export type ProgramCandidatePayload = z.infer<typeof ProgramCandidateSchema>;
export type UserAssessmentPayload = z.infer<typeof UserAssessmentPayloadSchema>;
export type UniversityIntelResponse = z.infer<typeof UniversityIntelResponseSchema>;

export const UNIVERSITY_INTEL_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["shared", "assessments"],
  properties: {
    shared: {
      type: "object",
      additionalProperties: false,
      required: [
        "admissions_url",
        "portal_type",
        "centralized_portal_name",
        "intakes",
        "application_fee_amount",
        "application_fee_currency",
        "programs",
        "source_urls",
      ],
      properties: {
        admissions_url: { type: ["string", "null"] },
        portal_type: {
          type: ["string", "null"],
          enum: ["direct_portal", "centralized_system", "email_other", null],
        },
        centralized_portal_name: { type: ["string", "null"] },
        intakes: {
          type: ["array", "null"],
          items: {
            type: "object",
            additionalProperties: false,
            required: ["label", "start_month", "open_date", "close_date", "notes"],
            properties: {
              label: { type: "string" },
              start_month: { type: ["integer", "null"] },
              open_date: { type: ["string", "null"] },
              close_date: { type: ["string", "null"] },
              notes: { type: ["string", "null"] },
            },
          },
        },
        application_fee_amount: { type: ["number", "null"] },
        application_fee_currency: { type: ["string", "null"] },
        programs: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: [
              "name",
              "degree_level",
              "field_of_study",
              "language_of_instruction",
              "duration_months",
              "program_url",
            ],
            properties: {
              name: { type: "string" },
              degree_level: {
                type: ["string", "null"],
                enum: [
                  "foundation",
                  "diploma",
                  "certificate",
                  "bachelor",
                  "master",
                  "phd",
                  "other",
                  null,
                ],
              },
              field_of_study: { type: ["string", "null"] },
              language_of_instruction: { type: ["string", "null"] },
              duration_months: { type: ["integer", "null"] },
              program_url: { type: ["string", "null"] },
            },
          },
        },
        source_urls: { type: "array", items: { type: "string" } },
      },
    },
    assessments: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "user_id",
          "best_matching_programs",
          "tuition_category",
          "tuition_annual_amount",
          "tuition_currency",
          "gpa_requirement",
          "english_requirement",
          "nationality_requirement",
          "credential_evaluation",
          "eligibility_tag",
          "eligibility_rationale",
          "source_urls",
        ],
        properties: {
          user_id: { type: "string" },
          best_matching_programs: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "degree_level", "fit_note"],
              properties: {
                name: { type: "string" },
                degree_level: {
                  type: ["string", "null"],
                  enum: [
                    "foundation",
                    "diploma",
                    "certificate",
                    "bachelor",
                    "master",
                    "phd",
                    "other",
                    null,
                  ],
                },
                fit_note: { type: "string" },
              },
            },
          },
          tuition_category: {
            type: ["string", "null"],
            enum: ["domestic", "eu_eea", "international", "unknown", null],
          },
          tuition_annual_amount: { type: ["number", "null"] },
          tuition_currency: { type: ["string", "null"] },
          gpa_requirement: { type: ["string", "null"] },
          english_requirement: { type: ["string", "null"] },
          nationality_requirement: { type: ["string", "null"] },
          credential_evaluation: { type: ["string", "null"] },
          eligibility_tag: {
            type: ["string", "null"],
            enum: ["likely_eligible", "borderline", "verify_manually", null],
          },
          eligibility_rationale: { type: ["string", "null"] },
          source_urls: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};
