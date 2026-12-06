import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { generateGroundedJson } from "@/lib/ai/gemini";
import { salvageCityScan } from "@/lib/ai/partial-parse";
import {
  CITY_SCAN_SYSTEM_INSTRUCTION,
  buildCityScanPrompt,
} from "@/lib/ai/prompts";
import { AiJobError, runGroundedAiJob } from "@/lib/ai/runner";
import { CITY_SCAN_RESPONSE_JSON_SCHEMA } from "@/lib/ai/schemas/city-scan";
import { buildCityScanQueries } from "@/lib/ai/web-search";
import { requireAllowedUser } from "@/lib/supabase/server";
import { validateAdmissionsUrl } from "@/lib/url/validator";
import { extractDomain, normalizeText } from "@/lib/validation/common";

export const maxDuration = 60;

const CityScanRequestSchema = z
  .object({
    cityId: z.string().uuid(),
    force: z.boolean().optional(),
  })
  .strict();

const GENERIC_WEB_HOSTS = new Set([
  "wordpress.com",
  "blogspot.com",
  "sites.google.com",
  "wixsite.com",
  "weebly.com",
]);

export async function POST(request: NextRequest) {
  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "VALIDATION_ERROR", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsedBody = CityScanRequestSchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsedBody.error.issues[0]?.message ?? "Invalid city scan request.",
      },
      { status: 400 }
    );
  }

  const authCheck = await requireAllowedUser();
  if (!authCheck.ok) {
    return NextResponse.json(
      { ok: false, code: authCheck.code, message: "Unauthorized." },
      { status: authCheck.code === "UNAUTHENTICATED" ? 401 : 403 }
    );
  }

  const { cityId, force } = parsedBody.data;
  const { data: city, error: cityErr } = await authCheck.supabase
    .from("cities")
    .select("id, name, admin1_name, country_id")
    .eq("id", cityId)
    .maybeSingle();

  if (cityErr || !city) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "City not found." },
      { status: 404 }
    );
  }

  const [{ data: country }, { data: lastScanLog }] = await Promise.all([
    authCheck.supabase
      .from("countries")
      .select("name")
      .eq("id", city.country_id)
      .maybeSingle(),
    authCheck.supabase
      .from("ai_usage_log")
      .select("completed_at")
      .eq("operation", "city_scan")
      .eq("target_ref", cityId)
      .in("outcome", ["success", "partial"])
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const searchQueries = buildCityScanQueries({
    cityName: city.name,
    admin1Name: city.admin1_name,
    countryName: country?.name ?? null,
    countryId: city.country_id,
  });

  const result = await runGroundedAiJob({
    operation: "city_scan",
    targetRef: cityId,
    estimatedQueries: process.env.TAVILY_API_KEY?.trim() ? searchQueries.length : 5,
    lastFetchedAt: lastScanLog?.completed_at ?? null,
    force,
    execute: async ({ supabase, userId }) => {
      const { data: countryUnis, error: unisErr } = await supabase
        .from("universities")
        .select("id, name, name_norm, city_id, domains, website_url")
        .eq("country_id", city.country_id);

      if (unisErr) {
        throw new AiJobError({
          code: "INTERNAL",
          httpStatus: 500,
          message: unisErr.message,
        });
      }

      const existingCountryUnis = countryUnis ?? [];
      const inCityUnis = existingCountryUnis.filter((u) => u.city_id === city.id);

      const cityNameSet = new Set<string>();
      const countryDomainSet = new Set<string>();

      for (const u of existingCountryUnis) {
        if (u.city_id === city.id && u.name_norm) {
          cityNameSet.add(u.name_norm);
        }
        for (const d of u.domains) {
          const clean = d.trim().toLowerCase().replace(/^www\./, "");
          if (clean && !GENERIC_WEB_HOSTS.has(clean)) {
            countryDomainSet.add(clean);
          }
        }
        const webDomain = extractDomain(u.website_url);
        if (webDomain && !GENERIC_WEB_HOSTS.has(webDomain)) {
          countryDomainSet.add(webDomain);
        }
      }

      const prompt = buildCityScanPrompt({
        cityName: city.name,
        admin1Name: city.admin1_name,
        countryName: country?.name ?? null,
        countryId: city.country_id,
        existingUniversities: inCityUnis.map((u) => ({
          name: u.name,
          domains: u.domains,
        })),
      });

      const gemini = await generateGroundedJson({
        prompt,
        systemInstruction: CITY_SCAN_SYSTEM_INSTRUCTION,
        responseJsonSchema: CITY_SCAN_RESPONSE_JSON_SCHEMA,
        searchQueries,
      });

      const salvaged = salvageCityScan(gemini.rawJson);
      if (salvaged.status === "failed" || !salvaged.data) {
        throw new AiJobError({
          code: "INVALID_RESPONSE",
          httpStatus: 502,
          outcome: "failed",
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message: "Could not parse verifiable university candidates from city scan output.",
        });
      }

      const nowIso = new Date().toISOString();
      const insertedIds: string[] = [];
      let skippedDuplicates = 0;

      for (const candidate of salvaged.data.candidates) {
        if (candidate.country_id !== city.country_id) {
          skippedDuplicates += 1;
          continue;
        }

        const nameNorm = normalizeText(candidate.name);
        if (!nameNorm) {
          skippedDuplicates += 1;
          continue;
        }

        const webDomain = extractDomain(candidate.website_url);
        const candidateDomains = webDomain ? [webDomain] : [];

        const isDuplicateName = cityNameSet.has(nameNorm);
        const isDuplicateDomain = candidateDomains.some(
          (d) => !GENERIC_WEB_HOSTS.has(d) && countryDomainSet.has(d)
        );

        if (isDuplicateName || isDuplicateDomain) {
          skippedDuplicates += 1;
          continue;
        }

        let validatedAdmissionsUrl = candidate.admissions_url;
        let admissionsStatus: "verified" | "needs_manual_link" | "unreachable" | null = null;
        if (candidate.admissions_url) {
          const urlCheck = await validateAdmissionsUrl(
            candidate.admissions_url,
            candidateDomains
          );
          admissionsStatus = urlCheck.status;
          if (urlCheck.finalUrl) {
            validatedAdmissionsUrl = urlCheck.finalUrl;
          }
        }

        const mergedSources = Array.from(
          new Set([...candidate.source_urls, ...salvaged.data.source_urls])
        ).slice(0, 20);

        const { data: inserted, error: insErr } = await supabase
          .from("universities")
          .insert({
            name: candidate.name,
            aliases: candidate.aliases,
            country_id: city.country_id,
            city_id: city.id,
            website_url: candidate.website_url,
            domains: candidateDomains,
            source: "ai_city_scan",
            created_by: userId,
            admissions_url: validatedAdmissionsUrl,
            admissions_url_status: admissionsStatus,
            admissions_url_checked_at: admissionsStatus ? nowIso : null,
            source_urls: mergedSources,
            last_fetched_at: nowIso,
          })
          .select("id")
          .single();

        if (insErr) {
          if (insErr.code === "23505") {
            skippedDuplicates += 1;
            cityNameSet.add(nameNorm);
            continue;
          }
          throw new AiJobError({
            code: "INTERNAL",
            httpStatus: 500,
            groundedQueries: gemini.webSearchQueriesCount,
            promptTokens: gemini.promptTokens,
            outputTokens: gemini.outputTokens,
            message: insErr.message,
          });
        }

        if (inserted) {
          insertedIds.push(inserted.id);
          cityNameSet.add(nameNorm);
          for (const d of candidateDomains) {
            if (!GENERIC_WEB_HOSTS.has(d)) countryDomainSet.add(d);
          }
        }
      }

      return {
        outcome: salvaged.status === "partial" ? "partial" : "success",
        groundedQueries: gemini.webSearchQueriesCount,
        promptTokens: gemini.promptTokens,
        outputTokens: gemini.outputTokens,
        payload: {
          cityId: city.id,
          insertedCount: insertedIds.length,
          skippedDuplicates,
          insertedIds,
          partial: salvaged.status === "partial",
          droppedFields: salvaged.droppedFields,
        },
      };
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
