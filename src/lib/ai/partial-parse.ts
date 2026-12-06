import { z } from "zod";
import {
  CityScanCandidateSchema,
  CityScanResponseSchema,
  InstitutionKindSchema,
  type CityScanCandidate,
  type CityScanResponse,
} from "./schemas/city-scan";
import {
  FieldProvenanceItemSchema,
  HttpsUrlSchema,
  IsoCountrySchema,
  IsoCurrencySchema,
  PortalTypeSchema,
  SourceUrlsSchema,
  type FieldProvenanceItem,
} from "./schemas/common";
import {
  COUNTRY_GUIDE_KEYS,
  CityGuideObjectSchema,
  CountryGuideObjectSchema,
  RelocationResponseSchema,
  VisaAssessmentObjectSchema,
  type CityGuidePayload,
  type CountryGuidePayload,
  type RelocationScope,
  type VisaAssessmentPayload,
} from "./schemas/relocation";
import {
  DirectLookupObjectSchema,
  DirectLookupResponseSchema,
  type DirectLookupResponse,
} from "./schemas/direct-lookup";
import {
  BestMatchingProgramSchema,
  IntakeSchema,
  ProgramCandidateSchema,
  SharedUniversityIntelObjectSchema,
  UniversityIntelResponseSchema,
  UserAssessmentObjectSchema,
  type ProgramCandidatePayload,
  type UniversityIntelResponse,
  type UserAssessmentPayload,
} from "./schemas/university-intel";

export interface SalvageResult<T> {
  status: "success" | "partial" | "failed";
  data: T | null;
  droppedFields: string[];
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function parseField<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, raw: unknown, path: string, dropped: string[]): T | undefined {
  if (raw === undefined) return undefined;
  const res = schema.safeParse(raw);
  if (res.success) return res.data;
  dropped.push(path);
  return undefined;
}

function salvagePrograms(raw: unknown, dropped: string[]): ProgramCandidatePayload[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    dropped.push("shared.programs");
    return undefined;
  }

  const out: ProgramCandidatePayload[] = [];
  raw.slice(0, 20).forEach((item, idx) => {
    const strict = ProgramCandidateSchema.safeParse(item);
    if (strict.success) {
      out.push(strict.data);
      return;
    }

    if (!isPlainObject(item)) {
      dropped.push(`shared.programs[${idx}]`);
      return;
    }

    const nameRes = ProgramCandidateSchema.shape.name.safeParse(item.name);
    if (!nameRes.success) {
      dropped.push(`shared.programs[${idx}]`);
      return;
    }

    const programUrl =
      item.program_url == null
        ? null
        : (parseField(HttpsUrlSchema, item.program_url, `shared.programs[${idx}].program_url`, dropped) ??
          null);

    out.push({
      name: nameRes.data,
      degree_level:
        parseField(
          ProgramCandidateSchema.shape.degree_level,
          item.degree_level,
          `shared.programs[${idx}].degree_level`,
          dropped
        ) ?? null,
      field_of_study:
        parseField(
          ProgramCandidateSchema.shape.field_of_study,
          item.field_of_study,
          `shared.programs[${idx}].field_of_study`,
          dropped
        ) ?? null,
      language_of_instruction:
        parseField(
          ProgramCandidateSchema.shape.language_of_instruction,
          item.language_of_instruction,
          `shared.programs[${idx}].language_of_instruction`,
          dropped
        ) ?? null,
      duration_months:
        parseField(
          ProgramCandidateSchema.shape.duration_months,
          item.duration_months,
          `shared.programs[${idx}].duration_months`,
          dropped
        ) ?? null,
      program_url: programUrl,
    });
  });

  return out;
}

