import { NextResponse, after, type NextRequest } from "next/server";
import { z } from "zod";
import { generateGroundedJson } from "@/lib/ai/gemini";
import { salvageUniversityIntel } from "@/lib/ai/partial-parse";
import {
  buildUniversityIntelPrompt,
  UNIVERSITY_INTEL_SYSTEM_INSTRUCTION,
} from "@/lib/ai/prompts";
import { AiJobError, runGroundedAiJob } from "@/lib/ai/runner";
import { UNIVERSITY_INTEL_RESPONSE_JSON_SCHEMA } from "@/lib/ai/schemas/university-intel";
import {
  ASSESSMENT_FIELD_GROUPS,
  PROGRAM_FIELD_GROUPS,
  UNIVERSITY_FIELD_GROUPS,
  mergeAiUpdate,
} from "@/lib/ai/verified-merge";
import { buildUniversityRefreshQueries } from "@/lib/ai/web-search";
import type { Database, Json } from "@/lib/db/types";
import {
  ensureUniversityCover,
  isCoverCacheFresh,
  pickSafeImageCandidate,
} from "@/lib/media/fetch-cover";
import { requireAllowedUser } from "@/lib/supabase/server";
import { validateAdmissionsUrl } from "@/lib/url/validator";
import { extractDomain, normalizeText } from "@/lib/validation/common";

export const maxDuration = 60;

