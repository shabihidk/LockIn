import { z } from "zod";
import {
  HttpsUrlSchema,
  IsoCountrySchema,
  IsoCurrencySchema,
  PortalTypeSchema,
  SourceUrlsSchema,
} from "./schemas/common";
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

function parseField<T>(schema: z.ZodType<T>, raw: unknown, path: string, dropped: string[]): T | undefined {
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