function salvageAssessmentItem(
  raw: unknown,
  idx: number,
  allowedUserIds: Set<string>,
  dropped: string[]
): Partial<UserAssessmentPayload> & { user_id: string; source_urls: string[] } | null {
  if (!isPlainObject(raw)) {
    dropped.push(`assessments[${idx}]`);
    return null;
  }

  const userIdRes = z.string().uuid().safeParse(raw.user_id);
  if (!userIdRes.success || !allowedUserIds.has(userIdRes.data)) {
    dropped.push(`assessments[${idx}].user_id`);
    return null;
  }

  const validSourceUrls = Array.isArray(raw.source_urls)
    ? raw.source_urls.filter((u) => HttpsUrlSchema.safeParse(u).success).slice(0, 10)
    : [];

  if (validSourceUrls.length === 0) {
    dropped.push(`assessments[${idx}].source_urls`);
    return null;
  }

  const out: Partial<UserAssessmentPayload> & { user_id: string; source_urls: string[] } = {
    user_id: userIdRes.data,
    source_urls: validSourceUrls,
  };

  if (Array.isArray(raw.best_matching_programs)) {
    const matches: UserAssessmentPayload["best_matching_programs"] = [];
    raw.best_matching_programs.slice(0, 6).forEach((m, mIdx) => {
      const mRes = BestMatchingProgramSchema.safeParse(m);
      if (mRes.success) matches.push(mRes.data);
      else dropped.push(`assessments[${idx}].best_matching_programs[${mIdx}]`);
    });
    out.best_matching_programs = matches;
  } else if (raw.best_matching_programs !== undefined) {
    dropped.push(`assessments[${idx}].best_matching_programs`);
  }

  // Atomic tuition pair: amount + currency must both be valid when amount is non-null
  const rawAmt = raw.tuition_annual_amount;
  const rawCcy = raw.tuition_currency;
  if (rawAmt !== undefined || rawCcy !== undefined) {
    const amtRes = UserAssessmentObjectSchema.shape.tuition_annual_amount.safeParse(
      rawAmt ?? null
    );
    const ccyRes = IsoCurrencySchema.nullable().safeParse(rawCcy ?? null);
    if (
      amtRes.success &&
      ccyRes.success &&
      (amtRes.data === null || ccyRes.data !== null)
    ) {
      out.tuition_annual_amount = amtRes.data;
      out.tuition_currency = ccyRes.data;
    } else {
      dropped.push(`assessments[${idx}].tuition`);
    }
  }

  const scalarFields: Array<
    keyof Pick<
      UserAssessmentPayload,
      | "tuition_category"
      | "gpa_requirement"
      | "english_requirement"
      | "nationality_requirement"
      | "credential_evaluation"
      | "eligibility_tag"
      | "eligibility_rationale"
    >
  > = [
    "tuition_category",
    "gpa_requirement",
    "english_requirement",
    "nationality_requirement",
    "credential_evaluation",
    "eligibility_tag",
    "eligibility_rationale",
  ];

  for (const field of scalarFields) {
    const val = parseField(
      UserAssessmentObjectSchema.shape[field],
      raw[field],
      `assessments[${idx}].${field}`,
      dropped
    );
    if (val !== undefined) {
      (out as Record<string, unknown>)[field] = val;
    }
  }

  return out;
}

export interface SalvagedUniversityIntel {
  shared?: Partial<UniversityIntelResponse["shared"]> & { source_urls: string[] };
  assessments: Array<Partial<UserAssessmentPayload> & { user_id: string; source_urls: string[] }>;
}

