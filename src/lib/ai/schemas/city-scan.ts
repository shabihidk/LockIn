import { z } from "zod";
import { HttpsUrlSchema, IsoCountrySchema, SourceUrlsSchema } from "./common";

export const InstitutionKindSchema = z.enum([
  "research_university",
  "applied_sciences",
  "branch_campus",
  "college_institute",
]);

export const CityScanCandidateSchema = z.object({
  name: z.string().trim().min(2).max(250),
  aliases: z.array(z.string().trim().min(1).max(120)).max(10).default([]),
  institution_kind: InstitutionKindSchema,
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

export type CityScanCandidate = z.infer<typeof CityScanCandidateSchema>;
export type CityScanResponse = z.infer<typeof CityScanResponseSchema>;

export const CITY_SCAN_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["candidates", "source_urls"],
  properties: {
    candidates: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "name",
          "aliases",
          "institution_kind",
          "website_url",
          "admissions_url",
          "city_name",
          "country_id",
          "source_urls",
        ],
        properties: {
          name: { type: "string" },
          aliases: { type: "array", items: { type: "string" } },
          institution_kind: {
            type: "string",
            enum: [
              "research_university",
              "applied_sciences",
              "branch_campus",
              "college_institute",
            ],
          },
          website_url: { type: ["string", "null"] },
          admissions_url: { type: ["string", "null"] },
          city_name: { type: "string" },
          country_id: { type: "string" },
          source_urls: { type: "array", items: { type: "string" } },
        },
      },
    },
    source_urls: { type: "array", items: { type: "string" } },
  },
};
