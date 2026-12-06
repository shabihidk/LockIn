"use client";

import { AlertTriangle, ExternalLink, Sparkles } from "lucide-react";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { VerifiedBadge } from "@/components/university/VerifiedBadge";
import { parsePendingUpdate } from "@/components/university/PendingDiffModal";
import type { Database, EligibilityTag, Json, TuitionCategory } from "@/lib/db/types";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];
type AssessmentRow =
  Database["public"]["Tables"]["university_profile_assessments"]["Row"];

interface BestProgramItem {
  name: string;
  degree_level: string | null;
  field: string | null;
  language: string | null;
  url: string | null;
  notes: string | null;
}

const ELIGIBILITY_STYLE: Record<
  EligibilityTag,
  { pill: string; dot: string; label: string }
> = {
  likely_eligible: {
    pill: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    label: "Likely Eligible",
  },
  borderline: {
    pill: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    label: "Borderline",
  },
  verify_manually: {
    pill: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
    dot: "bg-zinc-400",
    label: "Verify Manually",
  },
};

const TUITION_CATEGORY_LABELS: Record<TuitionCategory, string> = {
  domestic: "Domestic",
  eu_eea: "EU / EEA",
  international: "International",
  unknown: "Category Unknown",
};

function isVerifiedGroup(
  verifiedFields: Json | null | undefined,
  columns: readonly string[]
): boolean {
  if (!verifiedFields || typeof verifiedFields !== "object" || Array.isArray(verifiedFields)) {
    return false;
  }
  const record = verifiedFields as Record<string, unknown>;
  return columns.some((c) => Boolean(record[c]));
}

function parseBestMatchingPrograms(raw: Json | null | undefined): BestProgramItem[] {
  if (!Array.isArray(raw)) return [];
  const items: BestProgramItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.name !== "string" || !obj.name.trim()) continue;
    items.push({
      name: obj.name.trim(),
      degree_level: typeof obj.degree_level === "string" ? obj.degree_level : null,
      field: typeof obj.field === "string" ? obj.field : null,
      language: typeof obj.language === "string" ? obj.language : null,
      url: typeof obj.url === "string" ? obj.url : null,
      notes: typeof obj.notes === "string" ? obj.notes : null,
    });
  }
  return items;
}