export function salvageUniversityIntel(
  raw: unknown,
  allowedUserIds: string[]
): SalvageResult<SalvagedUniversityIntel> {
  const allowedSet = new Set(allowedUserIds);
  const dropped: string[] = [];

  const strict = UniversityIntelResponseSchema.safeParse(raw);
  if (strict.success) {
    const validAssessments = strict.data.assessments.filter((a) => {
      if (allowedSet.has(a.user_id)) return true;
      dropped.push("assessments.hallucinated_user_id");
      return false;
    });
    if (dropped.length === 0) {
      return {
        status: "success",
        data: { shared: strict.data.shared, assessments: validAssessments },
        droppedFields: [],
      };
    }
    return {
      status: "partial",
      data: { shared: strict.data.shared, assessments: validAssessments },
      droppedFields: dropped,
    };
  }

  if (!isPlainObject(raw)) {
    return { status: "failed", data: null, droppedFields: ["root"] };
  }

  let sharedOut: SalvagedUniversityIntel["shared"] | undefined;
  if (isPlainObject(raw.shared)) {
    const s = raw.shared;
    const validSharedSources = Array.isArray(s.source_urls)
      ? s.source_urls.filter((u) => HttpsUrlSchema.safeParse(u).success).slice(0, 20)
      : [];

    if (validSharedSources.length === 0) {
      dropped.push("shared.source_urls");
    } else {
      const salvagedShared: NonNullable<SalvagedUniversityIntel["shared"]> = {
        source_urls: validSharedSources,
      };

      const admissionsUrl = parseField(
        SharedUniversityIntelObjectSchema.shape.admissions_url,
        s.admissions_url,
        "shared.admissions_url",
        dropped
      );
      if (admissionsUrl !== undefined) salvagedShared.admissions_url = admissionsUrl;

      const portalType = parseField(
        PortalTypeSchema.nullable(),
        s.portal_type,
        "shared.portal_type",
        dropped
      );
      if (portalType !== undefined) salvagedShared.portal_type = portalType;

      const portalName = parseField(
        SharedUniversityIntelObjectSchema.shape.centralized_portal_name,
        s.centralized_portal_name,
        "shared.centralized_portal_name",
        dropped
      );
      if (portalName !== undefined) salvagedShared.centralized_portal_name = portalName;

      if (s.intakes === null) {
        salvagedShared.intakes = null;
      } else if (Array.isArray(s.intakes)) {
        const intakes: NonNullable<UniversityIntelResponse["shared"]["intakes"]> = [];
        s.intakes.slice(0, 8).forEach((item, idx) => {
          const iRes = IntakeSchema.safeParse(item);
          if (iRes.success) intakes.push(iRes.data);
          else dropped.push(`shared.intakes[${idx}]`);
        });
        salvagedShared.intakes = intakes;
      } else if (s.intakes !== undefined) {
        dropped.push("shared.intakes");
      }

      // Atomic application fee pair
      if (s.application_fee_amount !== undefined || s.application_fee_currency !== undefined) {
        const amtRes = SharedUniversityIntelObjectSchema.shape.application_fee_amount.safeParse(
          s.application_fee_amount ?? null
        );
        const ccyRes = IsoCurrencySchema.nullable().safeParse(
          s.application_fee_currency ?? null
        );
        if (
          amtRes.success &&
          ccyRes.success &&
          (amtRes.data === null || ccyRes.data !== null)
        ) {
          salvagedShared.application_fee_amount = amtRes.data;
          salvagedShared.application_fee_currency = ccyRes.data;
        } else {
          dropped.push("shared.application_fee");
        }
      }

      const programs = salvagePrograms(s.programs, dropped);
      if (programs !== undefined) salvagedShared.programs = programs;

      const meaningfulKeys = Object.keys(salvagedShared).filter((k) => k !== "source_urls");
      if (meaningfulKeys.length > 0) {
        sharedOut = salvagedShared;
      }
    }
  } else if (raw.shared !== undefined) {
    dropped.push("shared");
  }

  const assessmentsOut: SalvagedUniversityIntel["assessments"] = [];
  if (Array.isArray(raw.assessments)) {
    raw.assessments.slice(0, 2).forEach((item, idx) => {
      const salvaged = salvageAssessmentItem(item, idx, allowedSet, dropped);
      if (salvaged) {
        const meaningful = Object.keys(salvaged).filter(
          (k) => k !== "user_id" && k !== "source_urls"
        );
        if (meaningful.length > 0) {
          assessmentsOut.push(salvaged);
        }
      }
    });
  } else if (raw.assessments !== undefined) {
    dropped.push("assessments");
  }

  if (!sharedOut && assessmentsOut.length === 0) {
    return { status: "failed", data: null, droppedFields: dropped };
  }

  return {
    status: dropped.length > 0 ? "partial" : "success",
    data: { shared: sharedOut, assessments: assessmentsOut },
    droppedFields: dropped,
  };
}

