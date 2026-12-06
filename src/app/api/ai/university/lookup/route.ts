import { NextResponse, after, type NextRequest } from "next/server";
import { z } from "zod";
import { generateGroundedJson } from "@/lib/ai/gemini";
import { salvageDirectLookup } from "@/lib/ai/partial-parse";
import {
  buildDirectLookupPrompt,
  DIRECT_LOOKUP_SYSTEM_INSTRUCTION,
} from "@/lib/ai/prompts";
import { AiJobError, runGroundedAiJob } from "@/lib/ai/runner";
import { DIRECT_LOOKUP_RESPONSE_JSON_SCHEMA } from "@/lib/ai/schemas/direct-lookup";
import { buildDirectLookupQueries } from "@/lib/ai/web-search";
import {
  ensureUniversityCover,
  isCoverCacheFresh,
  pickSafeImageCandidate,
} from "@/lib/media/fetch-cover";
import { validateAdmissionsUrl } from "@/lib/url/validator";
import {
  extractDomain,
  HttpUrlSchema,
  IsoCountrySchema,
  normalizeText,
} from "@/lib/validation/common";

export const maxDuration = 60;

const DirectLookupRequestSchema = z
  .object({
    query: z.string().trim().min(2).max(200).optional(),
    city: z.string().trim().min(1).max(120).optional(),
    countryId: IsoCountrySchema.optional(),
    websiteUrl: HttpUrlSchema.optional(),
  })
  .strict()
  .refine((d) => Boolean(d.query || d.websiteUrl), {
    message: "Provide either a university name query or an official website URL.",
  });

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

  const parsed = DirectLookupRequestSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid lookup input.",
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const targetRef = input.websiteUrl ?? input.query ?? "lookup";
  const searchQueries = buildDirectLookupQueries(input);

  const result = await runGroundedAiJob<{
    found: boolean;
    universityId: string | null;
    created: boolean;
    droppedFields: string[];
  }>({
    operation: "university_lookup",
    targetRef,
    estimatedQueries: process.env.TAVILY_API_KEY?.trim() ? searchQueries.length || 1 : 4,
    force: true,
    execute: async ({ supabase, userId }) => {
      const prompt = buildDirectLookupPrompt(input);
      const gemini = await generateGroundedJson({
        prompt,
        systemInstruction: DIRECT_LOOKUP_SYSTEM_INSTRUCTION,
        responseJsonSchema: DIRECT_LOOKUP_RESPONSE_JSON_SCHEMA,
        searchQueries,
      });

      const salvaged = salvageDirectLookup(gemini.rawJson);
      if (salvaged.status === "failed" || !salvaged.data) {
        throw new AiJobError({
          code: "INVALID_RESPONSE",
          httpStatus: 502,
          outcome: "failed",
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message: "Could not parse a verifiable university identity from AI output.",
        });
      }

      const data = salvaged.data;
      if (!data.found || !data.name || !data.country_id) {
        return {
          outcome: "success",
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          payload: {
            found: false,
            universityId: null,
            created: false,
            droppedFields: salvaged.droppedFields,
          },
        };
      }

      const normalizedDomains = Array.from(
        new Set(
          [
            ...data.domains.map((d) => d.toLowerCase().replace(/^www\./, "")),
            extractDomain(data.website_url),
            extractDomain(input.websiteUrl),
          ].filter((d): d is string => Boolean(d))
        )
      );

      // 1. Deduplicate against existing `universities` by domain or normalized name in country
      if (normalizedDomains.length > 0) {
        const { data: domainMatch } = await supabase
          .from("universities")
          .select("id, image_url, image_fetched_at")
          .eq("country_id", data.country_id)
          .overlaps("domains", normalizedDomains)
          .limit(1)
          .maybeSingle();

        if (domainMatch) {
          if (!isCoverCacheFresh(domainMatch.image_url, domainMatch.image_fetched_at)) {
            try {
              after(async () => {
                await ensureUniversityCover(supabase, domainMatch.id, {
                  candidateImages: gemini.images,
                }).catch(() => undefined);
              });
            } catch {
              // Ignore when outside Next.js request scope
            }
          }
          return {
            outcome: salvaged.status === "partial" ? "partial" : "success",
            groundedQueries: gemini.webSearchQueriesCount,
            promptTokens: gemini.promptTokens,
            outputTokens: gemini.outputTokens,
            payload: {
              found: true,
              universityId: domainMatch.id,
              created: false,
              droppedFields: salvaged.droppedFields,
            },
          };
        }
      }

      const nameNorm = normalizeText(data.name);
      if (nameNorm) {
        const { data: nameMatch } = await supabase
          .from("universities")
          .select("id, image_url, image_fetched_at")
          .eq("country_id", data.country_id)
          .eq("name_norm", nameNorm)
          .limit(1)
          .maybeSingle();

        if (nameMatch) {
          if (!isCoverCacheFresh(nameMatch.image_url, nameMatch.image_fetched_at)) {
            try {
              after(async () => {
                await ensureUniversityCover(supabase, nameMatch.id, {
                  candidateImages: gemini.images,
                }).catch(() => undefined);
              });
            } catch {
              // Ignore when outside Next.js request scope
            }
          }
          return {
            outcome: salvaged.status === "partial" ? "partial" : "success",
            groundedQueries: gemini.webSearchQueriesCount,
            promptTokens: gemini.promptTokens,
            outputTokens: gemini.outputTokens,
            payload: {
              found: true,
              universityId: nameMatch.id,
              created: false,
              droppedFields: salvaged.droppedFields,
            },
          };
        }
      }

      // 2. Ensure country exists before city/university insert
      const { data: countryExists } = await supabase
        .from("countries")
        .select("id")
        .eq("id", data.country_id)
        .maybeSingle();

      if (!countryExists) {
        throw new AiJobError({
          code: "VALIDATION_ERROR",
          httpStatus: 400,
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message: `Unrecognized country code '${data.country_id}' returned by lookup.`,
        });
      }

      // 3. Resolve or create city (`source = 'ai_lookup'`)
      let cityId: string | null = null;
      const cityNorm = normalizeText(data.city_name);
      if (data.city_name && cityNorm) {
        const { data: existingCities } = await supabase
          .from("cities")
          .select("id")
          .eq("country_id", data.country_id)
          .eq("name_norm", cityNorm)
          .limit(2);

        if (existingCities && existingCities.length >= 1) {
          cityId = existingCities[0].id;
        } else {
          const { data: createdCity } = await supabase
            .from("cities")
            .insert({
              country_id: data.country_id,
              name: data.city_name,
              admin1_name: data.admin1_name,
              source: "ai_lookup",
              created_by: userId,
            })
            .select("id")
            .maybeSingle();
          cityId = createdCity?.id ?? null;
        }
      }

      // 4. Validate admissions_url if present
      const nowIso = new Date().toISOString();
      let validatedAdmissionsUrl = data.admissions_url;
      let admissionsStatus: "verified" | "needs_manual_link" | "unreachable" | null = null;
      if (data.admissions_url) {
        const urlCheck = await validateAdmissionsUrl(data.admissions_url, normalizedDomains);
        admissionsStatus = urlCheck.status;
        if (urlCheck.finalUrl) validatedAdmissionsUrl = urlCheck.finalUrl;
      }

      // 5. Insert new university (`source = 'ai_lookup'`)
      const tavilyCoverUrl = await pickSafeImageCandidate(gemini.images ?? [], "university");
      const { data: insertedUni, error: insertError } = await supabase
        .from("universities")
        .insert({
          name: data.name,
          aliases: data.aliases,
          country_id: data.country_id,
          city_id: cityId,
          website_url: data.website_url,
          domains: normalizedDomains,
          source: "ai_lookup",
          created_by: userId,
          admissions_url: validatedAdmissionsUrl,
          admissions_url_status: admissionsStatus,
          admissions_url_checked_at: admissionsStatus ? nowIso : null,
          portal_type: data.portal_type,
          centralized_portal_name: data.centralized_portal_name,
          source_urls: data.source_urls,
          last_fetched_at: nowIso,
          ...(tavilyCoverUrl
            ? {
                image_url: tavilyCoverUrl,
                image_source: "tavily",
                image_fetched_at: nowIso,
              }
            : {}),
        })
        .select("id")
        .single();

      if (insertError || !insertedUni) {
        throw new AiJobError({
          code: "INTERNAL",
          httpStatus: 500,
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message: insertError?.message ?? "Failed to persist looked-up university.",
        });
      }

      if (!tavilyCoverUrl) {
        try {
          after(async () => {
            await ensureUniversityCover(supabase, insertedUni.id).catch(() => undefined);
          });
        } catch {
          // Ignore when outside Next.js request scope
        }
      }

      return {
        outcome: salvaged.status === "partial" ? "partial" : "success",
        groundedQueries: gemini.webSearchQueriesCount,
        promptTokens: gemini.promptTokens,
        outputTokens: gemini.outputTokens,
        payload: {
          found: true,
          universityId: insertedUni.id,
          created: true,
          droppedFields: salvaged.droppedFields,
        },
      };
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
