"use server";

import { FIELD_GROUPS_BY_TABLE } from "@/lib/ai/verified-merge";
import type { Database, Json, LinkStatus } from "@/lib/db/types";
import { validateAdmissionsUrl } from "@/lib/url/validator";
import {
  AddCustomProgramSchema,
  CreateManualUniversitySchema,
  IsoCountrySchema,
  SetUniversityCitySchema,
  UpdateManualFieldSchema,
  extractDomain,
  normalizeText,
  type ActionResult,
} from "@/lib/validation/common";
import { getAuthedContext, resolveOrCreateCity, safeRevalidate } from "./_shared";
import { z } from "zod";

type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];
type CityRow = Database["public"]["Tables"]["cities"]["Row"];

export interface UniversitySearchResult {
  id: string;
  name: string;
  aliases: string[];
  country_id: string;
  country_name: string | null;
  city_id: string | null;
  city_name: string | null;
  website_url: string | null;
  image_url: string | null;
  source: UniversityRow["source"];
  shortlist_item_id: string | null;
}

const SearchUniversitiesSchema = z
  .object({
    query: z.string().trim().max(120).optional(),
    countryId: IsoCountrySchema.optional(),
    cityId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(50).optional(),
  })
  .strict();

export async function searchUniversities(
  rawInput: unknown
): Promise<ActionResult<UniversitySearchResult[]>> {
  const parsed = SearchUniversitiesSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid search query.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { query, countryId, cityId, limit = 30 } = parsed.data;
  let dbQuery = ctx.supabase
    .from("universities")
    .select(
      "id, name, aliases, country_id, city_id, website_url, image_url, source, countries(name), cities(name), shortlist_items(id)"
    )
    .order("name", { ascending: true })
    .limit(limit);

  if (countryId) dbQuery = dbQuery.eq("country_id", countryId);
  if (cityId) dbQuery = dbQuery.eq("city_id", cityId);

  const normalized = normalizeText(query);
  if (normalized) {
    const tokens = normalized.split(" ").filter(Boolean).slice(0, 5);
    const nameMatchClause =
      tokens.length === 1
        ? `search_doc.ilike.%${tokens[0]}%`
        : `and(${tokens.map((t) => `search_doc.ilike.%${t}%`).join(",")})`;

    let cityMatchQuery = ctx.supabase
      .from("cities")
      .select("id")
      .ilike("search_doc", `%${normalized}%`)
      .limit(25);
    if (countryId) cityMatchQuery = cityMatchQuery.eq("country_id", countryId);

    const [{ data: matchedCities }, { data: matchedCountries }] = await Promise.all([
      cityMatchQuery,
      ctx.supabase
        .from("countries")
        .select("id")
        .ilike("search_doc", `%${normalized}%`)
        .limit(20),
    ]);

    const orClauses = [nameMatchClause];
    const cityIds = (matchedCities ?? []).map((c) => c.id);
    if (cityIds.length > 0 && !cityId) {
      orClauses.push(`city_id.in.(${cityIds.join(",")})`);
    }
    const countryIds = (matchedCountries ?? []).map((c) => c.id);
    if (countryIds.length > 0 && !countryId) {
      orClauses.push(`country_id.in.(${countryIds.join(",")})`);
    }

    dbQuery = dbQuery.or(orClauses.join(","));
  }

  const { data, error } = await dbQuery;
  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }

  const rows: UniversitySearchResult[] = (data ?? []).map((row) => {
    const raw = row as unknown as {
      id: string;
      name: string;
      aliases: string[];
      country_id: string;
      city_id: string | null;
      website_url: string | null;
      image_url: string | null;
      source: UniversityRow["source"];
      countries: { name: string } | null;
      cities: { name: string } | null;
      shortlist_items: Array<{ id: string }> | { id: string } | null;
    };
    const shortlist = Array.isArray(raw.shortlist_items)
      ? raw.shortlist_items[0]?.id ?? null
      : raw.shortlist_items?.id ?? null;

    return {
      id: raw.id,
      name: raw.name,
      aliases: raw.aliases,
      country_id: raw.country_id,
      country_name: raw.countries?.name ?? null,
      city_id: raw.city_id,
      city_name: raw.cities?.name ?? null,
      website_url: raw.website_url,
      image_url: raw.image_url ?? null,
      source: raw.source,
      shortlist_item_id: shortlist,
    };
  });

  return { ok: true, data: rows };
}

