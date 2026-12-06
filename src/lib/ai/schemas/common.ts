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
  "foundation",
  "diploma",
  "certificate",
  "bachelor",
  "master",
  "phd",
  "other",
]);

export const PortalTypeSchema = z.enum([
  "direct_portal",
  "centralized_system",
  "email_other",
]);

export const TuitionCategorySchema = z.enum([
  "domestic",
  "eu_eea",
  "international",
  "unknown",
]);

export const EligibilityTagSchema = z.enum([
  "likely_eligible",
  "borderline",
  "verify_manually",
]);

export const FieldProvenanceItemSchema = z.object({
  basis: z.enum(["official_rule", "estimate"]),
  source_urls: z.array(HttpsUrlSchema).min(1).max(5),
  source_date: IsoDateSchema.nullable(),
});
export type FieldProvenanceItem = z.infer<typeof FieldProvenanceItemSchema>;
