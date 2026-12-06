import { NextResponse, after, type NextRequest } from "next/server";
import { z } from "zod";
import { generateGroundedJson } from "@/lib/ai/gemini";
import { salvageRelocation } from "@/lib/ai/partial-parse";
import {
  RELOCATION_SYSTEM_INSTRUCTION,
  buildRelocationPrompt,
} from "@/lib/ai/prompts";
import { AiJobError, runGroundedAiJob } from "@/lib/ai/runner";
import {
  buildRelocationResponseJsonSchema,
  type RelocationScope,
} from "@/lib/ai/schemas/relocation";
import {
  CITY_GUIDE_FIELD_GROUPS,
  COUNTRY_GUIDE_FIELD_GROUPS,
  VISA_ASSESSMENT_FIELD_GROUPS,
  mergeAiUpdate,
} from "@/lib/ai/verified-merge";
import { buildRelocationQueries } from "@/lib/ai/web-search";
import type { AiOperation, Database, Json } from "@/lib/db/types";
import {
  ensureCityCover,
  isCoverCacheFresh,
  pickSafeImageCandidate,
} from "@/lib/media/fetch-cover";
import { requireAllowedUser } from "@/lib/supabase/server";
import { IsoCountrySchema } from "@/lib/validation/common";

export const maxDuration = 60;

const RelocationRefreshSchema = z
  .object({
    countryId: IsoCountrySchema,
    cityId: z.string().uuid().optional(),
    scope: z.enum(["country", "city", "visa", "all"]),
    force: z.boolean().optional(),
  })
  .strict()
  .refine((d) => d.scope !== "city" || Boolean(d.cityId), {
    message: "cityId is required when scope is 'city'.",
  });