export async function searchCities(
  countryId: string,
  query?: string
): Promise<ActionResult<CityRow[]>> {
  const parsedCountry = IsoCountrySchema.safeParse(countryId);
  if (!parsedCountry.success) {
    return { ok: false, code: "VALIDATION_ERROR", message: "Invalid country code." };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  let dbQuery = ctx.supabase
    .from("cities")
    .select("*")
    .eq("country_id", parsedCountry.data)
    .order("name", { ascending: true })
    .limit(30);

  const normalized = normalizeText(query);
  if (normalized) {
    dbQuery = dbQuery.ilike("search_doc", `%${normalized}%`);
  }

  const { data, error } = await dbQuery;
  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }

  return { ok: true, data: data ?? [] };
}

export async function createManualUniversity(
  rawInput: unknown
): Promise<ActionResult<UniversityRow>> {
  const parsed = CreateManualUniversitySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid university details.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { name, countryId, cityId, newCityName, websiteUrl } = parsed.data;
  const resolvedCity = await resolveOrCreateCity(
    ctx.supabase,
    ctx.user.id,
    countryId,
    cityId,
    newCityName
  );
  if (!resolvedCity.ok) return resolvedCity;

  const domain = extractDomain(websiteUrl);
  const { data, error } = await ctx.supabase
    .from("universities")
    .insert({
      name,
      country_id: countryId,
      city_id: resolvedCity.data,
      website_url: websiteUrl ?? null,
      domains: domain ? [domain] : [],
      source: "manual",
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return {
        ok: false,
        code: "CONFLICT",
        message: "A university with this name already exists in that city.",
      };
    }
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not create university.",
    };
  }

  safeRevalidate("/discover");
  return { ok: true, data };
}

export async function setUniversityCity(
  rawInput: unknown
): Promise<ActionResult<UniversityRow>> {
  const parsed = SetUniversityCitySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid city selection.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { universityId, cityId, newCityName } = parsed.data;
  const { data: uni, error: uniError } = await ctx.supabase
    .from("universities")
    .select("id, country_id")
    .eq("id", universityId)
    .maybeSingle();

  if (uniError || !uni) {
    return { ok: false, code: "NOT_FOUND", message: "University not found." };
  }

  const resolvedCity = await resolveOrCreateCity(
    ctx.supabase,
    ctx.user.id,
    uni.country_id,
    cityId,
    newCityName
  );
  if (!resolvedCity.ok) return resolvedCity;

  const { data: updated, error: updateError } = await ctx.supabase
    .from("universities")
    .update({ city_id: resolvedCity.data })
    .eq("id", universityId)
    .select("*")
    .single();

  if (updateError || !updated) {
    if (updateError?.code === "23505") {
      return {
        ok: false,
        code: "CONFLICT",
        message: "Another university with the same name already exists in that city.",
      };
    }
    return {
      ok: false,
      code: "INTERNAL",
      message: updateError?.message ?? "Failed to update university city.",
    };
  }

  safeRevalidate(`/universities/${universityId}`);
  safeRevalidate("/discover");
  safeRevalidate("/city-plans");
  return { ok: true, data: updated };
}

export async function addCustomProgram(
  rawInput: unknown
): Promise<ActionResult<ProgramRow>> {
  const parsed = AddCustomProgramSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid program details.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("university_programs")
    .insert({
      university_id: v.universityId,
      name: v.name,
      degree_level: v.degreeLevel ?? null,
      field_of_study: v.fieldOfStudy ?? null,
      language_of_instruction: v.languageOfInstruction ?? null,
      duration_months: v.durationMonths ?? null,
      program_url: v.programUrl ?? null,
      is_custom: true,
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return {
        ok: false,
        code: "CONFLICT",
        message: "This degree program already exists for this university.",
      };
    }
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not add custom program.",
    };
  }

  safeRevalidate(`/universities/${v.universityId}`);
  return { ok: true, data };
}

const ALLOWED_MANUAL_COLUMNS: Record<
  z.infer<typeof UpdateManualFieldSchema>["table"],
  { idCol: string; cols: Set<string> }