export function salvageDirectLookup(raw: unknown): SalvageResult<DirectLookupResponse> {
  const dropped: string[] = [];
  const strict = DirectLookupResponseSchema.safeParse(raw);
  if (strict.success) {
    return { status: "success", data: strict.data, droppedFields: [] };
  }

  if (!isPlainObject(raw)) {
    return { status: "failed", data: null, droppedFields: ["root"] };
  }

  if (raw.found === false) {
    return {
      status: "success",
      data: {
        found: false,
        name: null,
        aliases: [],
        country_id: null,
        city_name: null,
        admin1_name: null,
        website_url: null,
        domains: [],
        admissions_url: null,
        portal_type: null,
        centralized_portal_name: null,
        source_urls: [],
      },
      droppedFields: [],
    };
  }

  const nameRes = DirectLookupObjectSchema.shape.name.safeParse(raw.name);
  const countryRes = IsoCountrySchema.safeParse(raw.country_id);
  const validSources = Array.isArray(raw.source_urls)
    ? raw.source_urls.filter((u) => HttpsUrlSchema.safeParse(u).success).slice(0, 15)
    : [];

  if (!nameRes.success || !nameRes.data || !countryRes.success || validSources.length === 0) {
    return { status: "failed", data: null, droppedFields: ["required_identity_fields"] };
  }

  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.filter((a): a is string => typeof a === "string" && a.trim().length > 0).slice(0, 12)
    : [];
  if (raw.aliases !== undefined && !Array.isArray(raw.aliases)) dropped.push("aliases");

  const domains = Array.isArray(raw.domains)
    ? raw.domains
        .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
        .map((d) => d.trim().toLowerCase().replace(/^www\./, ""))
        .slice(0, 8)
    : [];
  if (raw.domains !== undefined && !Array.isArray(raw.domains)) dropped.push("domains");

  const data: DirectLookupResponse = {
    found: true,
    name: nameRes.data,
    aliases,
    country_id: countryRes.data,
    city_name:
      parseField(DirectLookupObjectSchema.shape.city_name, raw.city_name, "city_name", dropped) ??
      null,
    admin1_name:
      parseField(DirectLookupObjectSchema.shape.admin1_name, raw.admin1_name, "admin1_name", dropped) ??
      null,
    website_url:
      parseField(DirectLookupObjectSchema.shape.website_url, raw.website_url, "website_url", dropped) ??
      null,
    domains,
    admissions_url:
      parseField(
        DirectLookupObjectSchema.shape.admissions_url,
        raw.admissions_url,
        "admissions_url",
        dropped
      ) ?? null,
    portal_type:
      parseField(DirectLookupObjectSchema.shape.portal_type, raw.portal_type, "portal_type", dropped) ??
      null,
    centralized_portal_name:
      parseField(
        DirectLookupObjectSchema.shape.centralized_portal_name,
        raw.centralized_portal_name,
        "centralized_portal_name",
        dropped
      ) ?? null,
    source_urls: validSources,
  };

  // Require valid SourceUrlsSchema check cleanly
  if (!SourceUrlsSchema.safeParse(data.source_urls).success) {
    return { status: "failed", data: null, droppedFields: [...dropped, "source_urls"] };
  }

  return {
    status: dropped.length > 0 ? "partial" : "success",
    data,
    droppedFields: dropped,
  };
}