const RefreshRequestSchema = z
  .object({
    universityId: z.string().uuid(),
    force: z.boolean().optional(),
  })
  .strict();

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

  const parsedBody = RefreshRequestSchema.safeParse(bodyJson);
  if (!parsedBody.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsedBody.error.issues[0]?.message ?? "Invalid request payload.",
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

  const { universityId, force } = parsedBody.data;
  const { data: university, error: uniError } = await authCheck.supabase
    .from("universities")
    .select("*")
    .eq("id", universityId)
    .maybeSingle();

  if (uniError || !university) {
    return NextResponse.json(
      { ok: false, code: "NOT_FOUND", message: "University not found." },
      { status: 404 }
    );
  }

  const result = await runGroundedAiJob({
    operation: "university_refresh",
    targetRef: universityId,
    estimatedQueries: process.env.TAVILY_API_KEY?.trim() ? 3 : 6,
    lastFetchedAt: university.last_fetched_at,
    force,
    execute: async ({ supabase }) => {
      const [
        { data: country },
        { data: city },
        { data: profiles },
        { data: existingPrograms },
        { data: existingAssessments },
      ] = await Promise.all([
        supabase
          .from("countries")
          .select("name")
          .eq("id", university.country_id)
          .maybeSingle(),
        university.city_id
          ? supabase.from("cities").select("name").eq("id", university.city_id).maybeSingle()
          : Promise.resolve({ data: null }),
        supabase.from("user_profiles").select("*"),
        supabase
          .from("university_programs")
          .select("*")
          .eq("university_id", university.id),
        supabase
          .from("university_profile_assessments")
          .select("*")
          .eq("university_id", university.id),
      ]);

      const profileRows = profiles ?? [];
      if (profileRows.length === 0) {
        throw new AiJobError({
          code: "VALIDATION_ERROR",
          httpStatus: 400,
          message:
            "At least one user profile must be saved in Settings before running profile-aware university intelligence.",
        });
      }

      const allowedUserIds = profileRows.map((p) => p.user_id);
      const searchQueries = buildUniversityRefreshQueries({
        university: {
          name: university.name,
          countryId: university.country_id,
          countryName: country?.name ?? null,
          cityName: city?.name ?? null,
          domains: university.domains,
        },
        profiles: profileRows,
      });

      const prompt = buildUniversityIntelPrompt({
        university: {
          name: university.name,
          aliases: university.aliases,
          countryId: university.country_id,
          countryName: country?.name ?? null,
          cityName: city?.name ?? null,
          websiteUrl: university.website_url,
          domains: university.domains,
        },
        profiles: profileRows,
      });

      const gemini = await generateGroundedJson({
        prompt,
        systemInstruction: UNIVERSITY_INTEL_SYSTEM_INSTRUCTION,
        responseJsonSchema: UNIVERSITY_INTEL_RESPONSE_JSON_SCHEMA,
        searchQueries,
      });

      const salvaged = salvageUniversityIntel(gemini.rawJson, allowedUserIds);
      if (salvaged.status === "failed" || !salvaged.data) {
        throw new AiJobError({
          code: "INVALID_RESPONSE",
          httpStatus: 502,
          outcome: "failed",
          groundedQueries: gemini.webSearchQueriesCount,
          promptTokens: gemini.promptTokens,
          outputTokens: gemini.outputTokens,
          message:
            "AI returned no valid grounded fields. Existing cached data was left untouched.",
        });
      }

      const nowIso = new Date().toISOString();
      const domainSet = new Set(university.domains);
      const webHost = extractDomain(university.website_url);
      if (webHost) domainSet.add(webHost);
      const allowlistDomains = Array.from(domainSet);

      let pendingConflictsCount = 0;
      let coverSaved = Boolean(university.image_url);
      const tavilyCoverUrl = !university.image_url
        ? await pickSafeImageCandidate(gemini.images ?? [], "university")
        : null;

      // 1. Merge shared institutional fields on `universities`
      if (salvaged.data.shared) {
        const shared = salvaged.data.shared;
        const mergedShared = mergeAiUpdate({
          existingRow: university as unknown as Record<string, unknown>,
          incoming: {
            admissions_url: shared.admissions_url,
            portal_type: shared.portal_type,
            centralized_portal_name: shared.centralized_portal_name,
            intakes: shared.intakes,
            application_fee_amount: shared.application_fee_amount,
            application_fee_currency: shared.application_fee_currency,
          },
          fieldGroups: UNIVERSITY_FIELD_GROUPS,
          sourceUrls: shared.source_urls,
          fetchedAt: nowIso,
        });

        const uniUpdate: Database["public"]["Tables"]["universities"]["Update"] = {
          ...(mergedShared.directUpdates as Database["public"]["Tables"]["universities"]["Update"]),
          pending_ai_update: mergedShared.pendingAiUpdate as unknown as Json | null,
          source_urls: shared.source_urls,
          last_fetched_at: nowIso,
          ...(tavilyCoverUrl
            ? {
                image_url: tavilyCoverUrl,
                image_source: "tavily",
                image_fetched_at: nowIso,
              }
            : {}),
        };
        if (tavilyCoverUrl) coverSaved = true;

        if (typeof mergedShared.directUpdates.admissions_url === "string") {
          const check = await validateAdmissionsUrl(
            mergedShared.directUpdates.admissions_url,
            allowlistDomains
          );
          uniUpdate.admissions_url =
            check.finalUrl ?? mergedShared.directUpdates.admissions_url;
          uniUpdate.admissions_url_status = check.status;
          uniUpdate.admissions_url_checked_at = nowIso;
        }

        pendingConflictsCount += Object.keys(
          mergedShared.pendingAiUpdate?.fields ?? {}
        ).length;

        const { error: updUniErr } = await supabase
          .from("universities")
          .update(uniUpdate)
          .eq("id", university.id);

        if (updUniErr) {
          throw new AiJobError({
            code: "INTERNAL",
            httpStatus: 500,
            groundedQueries: gemini.webSearchQueriesCount,
            promptTokens: gemini.promptTokens,
            outputTokens: gemini.outputTokens,
            message: updUniErr.message,
          });
        }

        // 2. Upsert / merge discovered degree programs
        const programList = shared.programs ?? [];
        const existingMap = new Map<string, Database["public"]["Tables"]["university_programs"]["Row"]>();
        for (const p of existingPrograms ?? []) {
          existingMap.set(`${p.name_norm}:${p.degree_level ?? ""}`, p);
        }

        for (const candidate of programList) {
          const norm = normalizeText(candidate.name);
          if (!norm) continue;
          const key = `${norm}:${candidate.degree_level ?? ""}`;
          const existingProg = existingMap.get(key);

          let programUrlStatus: Database["public"]["Enums"]["link_status"] | null = null;
          let validatedProgramUrl = candidate.program_url;
          if (candidate.program_url) {
            const urlCheck = await validateAdmissionsUrl(
              candidate.program_url,
              allowlistDomains
            );
            programUrlStatus = urlCheck.status;
            if (urlCheck.finalUrl) validatedProgramUrl = urlCheck.finalUrl;
          }

          if (existingProg) {
            const mergedProg = mergeAiUpdate({
              existingRow: existingProg as unknown as Record<string, unknown>,
              incoming: {
                degree_level: candidate.degree_level,
                field_of_study: candidate.field_of_study,
                language_of_instruction: candidate.language_of_instruction,
                duration_months: candidate.duration_months,
                program_url: validatedProgramUrl,
              },
              fieldGroups: PROGRAM_FIELD_GROUPS,
              sourceUrls: shared.source_urls,
              fetchedAt: nowIso,
            });
            pendingConflictsCount += Object.keys(
              mergedProg.pendingAiUpdate?.fields ?? {}
            ).length;

            await supabase
              .from("university_programs")
              .update({
                ...(mergedProg.directUpdates as Database["public"]["Tables"]["university_programs"]["Update"]),
                ...(typeof mergedProg.directUpdates.program_url === "string"
                  ? { program_url_status: programUrlStatus }
                  : {}),
                pending_ai_update: mergedProg.pendingAiUpdate as unknown as Json | null,
                source_urls: shared.source_urls,
                last_fetched_at: nowIso,
              })
              .eq("id", existingProg.id);
          } else {
            const { data: insertedProg } = await supabase
              .from("university_programs")
              .insert({
                university_id: university.id,
                name: candidate.name,
                degree_level: candidate.degree_level,
                field_of_study: candidate.field_of_study,
                language_of_instruction: candidate.language_of_instruction,
                duration_months: candidate.duration_months,
                program_url: validatedProgramUrl,
                program_url_status: programUrlStatus,
                is_custom: false,
                source_urls: shared.source_urls,
                last_fetched_at: nowIso,
              })
              .select("*")
              .maybeSingle();

            if (insertedProg) {
              existingMap.set(key, insertedProg);
            }
          }
        }
      } else if (tavilyCoverUrl) {
        await supabase
          .from("universities")
          .update({
            image_url: tavilyCoverUrl,
            image_source: "tavily",
            image_fetched_at: nowIso,
          })
          .eq("id", university.id);
        coverSaved = true;
      }

      if (!coverSaved && !isCoverCacheFresh(university.image_url, university.image_fetched_at)) {
        try {
          after(async () => {
            await ensureUniversityCover(supabase, university.id).catch(() => undefined);
          });
        } catch {
          // Ignore when outside Next.js request scope
        }
      }

      // 3. Reload programs to link best_matching_programs -> program_id when possible
      const { data: latestPrograms } = await supabase
        .from("university_programs")
        .select("id, name_norm, degree_level")
        .eq("university_id", university.id);

      const programLookup = new Map<string, string>();
      for (const p of latestPrograms ?? []) {
        programLookup.set(`${p.name_norm}:${p.degree_level ?? ""}`, p.id);
        programLookup.set(`${p.name_norm}:`, p.id);
      }

      const profileVersionByUser = new Map(
        profileRows.map((p) => [p.user_id, p.profile_version])
      );
      const existingAssessmentByUser = new Map(
        (existingAssessments ?? []).map((a) => [a.user_id, a])
      );

      for (const assessment of salvaged.data.assessments) {
        const existingAssessment = existingAssessmentByUser.get(assessment.user_id);
        const mappedMatches = assessment.best_matching_programs?.map((m) => {
          const norm = normalizeText(m.name);
          const matchedId = norm
            ? (programLookup.get(`${norm}:${m.degree_level ?? ""}`) ??
              programLookup.get(`${norm}:`) ??
              null)
            : null;
          return {
            program_id: matchedId,
            name: m.name,
            degree_level: m.degree_level,
            fit_note: m.fit_note,
          };
        });

        const incomingAssessment: Record<string, unknown> = {
          best_matching_programs: mappedMatches,
          tuition_category: assessment.tuition_category,
          tuition_annual_amount: assessment.tuition_annual_amount,
          tuition_currency: assessment.tuition_currency,
          gpa_requirement: assessment.gpa_requirement,
          english_requirement: assessment.english_requirement,
          nationality_requirement: assessment.nationality_requirement,
          credential_evaluation: assessment.credential_evaluation,
          eligibility_tag: assessment.eligibility_tag,
          eligibility_rationale: assessment.eligibility_rationale,
        };

        if (existingAssessment) {
          const mergedAssessment = mergeAiUpdate({
            existingRow: existingAssessment as unknown as Record<string, unknown>,
            incoming: incomingAssessment,
            fieldGroups: ASSESSMENT_FIELD_GROUPS,
            sourceUrls: assessment.source_urls,
            fetchedAt: nowIso,
          });
          pendingConflictsCount += Object.keys(
            mergedAssessment.pendingAiUpdate?.fields ?? {}
          ).length;

          await supabase
            .from("university_profile_assessments")
            .update({
              ...(mergedAssessment.directUpdates as Database["public"]["Tables"]["university_profile_assessments"]["Update"]),
              profile_version_used: profileVersionByUser.get(assessment.user_id) ?? 1,
              pending_ai_update: mergedAssessment.pendingAiUpdate as unknown as Json | null,
              source_urls: assessment.source_urls,
              last_fetched_at: nowIso,
            })
            .eq("id", existingAssessment.id);
        } else {
          await supabase.from("university_profile_assessments").insert({
            university_id: university.id,
            user_id: assessment.user_id,
            best_matching_programs: (mappedMatches ?? null) as unknown as Json | null,
            tuition_category: assessment.tuition_category ?? null,
            tuition_annual_amount: assessment.tuition_annual_amount ?? null,
            tuition_currency: assessment.tuition_currency ?? null,
            gpa_requirement: assessment.gpa_requirement ?? null,
            english_requirement: assessment.english_requirement ?? null,
            nationality_requirement: assessment.nationality_requirement ?? null,
            credential_evaluation: assessment.credential_evaluation ?? null,
            eligibility_tag: assessment.eligibility_tag ?? null,
            eligibility_rationale: assessment.eligibility_rationale ?? null,
            profile_version_used: profileVersionByUser.get(assessment.user_id) ?? 1,
            source_urls: assessment.source_urls,
            last_fetched_at: nowIso,
          });
        }
      }

      return {
        outcome: salvaged.status === "partial" ? "partial" : "success",
        groundedQueries: gemini.webSearchQueriesCount,
        promptTokens: gemini.promptTokens,
        outputTokens: gemini.outputTokens,
        payload: {
          universityId: university.id,
          partial: salvaged.status === "partial",
          droppedFields: salvaged.droppedFields,
          pendingConflictsCount,
        },
      };
    },
  });

  return NextResponse.json(result.body, { status: result.status });
}
