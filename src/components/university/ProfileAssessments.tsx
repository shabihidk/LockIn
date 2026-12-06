"use client";

import { AlertTriangle, ExternalLink, Sparkles } from "lucide-react";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { FxAmount, FxAttributionFooter } from "@/components/ui/FxAmount";
import { VerifiedBadge } from "@/components/university/VerifiedBadge";
import { parsePendingUpdate } from "@/components/university/PendingDiffModal";
import type { Database, EligibilityTag, Json, TuitionCategory } from "@/lib/db/types";
import type { FxRateMap } from "@/lib/fx/convert";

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
    pill: "border-[#34D399]/30 bg-[#34D399]/12 text-[#6EE7B7]",
    dot: "bg-[#34D399]",
    label: "Likely Eligible",
  },
  borderline: {
    pill: "border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FDE68A]",
    dot: "bg-[#F59E0B]",
    label: "Borderline",
  },
  verify_manually: {
    pill: "border-white/[0.1] bg-[#232327] text-[#A3A3A8]",
    dot: "bg-[#7A7A82]",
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
  slotByUserId = {},
  referenceCurrency,
  fxRates,
  onOpenPendingModal,
}: {
  profiles: UserProfileRow[];
  assessments: AssessmentRow[];
  currentUserId: string;
  slotByUserId?: Record<string, 1 | 2>;
  referenceCurrency?: string;
  fxRates?: FxRateMap;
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
      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-6">
        <p className="text-sm text-[#A3A3A8]">
          No user profiles found yet. Complete profiles in Settings before running AI fit evaluation.
        </p>
      </section>
    );
  }

  const hasAnyTuition = assessments.some((a) => a.tuition_annual_amount !== null);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#F5F2EB]">
            Profile-Aware Fit Assessments
          </h2>
          <p className="mt-0.5 text-xs text-[#A3A3A8]">
            Evaluated dynamically from each applicant&apos;s saved degree level, GPA, English test, nationality, and budget.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {orderedProfiles.map((profile, idx) => {
          const assessment = assessmentByUser.get(profile.user_id) ?? null;
          const isMe = profile.user_id === currentUserId;
          const slot: 1 | 2 = slotByUserId[profile.user_id] ?? (idx === 0 ? 1 : 2);
          const cardShell =
            slot === 1
              ? "border-[#D47E52]/25 bg-gradient-to-b from-[#D47E52]/[0.07] via-[#18181B] to-[#18181B]"
              : "border-[#7C90B8]/28 bg-gradient-to-b from-[#7C90B8]/[0.08] via-[#18181B] to-[#18181B]";
          const dotClass = slot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]";
          const youPillClass =
            slot === 1
              ? "border-[#D47E52]/35 bg-[#D47E52]/14 text-[#F3CBB5]"
              : "border-[#7C90B8]/35 bg-[#7C90B8]/16 text-[#C9D5EC]";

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
              className={`flex flex-col justify-between rounded-2xl border p-5 ${cardShell}`}
            >
              <div className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/[0.06] pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                      <h3 className="text-sm font-semibold text-[#F5F2EB]">
                        {profile.display_name}
                      </h3>
                      {isMe && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${youPillClass}`}
                        >
                          You
                        </span>
                      )}
                      {isStale && (
                        <span
                          title={`Assessed with profile v${assessment?.profile_version_used ?? "?"}, current profile is v${profile.profile_version}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/30 bg-[#F59E0B]/12 px-2 py-0.5 text-[11px] font-medium text-[#FDE68A]"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          <span>Stale — profile updated</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#A3A3A8]">
                      Target:{" "}
                      <span className="text-[#F5F2EB]">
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
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-3 py-1 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/25"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-[#F59E0B]" />
                      <span>
                        Review {conflictCount} conflict
                        {conflictCount === 1 ? "" : "s"}
                      </span>
                    </button>
                  )}
                </div>

                {!assessment ? (
                  <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#141417] p-6 text-center">
                    <Sparkles className="mx-auto mb-2 h-5 w-5 text-[#7A7A82]" />
                    <p className="text-xs font-medium text-[#F5F2EB]">
                      No AI assessment fetched yet for {profile.display_name}
                    </p>
                    <p className="mt-1 text-xs text-[#7A7A82]">
                      Use &ldquo;Fetch / Refresh Live Data&rdquo; above to evaluate tuition, eligibility, and matching programs.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5 text-xs">
                    {/* Eligibility + Tuition top row */}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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

                      <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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
                            fxRates && referenceCurrency ? (
                              <FxAmount
                                amount={assessment.tuition_annual_amount}
                                currency={assessment.tuition_currency}
                                referenceCurrency={referenceCurrency}
                                fxRates={fxRates}
                                suffix="/yr"
                              />
                            ) : (
                              <span className="text-sm font-semibold tabular-nums text-[#F5F2EB]">
                                {assessment.tuition_annual_amount.toLocaleString()}{" "}
                                {assessment.tuition_currency ?? ""}
                              </span>
                            )
                          ) : (
                            <EmptyNull value={null} />
                          )}
                          {assessment.tuition_category && (
                            <span className="rounded-full border border-white/[0.08] bg-[#232327] px-2 py-0.5 text-[10px] text-[#A3A3A8]">
                              {TUITION_CATEGORY_LABELS[assessment.tuition_category]}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Best matching programs */}
                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#7A7A82]">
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
                          {matchingPrograms.map((prog, pIdx) => (
                            <li
                              key={`${prog.name}-${pIdx}`}
                              className="rounded-xl border border-white/[0.06] bg-[#18181B] px-3 py-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-medium text-[#F5F2EB]">
                                  {prog.name}
                                </span>
                                {prog.url && (
                                  <a
                                    href={prog.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] text-[#C9D5EC] hover:text-[#DCE5F5] hover:underline"
                                  >
                                    <span>Program link</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[#A3A3A8]">
                                {prog.degree_level && <span>{prog.degree_level}</span>}
                                {prog.field && <span>· {prog.field}</span>}
                                {prog.language && <span>· {prog.language}</span>}
                              </div>
                              {prog.notes && (
                                <p className="mt-1 text-[11px] text-[#A3A3A8]">
                                  {prog.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Requirements */}
                    <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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
                          className="text-[#F5F2EB]"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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
                          className="text-[#F5F2EB]"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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
                          className="text-[#F5F2EB]"
                        />
                      </div>

                      <div className="border-t border-white/[0.06] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#7A7A82]">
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
                          className="text-[#F5F2EB]"
                        />
                      </div>
                    </div>

                    {/* Eligibility rationale */}
                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-[#7A7A82]">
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
                        className="leading-relaxed text-[#A3A3A8]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {assessment && (
                <div className="mt-4 border-t border-white/[0.06] pt-3 text-[11px] text-[#7A7A82]">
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
                      {assessment.source_urls.slice(0, 4).map((url, sIdx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#232327] px-2.5 py-0.5 text-[11px] text-[#C9D5EC] transition hover:border-[#7C90B8]/40 hover:text-[#DCE5F5]"
                        >
                          <span>Source {sIdx + 1}</span>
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

      {hasAnyTuition && fxRates && referenceCurrency && (
        <FxAttributionFooter
          referenceCurrency={referenceCurrency}
          fxRates={fxRates}
          className="rounded-xl border border-white/[0.06] bg-[#141417] px-4 py-2.5"
        />
      )}
    </section>
  );
}