export function salvageCityScan(raw: unknown): SalvageResult<CityScanResponse> {
  const dropped: string[] = [];
  const strict = CityScanResponseSchema.safeParse(raw);
  if (strict.success) {
    return { status: "success", data: strict.data, droppedFields: [] };
  }

  if (!isPlainObject(raw)) {
    return { status: "failed", data: null, droppedFields: ["root"] };
  }

  const validTopSources = Array.isArray(raw.source_urls)
    ? raw.source_urls.filter((u): u is string => HttpsUrlSchema.safeParse(u).success).slice(0, 20)
    : [];

  if (validTopSources.length === 0) {
    return { status: "failed", data: null, droppedFields: ["source_urls"] };
  }

  if (!Array.isArray(raw.candidates)) {
    return { status: "failed", data: null, droppedFields: ["candidates"] };
  }

  const candidates: CityScanCandidate[] = [];
  raw.candidates.slice(0, 25).forEach((item, idx) => {
    const itemStrict = CityScanCandidateSchema.safeParse(item);
    if (itemStrict.success) {
      candidates.push(itemStrict.data);
      return;
    }

    if (!isPlainObject(item)) {
      dropped.push(`candidates[${idx}]`);
      return;
    }

    const nameRes = CityScanCandidateSchema.shape.name.safeParse(item.name);
    const kindRes = InstitutionKindSchema.safeParse(item.institution_kind);
    const cityRes = CityScanCandidateSchema.shape.city_name.safeParse(item.city_name);
    const countryRes = IsoCountrySchema.safeParse(item.country_id);
    const itemSources = Array.isArray(item.source_urls)
      ? item.source_urls.filter((u): u is string => HttpsUrlSchema.safeParse(u).success).slice(0, 5)
      : [];

    if (
      !nameRes.success ||
      !kindRes.success ||
      !cityRes.success ||
      !countryRes.success ||
      itemSources.length === 0
    ) {
      dropped.push(`candidates[${idx}]`);
      return;
    }

    const aliases = Array.isArray(item.aliases)
      ? item.aliases
          .filter((a): a is string => typeof a === "string" && a.trim().length > 0 && a.trim().length <= 120)
          .map((a) => a.trim())
          .slice(0, 10)
      : [];
    if (item.aliases !== undefined && !Array.isArray(item.aliases)) {
      dropped.push(`candidates[${idx}].aliases`);
    }

    const websiteUrl =
      item.website_url == null
        ? null
        : (parseField(HttpsUrlSchema, item.website_url, `candidates[${idx}].website_url`, dropped) ??
          null);
    const admissionsUrl =
      item.admissions_url == null
        ? null
        : (parseField(
            HttpsUrlSchema,
            item.admissions_url,
            `candidates[${idx}].admissions_url`,
            dropped
          ) ?? null);

    candidates.push({
      name: nameRes.data,
      aliases,
      institution_kind: kindRes.data,
      website_url: websiteUrl,
      admissions_url: admissionsUrl,
      city_name: cityRes.data,
      country_id: countryRes.data,
      source_urls: itemSources,
    });
  });

  if (raw.candidates.length > 0 && candidates.length === 0) {
    return { status: "failed", data: null, droppedFields: dropped };
  }

  return {
    status: dropped.length > 0 ? "partial" : "success",
    data: {
      candidates,
      source_urls: validTopSources,
    },
    droppedFields: dropped,
  };
}

export interface SalvagedRelocation {
  country?: Partial<CountryGuidePayload> & {
    field_provenance: Record<string, FieldProvenanceItem>;
    source_urls: string[];
  };
  city?: Partial<CityGuidePayload> & {
    field_provenance: Record<string, FieldProvenanceItem>;
    source_urls: string[];
  };
  visa_assessments?: Array<
    Partial<VisaAssessmentPayload> & {
      user_id: string;
      field_provenance: Record<string, FieldProvenanceItem>;
      source_urls: string[];
    }
  >;
}

function salvageFieldProvenance(
  rawProv: unknown,
  prefix: string,
  dropped: string[]
): Record<string, FieldProvenanceItem> {
  if (rawProv === undefined) return {};
  if (!isPlainObject(rawProv)) {
    dropped.push(`${prefix}.field_provenance`);
    return {};
  }

  const out: Record<string, FieldProvenanceItem> = {};
  for (const [col, val] of Object.entries(rawProv)) {
    const parsed = FieldProvenanceItemSchema.safeParse(val);
    if (parsed.success) {
      out[col] = parsed.data;
    } else {
      dropped.push(`${prefix}.field_provenance.${col}`);
    }
  }
  return out;
}

function extractValidSources(raw: unknown, max = 20): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const parsed = HttpsUrlSchema.safeParse(item);
    if (parsed.success && !seen.has(parsed.data)) {
      seen.add(parsed.data);
      out.push(parsed.data);
      if (out.length >= max) break;
    }
  }
  return out;
}