export function ProfileAssessments({
  profiles,
  assessments,
  currentUserId,
  onOpenPendingModal,
}: {
  profiles: UserProfileRow[];
  assessments: AssessmentRow[];
  currentUserId: string;
  onOpenPendingModal: (opts: {
    title: string;
    table: "university_profile_assessments";
    recordId: string;
    pending: Json | null;
  }) => void;
}) {
  const assessmentByUser = new Map<string, AssessmentRow>();
  for (const row of assessments) {
    assessmentByUser.set(row.user_id, row);
  }

  const orderedProfiles = [...profiles].sort((a, b) => {
    if (a.user_id === currentUserId) return -1;
    if (b.user_id === currentUserId) return 1;
    return a.display_name.localeCompare(b.display_name);
  });

  if (orderedProfiles.length === 0) {
    return (
      <section className="rounded-2xl border border-white/10 bg-[#111114] p-6">
        <p className="text-sm text-zinc-400">
          No user profiles found yet. Complete profiles in Settings before running AI fit evaluation.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-zinc-100">
            Profile-Aware Fit Assessments
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Evaluated dynamically from each applicant&apos;s saved degree level, GPA, English test, nationality, and budget.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {orderedProfiles.map((profile) => {
          const assessment = assessmentByUser.get(profile.user_id) ?? null;
          const isMe = profile.user_id === currentUserId;
          const isStale =
            assessment !== null &&
            assessment.profile_version_used !== null &&
            assessment.profile_version_used < profile.profile_version;
          const parsedPending = assessment
            ? parsePendingUpdate(assessment.pending_ai_update)
            : null;
          const conflictCount = parsedPending
            ? Object.keys(parsedPending.fields).length
            : 0;

          const eligibilityStyle = assessment?.eligibility_tag
            ? ELIGIBILITY_STYLE[assessment.eligibility_tag]
            : null;
          const matchingPrograms = assessment
            ? parseBestMatchingPrograms(assessment.best_matching_programs)
            : [];

          return (
            <div
              key={profile.user_id}
              className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111114] p-5"
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-zinc-100">
                        {profile.display_name}
                      </h3>
                      {isMe && (
                        <span className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                          You
                        </span>
                      )}
                      {isStale && (
                        <span
                          title={`Assessed with profile v${assessment?.profile_version_used ?? "?"}, current profile is v${profile.profile_version}`}
                          className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          <span>Stale — profile updated</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      Target:{" "}
                      <span className="text-zinc-300">
                        {profile.target_degree_level ?? "Any degree"}
                      </span>
                      {profile.target_fields.length > 0
                        ? ` · ${profile.target_fields.slice(0, 3).join(", ")}`
                        : ""}
                    </p>
                  </div>

                  {conflictCount > 0 && assessment && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPendingModal({
                          title: `Pending AI Updates — ${profile.display_name}`,
                          table: "university_profile_assessments",
                          recordId: assessment.id,
                          pending: assessment.pending_ai_update,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                      <span>
                        Review {conflictCount} conflict
                        {conflictCount === 1 ? "" : "s"}
                      </span>
                    </button>
                  )}
                </div>

                {!assessment ? (
                  <div className="rounded-xl border border-dashed border-white/10 bg-[#09090B]/60 p-5 text-center">
                    <Sparkles className="mx-auto mb-2 h-5 w-5 text-zinc-500" />
                    <p className="text-xs font-medium text-zinc-300">
                      No AI assessment fetched yet for {profile.display_name}
                    </p>
                    <p className="mt-1 text-xs text-zinc-500">
                      Use &ldquo;Fetch / Refresh Live Data&rdquo; above to evaluate tuition, eligibility, and matching programs.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 text-xs">
                    {/* Eligibility + Tuition top row */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-white/10 bg-[#09090B] p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Eligibility
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="eligibility_tag"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "eligibility_tag",
                            ])}
                          />
                        </div>
                        {eligibilityStyle ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${eligibilityStyle.pill}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${eligibilityStyle.dot}`}
                            />
                            {eligibilityStyle.label}
                          </span>
                        ) : (
                          <EmptyNull value={null} />
                        )}
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#09090B] p-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Annual Tuition
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="tuition"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "tuition_annual_amount",
                              "tuition_currency",
                            ])}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {assessment.tuition_annual_amount !== null ? (
                            <span className="font-mono text-sm font-semibold text-zinc-100 tabular-nums">
                              {assessment.tuition_annual_amount.toLocaleString()}{" "}
                              {assessment.tuition_currency ?? ""}
                            </span>
                          ) : (
                            <EmptyNull value={null} />
                          )}
                          {assessment.tuition_category && (
                            <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-zinc-400">
                              {TUITION_CATEGORY_LABELS[assessment.tuition_category]}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Best matching programs */}
                    <div className="rounded-xl border border-white/10 bg-[#09090B] p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          Best Matching Programs
                        </span>
                        <VerifiedBadge
                          compact
                          table="university_profile_assessments"
                          recordId={assessment.id}
                          fieldGroupKey="best_matching_programs"
                          verified={isVerifiedGroup(assessment.verified_fields, [
                            "best_matching_programs",
                          ])}
                        />
                      </div>
                      {matchingPrograms.length === 0 ? (
                        <EmptyNull value={null} />
                      ) : (
                        <ul className="space-y-2">
                          {matchingPrograms.map((prog, idx) => (
                            <li
                              key={`${prog.name}-${idx}`}
                              className="rounded-lg border border-white/[0.06] bg-[#111114] px-3 py-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-zinc-100">
                                  {prog.name}
                                </span>
                                {prog.url && (
                                  <a
                                    href={prog.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:underline"
                                  >
                                    <span>Program link</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-400">
                                {prog.degree_level && <span>{prog.degree_level}</span>}
                                {prog.field && <span>· {prog.field}</span>}
                                {prog.language && <span>· {prog.language}</span>}
                              </div>
                              {prog.notes && (
                                <p className="mt-1 text-[11px] text-zinc-400">
                                  {prog.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Requirements */}
                    <div className="space-y-2.5 rounded-xl border border-white/10 bg-[#09090B] p-3.5">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            GPA Requirement
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="gpa_requirement"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "gpa_requirement",
                            ])}
                          />
                        </div>
                        <EmptyNull
                          value={assessment.gpa_requirement}
                          className="text-zinc-200"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            English Requirement
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="english_requirement"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "english_requirement",
                            ])}
                          />
                        </div>
                        <EmptyNull
                          value={assessment.english_requirement}
                          className="text-zinc-200"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Nationality / Residency Rules
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="nationality_requirement"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "nationality_requirement",
                            ])}
                          />
                        </div>
                        <EmptyNull
                          value={assessment.nationality_requirement}
                          className="text-zinc-200"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                            Credential Evaluation
                          </span>
                          <VerifiedBadge
                            compact
                            table="university_profile_assessments"
                            recordId={assessment.id}
                            fieldGroupKey="credential_evaluation"
                            verified={isVerifiedGroup(assessment.verified_fields, [
                              "credential_evaluation",
                            ])}
                          />
                        </div>
                        <EmptyNull
                          value={assessment.credential_evaluation}
                          className="text-zinc-200"
                        />
                      </div>
                    </div>

                    {/* Eligibility rationale */}
                    <div className="rounded-xl border border-white/10 bg-[#09090B] p-3.5">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          Eligibility Rationale
                        </span>
                        <VerifiedBadge
                          compact
                          table="university_profile_assessments"
                          recordId={assessment.id}
                          fieldGroupKey="eligibility_rationale"
                          verified={isVerifiedGroup(assessment.verified_fields, [
                            "eligibility_rationale",
                          ])}
                        />
                      </div>
                      <EmptyNull
                        value={assessment.eligibility_rationale}
                        className="leading-relaxed text-zinc-300"
                      />
                    </div>
                  </div>
                )}
              </div>

              {assessment && (
                <div className="mt-4 border-t border-white/10 pt-3 text-[11px] text-zinc-500">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Last updated:{" "}
                      {assessment.last_fetched_at
                        ? new Date(assessment.last_fetched_at).toLocaleString()
                        : "Manual / Not fetched"}
                    </span>
                    {assessment.profile_version_used !== null && (
                      <span className="tabular-nums">
                        Profile v{assessment.profile_version_used}
                      </span>
                    )}
                  </div>
                  {assessment.source_urls.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {assessment.source_urls.slice(0, 4).map((url, idx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-indigo-300 hover:border-indigo-400/40 hover:underline"
                        >
                          <span>Source {idx + 1}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
