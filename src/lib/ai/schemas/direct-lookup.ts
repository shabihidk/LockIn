import { z } from "zod";
import { HttpsUrlSchema, IsoCountrySchema, PortalTypeSchema } from "./common";

export const DirectLookupObjectSchema = z.object({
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
});

export const DirectLookupResponseSchema = DirectLookupObjectSchema.refine(
  (d) => !d.found || (d.name !== null && d.country_id !== null && d.source_urls.length > 0),
  {
    message: "Found institution must include name, country_id, and at least one source_url",
  }
);

export type DirectLookupResponse = z.infer<typeof DirectLookupResponseSchema>;

export const DIRECT_LOOKUP_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: [
    "found",
    "name",
    "aliases",
    "country_id",
    "city_name",
    "admin1_name",
    "website_url",
    "domains",
    "admissions_url",
    "portal_type",
    "centralized_portal_name",
    "source_urls",
  ],
  properties: {
    found: { type: "boolean" },
    name: { type: ["string", "null"] },
    aliases: { type: "array", items: { type: "string" } },
    country_id: { type: ["string", "null"] },
    city_name: { type: ["string", "null"] },
    admin1_name: { type: ["string", "null"] },
    website_url: { type: ["string", "null"] },
    domains: { type: "array", items: { type: "string" } },
    admissions_url: { type: ["string", "null"] },
    portal_type: {
      type: ["string", "null"],
      enum: ["direct_portal", "centralized_system", "email_other", null],
    },
    centralized_portal_name: { type: ["string", "null"] },
    source_urls: { type: "array", items: { type: "string" } },
  },
};