function salvageCountryGuide(
  raw: unknown,
  dropped: string[]
): SalvagedRelocation["country"] | undefined {
  if (!isPlainObject(raw)) {
    dropped.push("country");
    return undefined;
  }

  const sourceUrls = extractValidSources(raw.source_urls);
  if (sourceUrls.length === 0) {
    dropped.push("country.source_urls");
    return undefined;
  }

  const fieldProvenance = salvageFieldProvenance(raw.field_provenance, "country", dropped);
  const out: NonNullable<SalvagedRelocation["country"]> = {
    field_provenance: fieldProvenance,
    source_urls: sourceUrls,
  };

  for (const key of COUNTRY_GUIDE_KEYS) {
    const fieldSchema = CountryGuideObjectSchema.shape[key] as z.ZodType<
      string | number | boolean | null
    >;
    const val = parseField(
      fieldSchema,
      raw[key],
      `country.${key}`,
      dropped
    );
    if (val !== undefined) {
      (out as Record<string, unknown>)[key] = val;
    } else {
      delete fieldProvenance[key];
    }
  }

  const meaningful = Object.keys(out).filter(
    (k) => k !== "field_provenance" && k !== "source_urls"
  );
  return meaningful.length > 0 ? out : undefined;
}

const CITY_COST_COLUMNS = [
  "cost_currency",
  "rent_shared_room_monthly",
  "rent_studio_monthly",
  "groceries_monthly",
  "transit_pass_monthly",
  "insurance_monthly",
] as const;

function salvageCityGuide(
  raw: unknown,
  dropped: string[]
): SalvagedRelocation["city"] | undefined {
  if (!isPlainObject(raw)) {
    dropped.push("city");
    return undefined;
  }

  const sourceUrls = extractValidSources(raw.source_urls);
  if (sourceUrls.length === 0) {
    dropped.push("city.source_urls");
    return undefined;
  }

  const fieldProvenance = salvageFieldProvenance(raw.field_provenance, "city", dropped);
  const out: NonNullable<SalvagedRelocation["city"]> = {
    field_provenance: fieldProvenance,
    source_urls: sourceUrls,
  };

  // Atomic city_costs group: cost_currency + 5 monthly cost columns
  const hasAnyCostField = CITY_COST_COLUMNS.some((col) => raw[col] !== undefined);
  if (hasAnyCostField) {
    const ccyRes = CityGuideObjectSchema.shape.cost_currency.safeParse(raw.cost_currency ?? null);
    const sharedRes = CityGuideObjectSchema.shape.rent_shared_room_monthly.safeParse(
      raw.rent_shared_room_monthly ?? null
    );
    const studioRes = CityGuideObjectSchema.shape.rent_studio_monthly.safeParse(
      raw.rent_studio_monthly ?? null
    );
    const groceriesRes = CityGuideObjectSchema.shape.groceries_monthly.safeParse(
      raw.groceries_monthly ?? null
    );
    const transitRes = CityGuideObjectSchema.shape.transit_pass_monthly.safeParse(
      raw.transit_pass_monthly ?? null
    );
    const insuranceRes = CityGuideObjectSchema.shape.insurance_monthly.safeParse(
      raw.insurance_monthly ?? null
    );

    const allParsed =
      ccyRes.success &&
      sharedRes.success &&
      studioRes.success &&
      groceriesRes.success &&
      transitRes.success &&
      insuranceRes.success;

    const currencyConsistent =
      allParsed &&
      (ccyRes.data !== null ||
        (sharedRes.data === null &&
          studioRes.data === null &&
          groceriesRes.data === null &&
          transitRes.data === null &&
          insuranceRes.data === null));

    if (allParsed && currencyConsistent) {
      out.cost_currency = ccyRes.data;
      out.rent_shared_room_monthly = sharedRes.data;
      out.rent_studio_monthly = studioRes.data;
      out.groceries_monthly = groceriesRes.data;
      out.transit_pass_monthly = transitRes.data;
      out.insurance_monthly = insuranceRes.data;
    } else {
      dropped.push("city.city_costs");
      for (const col of CITY_COST_COLUMNS) {
        delete fieldProvenance[col];
      }
    }
  }

  const textKeys = [
    "local_language_for_jobs",
    "graduate_job_market",
    "safety_summary",
    "climate_summary",
  ] as const;

  for (const key of textKeys) {
    const val = parseField(
      CityGuideObjectSchema.shape[key],
      raw[key],
      `city.${key}`,
      dropped
    );
    if (val !== undefined) {
      out[key] = val;
    } else {
      delete fieldProvenance[key];
    }
  }

  const meaningful = Object.keys(out).filter(
    (k) => k !== "field_provenance" && k !== "source_urls"
  );
  return meaningful.length > 0 ? out : undefined;
}