> = {
  universities: {
    idCol: "id",
    cols: new Set([
      "name",
      "website_url",
      "admissions_url",
      "portal_type",
      "centralized_portal_name",
      "intakes",
      "application_fee_amount",
      "application_fee_currency",
    ]),
  },
  university_programs: {
    idCol: "id",
    cols: new Set([
      "name",
      "degree_level",
      "field_of_study",
      "language_of_instruction",
      "duration_months",
      "program_url",
    ]),
  },
  university_profile_assessments: {
    idCol: "id",
    cols: new Set([
      "tuition_category",
      "tuition_annual_amount",
      "tuition_currency",
      "gpa_requirement",
      "english_requirement",
      "nationality_requirement",
      "credential_evaluation",
      "eligibility_tag",
      "eligibility_rationale",
    ]),
  },
  country_relocation_guides: {
    idCol: "country_id",
    cols: new Set([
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
    ]),
  },
  city_relocation_guides: {
    idCol: "city_id",
    cols: new Set([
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
    ]),
  },
  country_visa_assessments: {
    idCol: "id",
    cols: new Set([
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
    ]),
  },
};

export async function updateManualField(
  rawInput: unknown
): Promise<ActionResult<{ id: string }>> {
  const parsed = UpdateManualFieldSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid field update.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { table, recordId, fields, lockVerified = true } = parsed.data;
  const spec = ALLOWED_MANUAL_COLUMNS[table];

  const sanitizedFields: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(fields)) {
    if (!spec.cols.has(k)) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: `Field '${k}' is not editable on ${table}.`,
      };
    }
    sanitizedFields[k] = val === "" ? null : val;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableClient = ctx.supabase.from(table as any);
  const { data: existing, error: fetchError } = await tableClient
    .select("verified_fields, pending_ai_update")
    .eq(spec.idCol, recordId)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, code: "INTERNAL", message: fetchError.message };
  }

  const canUpsertMissingGuide =
    !existing &&
    (table === "country_relocation_guides" || table === "city_relocation_guides");

  if (!existing && !canUpsertMissingGuide) {
    return { ok: false, code: "NOT_FOUND", message: "Record not found." };
  }

  const rowMeta = (existing as unknown as {
    verified_fields: Record<string, Json> | null;
    pending_ai_update: {
      fetched_at?: string;
      source_urls?: string[];
      fields?: Record<string, unknown>;
    } | null;
  } | null) ?? { verified_fields: {}, pending_ai_update: null };

  const groups = FIELD_GROUPS_BY_TABLE[table] ?? [];
  const editedKeys = Object.keys(sanitizedFields);

  const nextVerified: Record<string, Json> = { ...(rowMeta.verified_fields ?? {}) };
  if (lockVerified) {
    const stamp = { by: ctx.user.id, at: new Date().toISOString() };
    for (const key of editedKeys) {
      const matchedGroup = groups.find((g) => g.columns.includes(key));
      const colsToLock = matchedGroup ? matchedGroup.columns : [key];
      for (const col of colsToLock) {
        nextVerified[col] = stamp;
      }
    }
  }

  let nextPending = rowMeta.pending_ai_update;
  if (nextPending?.fields) {
    const remaining = { ...nextPending.fields };
    for (const key of editedKeys) {
      delete remaining[key];
      const matchedGroup = groups.find((g) => g.columns.includes(key));
      if (matchedGroup) {
        delete remaining[matchedGroup.key];
      }
    }
    nextPending =
      Object.keys(remaining).length > 0
        ? { ...nextPending, fields: remaining }
        : null;
  }

  const { error: writeError } = canUpsertMissingGuide
    ? await tableClient.insert({
        [spec.idCol]: recordId,
        ...sanitizedFields,
        verified_fields: nextVerified,
      })
    : await tableClient
        .update({
          ...sanitizedFields,
          verified_fields: nextVerified,
          pending_ai_update: nextPending,
        })
        .eq(spec.idCol, recordId);

  if (writeError) {
    return { ok: false, code: "INTERNAL", message: writeError.message };
  }

  if (table === "universities") {
    safeRevalidate(`/universities/${recordId}`);
  }
  safeRevalidate("/city-plans");
  safeRevalidate("/compare");
  return { ok: true, data: { id: recordId } };
}

const RevalidateUrlSchema = z
  .object({
    table: z.enum(["universities", "university_programs", "user_applications"]),
    recordId: z.string().uuid(),
    column: z.enum(["admissions_url", "program_url", "portal_url"]),
  })
  .strict();