function computeCooldownTimestamp(params: {
  scope: RelocationScope;
  includeCity: boolean;
  existingCountryFetchedAt: string | null;
  existingCityFetchedAt: string | null;
  existingVisaFetchedAts: Array<string | null>;
  profileCount: number;
}): string | null {
  const timestamps: string[] = [];

  if (params.scope === "country" || params.scope === "all") {
    if (!params.existingCountryFetchedAt) return null;
    timestamps.push(params.existingCountryFetchedAt);
  }

  if ((params.scope === "city" || params.scope === "all") && params.includeCity) {
    if (!params.existingCityFetchedAt) return null;
    timestamps.push(params.existingCityFetchedAt);
  }

  if (params.scope === "visa" || params.scope === "all") {
    const expectedCount = Math.max(1, params.profileCount);
    if (params.existingVisaFetchedAts.length < expectedCount) return null;
    for (const ts of params.existingVisaFetchedAts) {
      if (!ts) return null;
      timestamps.push(ts);
    }
  }

  if (timestamps.length === 0) return null;
  return timestamps.sort()[0] ?? null;
}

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

  const parsedBody = RelocationRefreshSchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsedBody.error.issues[0]?.message ?? "Invalid relocation refresh request.",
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

  const { countryId, cityId, scope, force } = parsedBody.data;
  const includeCity = Boolean(cityId);

  const [{ data: country, error: countryErr }, cityResult] = await Promise.all([
    authCheck.supabase
      .from("countries")
      .select("id, name, currency_code")
      .eq("id", countryId)
      .maybeSingle(),
    cityId
      ? authCheck.supabase
          .from("cities")
          .select("id, name, country_id, image_url, image_fetched_at")
          .eq("id", cityId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (countryErr || !country) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "Country not found." },
      { status: 404 }
    );
  }

  if (cityId && (cityResult.error || !cityResult.data)) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "City not found." },
      { status: 404 }
    );
  }

  const city = cityResult.data;
  if (city && city.country_id !== countryId) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "Selected city does not belong to the specified country.",
      },
      { status: 400 }
    );
  }

  const [
    { data: existingCountryGuide },
    { data: existingCityGuide },
    { data: existingVisaRows },
    { data: profiles },
  ] = await Promise.all([
    authCheck.supabase
      .from("country_relocation_guides")
      .select("*")
      .eq("country_id", countryId)
      .maybeSingle(),
    city
      ? authCheck.supabase
          .from("city_relocation_guides")
          .select("*")
          .eq("city_id", city.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    authCheck.supabase
      .from("country_visa_assessments")
      .select("*")
      .eq("country_id", countryId),
    authCheck.supabase.from("user_profiles").select("*"),
  ]);

  const profileRows = profiles ?? [];
  const visaRows = existingVisaRows ?? [];

  const lastFetchedAt = computeCooldownTimestamp({
    scope,
    includeCity,
    existingCountryFetchedAt: existingCountryGuide?.last_fetched_at ?? null,
    existingCityFetchedAt: existingCityGuide?.last_fetched_at ?? null,
    existingVisaFetchedAts: visaRows.map((v) => v.last_fetched_at),
    profileCount: profileRows.length,
  });

  const operation: AiOperation =
    scope === "city"
      ? "city_guide"
      : scope === "visa"
        ? "visa_assessment"
        : "country_guide";
  const targetRef = scope === "city" && city ? city.id : countryId;

  const passportIds = Array.from(
    new Set(
      profileRows
        .map((p) => p.passport_country_id)
        .filter((id): id is string => Boolean(id))
    )
  );
  const passportCountryNames: Record<string, string> = {};
  if (passportIds.length > 0) {
    const { data: passportCountries } = await authCheck.supabase
      .from("countries")
      .select("id, name")
      .in("id", passportIds);
    for (const c of passportCountries ?? []) {
      passportCountryNames[c.id] = c.name;
    }
  }

  const searchQueries = buildRelocationQueries({
    countryName: country.name,
    countryId,
    cityName: city?.name ?? null,
    scope,
    profiles: profileRows,
    passportCountryNames,
  });

  const result = await runGroundedAiJob({
    operation,
    targetRef,
    estimatedQueries: process.env.TAVILY_API_KEY?.trim()
      ? Math.max(1, searchQueries.length)
      : 6,
    lastFetchedAt,
    force,
    execute: async ({ supabase }) => {
      if ((scope === "visa" || scope === "all") && profileRows.length === 0) {
        throw new AiJobError({
          code: "VALIDATION_ERROR",
          httpStatus: 400,
          message:
            "At least one user profile must be saved in Settings before refreshing passport-specific visa assessments.",
        });
      }

      const allowedUserIds = profileRows.map((p) => p.user_id);
      const prompt = buildRelocationPrompt({
        countryId,
        countryName: country.name,
        localCurrencyHint: country.currency_code,
        cityName: city?.name ?? null,
        scope,
        includeCity,
        profiles: profileRows,
        passportCountryNames,
      });

      const gemini = await generateGroundedJson({
        prompt,
        systemInstruction: RELOCATION_SYSTEM_INSTRUCTION,
        responseJsonSchema: buildRelocationResponseJsonSchema(scope, includeCity),
        searchQueries,
      });

      const salvaged = salvageRelocation(
        gemini.rawJson,
        allowedUserIds,
        scope,
        includeCity
      );

      if (salvaged.status === "failed" || !salvaged.data) {
        throw new AiJobError({
          code: "INVALID_RESPONSE",
          httpStatus: 502,
          outcome: "failed",
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message:
            "AI returned no valid grounded relocation fields. Existing cached data was left untouched.",
        });
      }

      const nowIso = new Date().toISOString();
      let pendingConflictsCount = 0;
      let updatedCountry = false;
      let updatedCity = false;
      let visaCount = 0;

      // 1. Country relocation guide
      if (salvaged.data.country) {
        const cData = salvaged.data.country;
        const {
          field_provenance: incomingProv,
          source_urls: countrySources,
          ...countryFields
        } = cData;

        if (existingCountryGuide) {
          const merged = mergeAiUpdate({
            existingRow: existingCountryGuide as unknown as Record<string, unknown>,
            incoming: countryFields as Record<string, unknown>,
            incomingProvenance: incomingProv as Record<string, unknown>,
            fieldGroups: COUNTRY_GUIDE_FIELD_GROUPS,
            sourceUrls: countrySources,
            fetchedAt: nowIso,
          });
          pendingConflictsCount += Object.keys(merged.pendingAiUpdate?.fields ?? {}).length;

          const { error: updErr } = await supabase
            .from("country_relocation_guides")
            .update({
              ...(merged.directUpdates as Database["public"]["Tables"]["country_relocation_guides"]["Update"]),
              field_provenance: (merged.nextFieldProvenance ??
                existingCountryGuide.field_provenance) as unknown as Json,
              pending_ai_update: merged.pendingAiUpdate as unknown as Json | null,
              source_urls: countrySources,
              last_fetched_at: nowIso,
            })
            .eq("country_id", countryId);

          if (updErr) {
            throw new AiJobError({
              code: "INTERNAL",
              httpStatus: 500,
              groundedQueries: gemini.webSearchQueriesCount,
              promptTokens: gemini.promptTokens,
              outputTokens: gemini.outputTokens,
              message: updErr.message,
            });
          }
        } else {
          const { error: insErr } = await supabase
            .from("country_relocation_guides")
            .insert({
              country_id: countryId,
              ...(countryFields as Omit<
                Database["public"]["Tables"]["country_relocation_guides"]["Insert"],
                "country_id"
              >),
              field_provenance: incomingProv as unknown as Json,
              source_urls: countrySources,
              last_fetched_at: nowIso,
            });

          if (insErr) {
            throw new AiJobError({
              code: "INTERNAL",
              httpStatus: 500,
              groundedQueries: gemini.webSearchQueriesCount,
              promptTokens: gemini.promptTokens,
              outputTokens: gemini.outputTokens,
              message: insErr.message,
            });
          }
        }
        updatedCountry = true;
      }

      // 2. City relocation guide
      if (city && salvaged.data.city) {
        const cityData = salvaged.data.city;
        const {
          field_provenance: incomingProv,
          source_urls: citySources,
          ...cityFields
        } = cityData;

        if (existingCityGuide) {
          const merged = mergeAiUpdate({
            existingRow: existingCityGuide as unknown as Record<string, unknown>,
            incoming: cityFields as Record<string, unknown>,
            incomingProvenance: incomingProv as Record<string, unknown>,
            fieldGroups: CITY_GUIDE_FIELD_GROUPS,
            sourceUrls: citySources,
            fetchedAt: nowIso,
          });
          pendingConflictsCount += Object.keys(merged.pendingAiUpdate?.fields ?? {}).length;

          const { error: updErr } = await supabase
            .from("city_relocation_guides")
            .update({
              ...(merged.directUpdates as Database["public"]["Tables"]["city_relocation_guides"]["Update"]),
              field_provenance: (merged.nextFieldProvenance ??
                existingCityGuide.field_provenance) as unknown as Json,
              pending_ai_update: merged.pendingAiUpdate as unknown as Json | null,
              source_urls: citySources,
              last_fetched_at: nowIso,
            })
            .eq("city_id", city.id);

          if (updErr) {
            throw new AiJobError({
              code: "INTERNAL",
              httpStatus: 500,
              groundedQueries: gemini.webSearchQueriesCount,
              promptTokens: gemini.promptTokens,
              outputTokens: gemini.outputTokens,
              message: updErr.message,
            });
          }
        } else {
          const { error: insErr } = await supabase
            .from("city_relocation_guides")
            .insert({
              city_id: city.id,
              ...(cityFields as Omit<
                Database["public"]["Tables"]["city_relocation_guides"]["Insert"],
                "city_id"
              >),
              field_provenance: incomingProv as unknown as Json,
              source_urls: citySources,
              last_fetched_at: nowIso,
            });

          if (insErr) {
            throw new AiJobError({
              code: "INTERNAL",
              httpStatus: 500,
              groundedQueries: gemini.webSearchQueriesCount,
              promptTokens: gemini.promptTokens,
              outputTokens: gemini.outputTokens,
              message: insErr.message,
            });
          }
        }
        updatedCity = true;
      }

      // 3. Per-user passport-specific visa assessments
      if (salvaged.data.visa_assessments && salvaged.data.visa_assessments.length > 0) {
        const profileByUser = new Map(profileRows.map((p) => [p.user_id, p]));
        const existingVisaByUser = new Map(visaRows.map((v) => [v.user_id, v]));

        for (const visaItem of salvaged.data.visa_assessments) {
          const profile = profileByUser.get(visaItem.user_id);
          const existingVisa = existingVisaByUser.get(visaItem.user_id);
          const {
            user_id: visaUserId,
            field_provenance: incomingProv,
            source_urls: visaSources,
            ...visaFields
          } = visaItem;

          if (existingVisa) {
            const merged = mergeAiUpdate({
              existingRow: existingVisa as unknown as Record<string, unknown>,
              incoming: visaFields as Record<string, unknown>,
              incomingProvenance: incomingProv as Record<string, unknown>,
              fieldGroups: VISA_ASSESSMENT_FIELD_GROUPS,
              sourceUrls: visaSources,
              fetchedAt: nowIso,
            });
            pendingConflictsCount += Object.keys(merged.pendingAiUpdate?.fields ?? {}).length;

            const { error: updErr } = await supabase
              .from("country_visa_assessments")
              .update({
                ...(merged.directUpdates as Database["public"]["Tables"]["country_visa_assessments"]["Update"]),
                passport_country_id: profile?.passport_country_id ?? null,
                profile_version_used: profile?.profile_version ?? 1,
                field_provenance: (merged.nextFieldProvenance ??
                  existingVisa.field_provenance) as unknown as Json,
                pending_ai_update: merged.pendingAiUpdate as unknown as Json | null,
                source_urls: visaSources,
                last_fetched_at: nowIso,
              })
              .eq("id", existingVisa.id);

            if (updErr) {
              throw new AiJobError({
                code: "INTERNAL",
                httpStatus: 500,
                groundedQueries: gemini.webSearchQueriesCount,
                promptTokens: gemini.promptTokens,
                outputTokens: gemini.outputTokens,
                message: updErr.message,
              });
            }
          } else {
            const { error: insErr } = await supabase
              .from("country_visa_assessments")
              .insert({
                country_id: countryId,
                user_id: visaUserId,
                passport_country_id: profile?.passport_country_id ?? null,
                profile_version_used: profile?.profile_version ?? 1,
                ...(visaFields as Omit<
                  Database["public"]["Tables"]["country_visa_assessments"]["Insert"],
                  "country_id" | "user_id"
                >),
                field_provenance: incomingProv as unknown as Json,
                source_urls: visaSources,
                last_fetched_at: nowIso,
              });

            if (insErr) {
              throw new AiJobError({
                code: "INTERNAL",
                httpStatus: 500,
                groundedQueries: gemini.webSearchQueriesCount,
                promptTokens: gemini.promptTokens,
                outputTokens: gemini.outputTokens,
                message: insErr.message,
              });
            }
          }
          visaCount += 1;
        }
      }

      if (city && !city.image_url) {
        const tavilyCityCover = await pickSafeImageCandidate(gemini.images ?? [], "city");
        if (tavilyCityCover) {
          await supabase.rpc("set_city_cover", {
            p_city_id: city.id,
            p_image_url: tavilyCityCover,
            p_image_source: "tavily",
            p_fetched_at: nowIso,
          });
        } else if (!isCoverCacheFresh(city.image_url, city.image_fetched_at)) {
          try {
            after(async () => {
              await ensureCityCover(supabase, city.id).catch(() => undefined);
            });
          } catch {
            // Ignore when outside Next.js request scope
          }
        }
      }

      return {
        outcome: salvaged.status === "partial" ? "partial" : "success",
        groundedQueries: gemini.webSearchQueriesCount,
        promptTokens: gemini.promptTokens,
        outputTokens: gemini.outputTokens,
        payload: {
          countryId,
          cityId: city?.id ?? null,
          scope,
          updated: {
            country: updatedCountry,
            city: updatedCity,
            visaCount,
          },
          partial: salvaged.status === "partial",
          droppedFields: salvaged.droppedFields,
          pendingConflictsCount,
        },
      };
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