function salvageVisaItem(
  raw: unknown,
  idx: number,
  allowedUserIds: Set<string>,
  dropped: string[]
): NonNullable<SalvagedRelocation["visa_assessments"]>[number] | null {
  if (!isPlainObject(raw)) {
    dropped.push(`visa_assessments[${idx}]`);
    return null;
  }

  const userIdRes = z.string().uuid().safeParse(raw.user_id);
  if (!userIdRes.success || !allowedUserIds.has(userIdRes.data)) {
    dropped.push(`visa_assessments[${idx}].user_id`);
    return null;
  }

  const sourceUrls = extractValidSources(raw.source_urls);
  if (sourceUrls.length === 0) {
    dropped.push(`visa_assessments[${idx}].source_urls`);
    return null;
  }

  const fieldProvenance = salvageFieldProvenance(
    raw.field_provenance,
    `visa_assessments[${idx}]`,
    dropped
  );

  const out: NonNullable<SalvagedRelocation["visa_assessments"]>[number] = {
    user_id: userIdRes.data,
    field_provenance: fieldProvenance,
    source_urls: sourceUrls,
  };

  // Atomic Group 1: financial_proof
  if (raw.financial_proof_amount !== undefined || raw.financial_proof_currency !== undefined) {
    const amtRes = VisaAssessmentObjectSchema.shape.financial_proof_amount.safeParse(
      raw.financial_proof_amount ?? null
    );
    const ccyRes = IsoCurrencySchema.nullable().safeParse(raw.financial_proof_currency ?? null);
    if (
      amtRes.success &&
      ccyRes.success &&
      (amtRes.data === null || ccyRes.data !== null)
    ) {
      out.financial_proof_amount = amtRes.data;
      out.financial_proof_currency = ccyRes.data;
    } else {
      dropped.push(`visa_assessments[${idx}].financial_proof`);
      delete fieldProvenance.financial_proof_amount;
      delete fieldProvenance.financial_proof_currency;
    }
  }

  // Atomic Group 2: visa_fee
  if (raw.visa_fee_amount !== undefined || raw.visa_fee_currency !== undefined) {
    const amtRes = VisaAssessmentObjectSchema.shape.visa_fee_amount.safeParse(
      raw.visa_fee_amount ?? null
    );
    const ccyRes = IsoCurrencySchema.nullable().safeParse(raw.visa_fee_currency ?? null);
    if (
      amtRes.success &&
      ccyRes.success &&
      (amtRes.data === null || ccyRes.data !== null)
    ) {
      out.visa_fee_amount = amtRes.data;
      out.visa_fee_currency = ccyRes.data;
    } else {
      dropped.push(`visa_assessments[${idx}].visa_fee`);
      delete fieldProvenance.visa_fee_amount;
      delete fieldProvenance.visa_fee_currency;
    }
  }

  // Atomic Group 3: processing_days
  if (raw.processing_days_min !== undefined || raw.processing_days_max !== undefined) {
    const minRes = VisaAssessmentObjectSchema.shape.processing_days_min.safeParse(
      raw.processing_days_min ?? null
    );
    const maxRes = VisaAssessmentObjectSchema.shape.processing_days_max.safeParse(
      raw.processing_days_max ?? null
    );
    if (
      minRes.success &&
      maxRes.success &&
      (minRes.data === null || maxRes.data === null || minRes.data <= maxRes.data)
    ) {
      out.processing_days_min = minRes.data;
      out.processing_days_max = maxRes.data;
    } else {
      dropped.push(`visa_assessments[${idx}].processing_days`);
      delete fieldProvenance.processing_days_min;
      delete fieldProvenance.processing_days_max;
    }
  }

  // required_documents array item-by-item
  if (Array.isArray(raw.required_documents)) {
    const docs: string[] = [];
    raw.required_documents.slice(0, 25).forEach((d, dIdx) => {
      const docRes = z.string().trim().min(1).max(160).safeParse(d);
      if (docRes.success) docs.push(docRes.data);
      else dropped.push(`visa_assessments[${idx}].required_documents[${dIdx}]`);
    });
    out.required_documents = docs;
  } else if (raw.required_documents !== undefined) {
    dropped.push(`visa_assessments[${idx}].required_documents`);
    delete fieldProvenance.required_documents;
  }

  const scalarKeys = [
    "student_visa_name",
    "visa_rules_summary",
    "financial_proof_period",
    "financial_proof_method",
    "scholarship_eligibility",
  ] as const;

  for (const key of scalarKeys) {
    const val = parseField(
      VisaAssessmentObjectSchema.shape[key],
      raw[key],
      `visa_assessments[${idx}].${key}`,
      dropped
    );
    if (val !== undefined) {
      out[key] = val;
    } else {
      delete fieldProvenance[key];
    }
  }

  const meaningful = Object.keys(out).filter(
    (k) => k !== "user_id" && k !== "field_provenance" && k !== "source_urls"
  );
  return meaningful.length > 0 ? out : null;
}