export async function revalidateUrl(
  rawInput: unknown
): Promise<ActionResult<{ status: LinkStatus; finalUrl: string | null }>> {
  const parsed = RevalidateUrlSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid URL revalidation request.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { table, recordId, column } = parsed.data;
  const nowIso = new Date().toISOString();

  if (table === "universities" && column === "admissions_url") {
    const { data: uni, error } = await ctx.supabase
      .from("universities")
      .select("id, admissions_url, domains, website_url")
      .eq("id", recordId)
      .maybeSingle();

    if (error || !uni) {
      return { ok: false, code: "NOT_FOUND", message: "University not found." };
    }

    const domainSet = new Set(uni.domains);
    const webHost = extractDomain(uni.website_url);
    if (webHost) domainSet.add(webHost);

    const check = await validateAdmissionsUrl(uni.admissions_url, Array.from(domainSet));
    await ctx.supabase
      .from("universities")
      .update({
        admissions_url_status: check.status,
        admissions_url_checked_at: nowIso,
      })
      .eq("id", uni.id);

    safeRevalidate(`/universities/${uni.id}`);
    return { ok: true, data: { status: check.status, finalUrl: check.finalUrl } };
  }

  if (table === "university_programs" && column === "program_url") {
    const { data: prog, error } = await ctx.supabase
      .from("university_programs")
      .select("id, university_id, program_url, universities(domains, website_url)")
      .eq("id", recordId)
      .maybeSingle();

    if (error || !prog) {
      return { ok: false, code: "NOT_FOUND", message: "Program not found." };
    }

    const uniRel = prog.universities as unknown as {
      domains?: string[];
      website_url?: string | null;
    } | null;
    const domainSet = new Set(uniRel?.domains ?? []);
    const webHost = extractDomain(uniRel?.website_url);
    if (webHost) domainSet.add(webHost);

    const check = await validateAdmissionsUrl(prog.program_url, Array.from(domainSet));
    await ctx.supabase
      .from("university_programs")
      .update({ program_url_status: check.status })
      .eq("id", prog.id);

    safeRevalidate(`/universities/${prog.university_id}`);
    return { ok: true, data: { status: check.status, finalUrl: check.finalUrl } };
  }

  if (table === "user_applications" && (column === "program_url" || column === "portal_url")) {
    const { data: app, error } = await ctx.supabase
      .from("user_applications")
      .select("id, user_id, program_url, portal_url, shortlist_items(universities(domains, website_url))")
      .eq("id", recordId)
      .eq("user_id", ctx.user.id)
      .maybeSingle();

    if (error || !app) {
      return { ok: false, code: "NOT_FOUND", message: "Application track not found." };
    }

    const slRel = app.shortlist_items as unknown as {
      universities?: { domains?: string[]; website_url?: string | null } | null;
    } | null;
    const domainSet = new Set(slRel?.universities?.domains ?? []);
    const webHost = extractDomain(slRel?.universities?.website_url);
    if (webHost) domainSet.add(webHost);

    const targetUrl = column === "program_url" ? app.program_url : app.portal_url;
    const check = await validateAdmissionsUrl(targetUrl, Array.from(domainSet));
    const statusUpdate =
      column === "program_url"
        ? { program_url_status: check.status }
        : { portal_url_status: check.status };

    await ctx.supabase
      .from("user_applications")
      .update(statusUpdate)
      .eq("id", app.id)
      .eq("user_id", ctx.user.id);

    safeRevalidate("/my-applications");
    safeRevalidate("/city-plans");
    return { ok: true, data: { status: check.status, finalUrl: check.finalUrl } };
  }

  return {
    ok: false,
    code: "VALIDATION_ERROR",
    message: `Column '${column}' is not valid for URL revalidation on ${table}.`,
  };
}

const ResolveCityForScanSchema = z
  .object({
    query: z.string().trim().min(2).max(120),
    countryId: IsoCountrySchema.optional(),
  })
  .strict();

export interface ScannableCityOption {
  id: string;
  name: string;
  country_id: string;
  admin1_name: string | null;
}

export async function resolveCityForScan(
  rawInput: unknown
): Promise<ActionResult<ScannableCityOption[]>> {
  const parsed = ResolveCityForScanSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid city lookup query.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const normalized = normalizeText(parsed.data.query);
  if (!normalized) {
    return { ok: true, data: [] };
  }

  let dbQuery = ctx.supabase
    .from("cities")
    .select("id, name, country_id, admin1_name")
    .ilike("search_doc", `%${normalized}%`)
    .order("name", { ascending: true })
    .limit(5);

  if (parsed.data.countryId) {
    dbQuery = dbQuery.eq("country_id", parsed.data.countryId);
  }

  const { data, error } = await dbQuery;
  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }

  return { ok: true, data: data ?? [] };
}