export function salvageRelocation(
  raw: unknown,
  allowedUserIds: string[],
  scope: RelocationScope,
  includeCity = true
): SalvageResult<SalvagedRelocation> {
  const allowedSet = new Set(allowedUserIds);
  const dropped: string[] = [];
  const wantsCountry = scope === "country" || scope === "all";
  const wantsCity = (scope === "city" || scope === "all") && includeCity;
  const wantsVisa = scope === "visa" || scope === "all";

  const strict = RelocationResponseSchema.safeParse(raw);
  if (strict.success) {
    const data: SalvagedRelocation = {};
    if (wantsCountry && strict.data.country) {
      data.country = strict.data.country;
    }
    if (wantsCity && strict.data.city) {
      data.city = strict.data.city;
    }
    if (wantsVisa && strict.data.visa_assessments) {
      const filtered = strict.data.visa_assessments.filter((v) => {
        if (allowedSet.has(v.user_id)) return true;
        dropped.push("visa_assessments.hallucinated_user_id");
        return false;
      });
      if (filtered.length > 0) {
        data.visa_assessments = filtered;
      }
    }

    const hasAny =
      Boolean(data.country) ||
      Boolean(data.city) ||
      Boolean(data.visa_assessments && data.visa_assessments.length > 0);

    if (hasAny) {
      return {
        status: dropped.length > 0 ? "partial" : "success",
        data,
        droppedFields: dropped,
      };
    }
    return { status: "failed", data: null, droppedFields: dropped };
  }

  if (!isPlainObject(raw)) {
    return { status: "failed", data: null, droppedFields: ["root"] };
  }

  const out: SalvagedRelocation = {};

  if (wantsCountry && raw.country !== undefined) {
    const salvagedCountry = salvageCountryGuide(raw.country, dropped);
    if (salvagedCountry) out.country = salvagedCountry;
  }

  if (wantsCity && raw.city !== undefined) {
    const salvagedCity = salvageCityGuide(raw.city, dropped);
    if (salvagedCity) out.city = salvagedCity;
  }

  if (wantsVisa && raw.visa_assessments !== undefined) {
    if (Array.isArray(raw.visa_assessments)) {
      const salvagedVisas: NonNullable<SalvagedRelocation["visa_assessments"]> = [];
      raw.visa_assessments.slice(0, 2).forEach((item, idx) => {
        const salvaged = salvageVisaItem(item, idx, allowedSet, dropped);
        if (salvaged) salvagedVisas.push(salvaged);
      });
      if (salvagedVisas.length > 0) {
        out.visa_assessments = salvagedVisas;
      }
    } else {
      dropped.push("visa_assessments");
    }
  }

  const hasAny =
    Boolean(out.country) ||
    Boolean(out.city) ||
    Boolean(out.visa_assessments && out.visa_assessments.length > 0);

  if (!hasAny) {
    return { status: "failed", data: null, droppedFields: dropped };
  }

  return {
    status: dropped.length > 0 ? "partial" : "success",
    data: out,
    droppedFields: dropped,
  };
}
