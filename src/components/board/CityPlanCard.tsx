"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Globe2,
  MessageSquare,
  Navigation,
  Plus,
  Save,
  TrainFront,
  Trash2,
} from "lucide-react";
import { upsertMyApplication } from "@/actions/applications";
import {
  removeShortlistItem,
  updateCityPlan,
  updateShortlistItem,
} from "@/actions/shortlist";
import { StatusBadge } from "@/components/ui/Badge";
import { CoverArt } from "@/components/ui/CoverArt";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { FxAmount } from "@/components/ui/FxAmount";
import { RelocationTab } from "@/components/university/RelocationTab";
import type { ApplicationStatus, Database } from "@/lib/db/types";
import {
  APPLICATION_STATUS_LABELS,
  getDeadlineUrgency,
} from "@/lib/domain/applications";
import { computeCityMonthlyTotals } from "@/lib/domain/compare";
import type { FxRateMap } from "@/lib/fx/convert";
import { ChecklistPanel } from "./ChecklistPanel";
import { TrackDrawer } from "./TrackDrawer";

type CityPlanRow = Database["public"]["Tables"]["city_plans"]["Row"];
type ShortlistRow = Database["public"]["Tables"]["shortlist_items"]["Row"];
type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["user_applications"]["Row"];
type ChecklistRow = Database["public"]["Tables"]["application_checklists"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];
type CountryGuideRow =
  Database["public"]["Tables"]["country_relocation_guides"]["Row"];
type CityGuideRow =
  Database["public"]["Tables"]["city_relocation_guides"]["Row"];
type VisaAssessmentRow =
  Database["public"]["Tables"]["country_visa_assessments"]["Row"];
type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

export interface TuitionSnapshot {
  amount: number | null;
  currency: string | null;
}

export interface CityPlanShortlistEntry {
  shortlistItem: ShortlistRow;
  university: UniversityRow;
  programs: ProgramRow[];
  myTrack: ApplicationRow | null;
  partnerTrack: ApplicationRow | null;
  myTuition?: TuitionSnapshot | null;
  partnerTuition?: TuitionSnapshot | null;
  checklistsByAppId: Record<string, ChecklistRow[]>;
}

export interface CityPlanGroup {
  plan: CityPlanRow;
  countryName: string;
  cityName: string;
  cityImageUrl?: string | null;
  countryGuide: CountryGuideRow | null;
  cityGuide: CityGuideRow | null;
  visaAssessments: VisaAssessmentRow[];
  items: CityPlanShortlistEntry[];
}

function partnerPillClasses(slot: 1 | 2, status: ApplicationStatus | null): {
  wrapper: string;
  dot: string;
} {
  if (status === "not_applying") {
    return {
      wrapper: "border-white/[0.06] bg-[#141417] text-[#7A7A82]",
      dot: "bg-[#52525B]",
    };
  }
  if (slot === 1) {
    return {
      wrapper: "border-[#D47E52]/30 bg-[#D47E52]/12 text-[#F5F2EB]",
      dot: "bg-[#D47E52]",
    };
  }
  return {
    wrapper: "border-[#7C90B8]/30 bg-[#7C90B8]/12 text-[#F5F2EB]",
    dot: "bg-[#7C90B8]",
  };
}

export function CityPlanCard({
  group,
  profiles,
  currentUserId,
  fxRates,
  countryNamesById,
  myDisplayName,
  partnerDisplayName,
  mySlot = 1,
  partnerSlot = 2,
}: {
  group: CityPlanGroup;
  profiles: UserProfileRow[];
  currentUserId: string;
  fxRates: FxRateMap;
  countryNamesById: Record<string, string>;
  myDisplayName: string;
  partnerDisplayName: string;
  mySlot?: 1 | 2;
  partnerSlot?: 1 | 2;
}) {
  const router = useRouter();
  const [showRelocation, setShowRelocation] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [planPriority, setPlanPriority] = useState(
    group.plan.priority_rank != null ? String(group.plan.priority_rank) : ""
  );
  const [planNotes, setPlanNotes] = useState(group.plan.shared_notes ?? "");
  const [transitNotes, setTransitNotes] = useState(group.plan.campus_transit_notes ?? "");
  const [savingPlan, setSavingPlan] = useState(false);

  const [drawerEntry, setDrawerEntry] = useState<CityPlanShortlistEntry | null>(null);
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>({});
  const [editingShortlistId, setEditingShortlistId] = useState<string | null>(null);
  const [shortlistNotesDraft, setShortlistNotesDraft] = useState("");
  const [shortlistDistanceDraft, setShortlistDistanceDraft] = useState("");

  const [removingId, setRemovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  function toggleRowExpanded(shortlistId: string) {
    setExpandedRowIds((prev) => ({ ...prev, [shortlistId]: !prev[shortlistId] }));
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setSavingPlan(true);
    setActionError(null);
    const rankNum = planPriority.trim() ? Number(planPriority) : null;
    const res = await updateCityPlan({
      id: group.plan.id,
      priorityRank: rankNum && Number.isFinite(rankNum) ? rankNum : null,
      sharedNotes: planNotes.trim() || null,
      campusTransitNotes: transitNotes.trim() || null,
    });
    setSavingPlan(false);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setEditingPlan(false);
    router.refresh();
  }

  async function handleQuickMarkNotApplying(shortlistItemId: string) {
    setActionError(null);
    const res = await upsertMyApplication({
      shortlistItemId,
      status: "not_applying",
    });
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    router.refresh();
  }

  async function handleRemoveShortlist(shortlistItemId: string) {
    setRemovingId(shortlistItemId);
    setActionError(null);
    const res = await removeShortlistItem({ shortlistItemId });
    setRemovingId(null);
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    router.refresh();
  }

  async function handleSaveShortlistNotes(shortlistItemId: string) {
    setActionError(null);
    const res = await updateShortlistItem({
      id: shortlistItemId,
      sharedNotes: shortlistNotesDraft.trim() || null,
      campusDistanceNotes: shortlistDistanceDraft.trim() || null,
    });
    if (!res.ok) {
      setActionError(res.message);
      return;
    }
    setEditingShortlistId(null);
    router.refresh();
  }

  const callerProfile = profiles.find((p) => p.user_id === currentUserId);
  const referenceCurrency = callerProfile?.reference_currency ?? "USD";
  const cityTotals = computeCityMonthlyTotals(group.cityGuide);
  const playlistCoverUrl =
    group.cityImageUrl ??
    group.items.find((i) => i.university.image_url)?.university.image_url ??
    null;

  return (
    <section
      id={`city-plan-${group.plan.id}`}
      className="scroll-mt-20 overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B]"
    >
      {/* Atmospheric Spotify Playlist Hero Header */}
      <div
        className="relative border-b border-white/[0.06] p-4 sm:p-6"
        style={{
          background:
            "linear-gradient(145deg, rgba(212, 126, 82, 0.11) 0%, rgba(124, 144, 184, 0.08) 42%, rgba(24, 24, 27, 0.96) 100%)",
        }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-4 sm:items-end sm:gap-5">
            <CoverArt
              imageUrl={playlistCoverUrl}
              title={group.cityName}
              subtitle={group.countryName}
              kind="city"
              monogramSize="lg"
              className="h-24 w-24 shrink-0 rounded-2xl border border-white/[0.08] shadow-[0_12px_32px_rgba(0,0,0,0.45)] sm:h-32 sm:w-32"
            />

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {group.plan.priority_rank != null && (
                  <span className="rounded-full border border-[#D47E52]/35 bg-[#D47E52]/14 px-2.5 py-0.5 text-[11px] font-semibold text-[#F3CBB5] tabular-nums">
                    Priority #{group.plan.priority_rank}
                  </span>
                )}
                <span className="rounded-full bg-[#232327]/90 px-2.5 py-0.5 text-[11px] font-medium text-[#F5F2EB] tabular-nums">
                  {group.items.length} {group.items.length === 1 ? "school" : "schools"}
                </span>
                {group.countryGuide?.psw_duration_months != null && (
                  <span className="rounded-full border border-[#34D399]/30 bg-[#34D399]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#6EE7B7] tabular-nums">
                    PSW {group.countryGuide.psw_duration_months}m
                  </span>
                )}
              </div>

              <h2 className="font-serif-display text-2xl leading-tight font-medium tracking-[-0.015em] text-[#F5F2EB] sm:text-[28px]">
                {group.cityName},{" "}
                <span className="text-[#A3A3A8]">{group.countryName}</span>
              </h2>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3A3A8]">
                {cityTotals.sharedTotal != null ? (
                  <span>
                    Shared living:{" "}
                    <FxAmount
                      amount={cityTotals.sharedTotal}
                      currency={cityTotals.currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/mo"
                    />
                  </span>
                ) : (
                  <span className="text-[#7A7A82]">
                    Open Relocation &amp; Visa to fetch living &amp; permit rules
                  </span>
                )}
              </div>

              {!editingPlan &&
                (group.plan.shared_notes || group.plan.campus_transit_notes) && (
                  <div className="flex flex-wrap gap-2 pt-0.5 text-xs text-[#A3A3A8]">
                    {group.plan.shared_notes && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141417]/80 px-3 py-1 text-[#F5F2EB]/90">
                        <MessageSquare className="h-3 w-3 shrink-0 text-[#D47E52]" />
                        <span className="line-clamp-1">{group.plan.shared_notes}</span>
                      </span>
                    )}
                    {group.plan.campus_transit_notes && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141417]/80 px-3 py-1 text-[#C9D5EC]">
                        <TrainFront className="h-3 w-3 shrink-0 text-[#7C90B8]" />
                        <span className="line-clamp-1">
                          {group.plan.campus_transit_notes}
                        </span>
                      </span>
                    )}
                  </div>
                )}
            </div>
          </div>

          {/* Bold Playlist Pill CTAs */}
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={() => setShowRelocation((v) => !v)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                showRelocation
                  ? "bg-[#D47E52] text-[#111113]"
                  : "border border-white/[0.1] bg-[#232327] text-[#F5F2EB] hover:bg-[#2C2C32]"
              }`}
            >
              <Globe2 className="h-3.5 w-3.5" />
              <span>Relocation &amp; Visa</span>
              {showRelocation ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setEditingPlan((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141417]/90 px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#232327]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#D47E52]" />
              {editingPlan ? "Close Editor" : "City Notes & Rank"}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Relocation Guide */}
      {showRelocation && (
        <div className="border-b border-white/[0.06] bg-[#141417]/80 p-4 sm:p-6">
          <RelocationTab
            compact
            countryId={group.plan.country_id}
            countryName={group.countryName}
            cityId={group.plan.city_id}
            cityName={group.cityName}
            countryGuide={group.countryGuide}
            cityGuide={group.cityGuide}
            visaAssessments={group.visaAssessments}
            profiles={profiles}
            currentUserId={currentUserId}
            fxRates={fxRates}
            countryNamesById={countryNamesById}
          />
        </div>
      )}

      {/* Collapsible City Plan Rank & Notes Form */}
      {editingPlan && (
        <form
          onSubmit={handleSavePlan}
          className="space-y-3.5 border-b border-white/[0.06] bg-[#141417] p-4 sm:p-6"
        >
          <div className="grid gap-3.5 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                Priority Rank
              </label>
              <input
                type="number"
                min={1}
                value={planPriority}
                onChange={(e) => setPlanPriority(e.target.value)}
                placeholder="1"
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-base text-[#F5F2EB] outline-hidden focus:border-[#D47E52]/65 tabular-nums sm:text-sm"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                Campus &amp; Transit Notes
              </label>
              <input
                type="text"
                maxLength={5000}
                value={transitNotes}
                onChange={(e) => setTransitNotes(e.target.value)}
                placeholder="Commute time between campuses, transit pass details..."
                className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
              Shared Couple Notes (City Plan)
            </label>
            <textarea
              rows={2}
              maxLength={20000}
              value={planNotes}
              onChange={(e) => setPlanNotes(e.target.value)}
              placeholder="Neighborhoods, housing ideas, shared priorities..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingPlan(false)}
              className="min-h-[40px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#2C2C32]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPlan}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPlan ? "Saving..." : "Save City Plan"}
            </button>
          </div>
        </form>
      )}

      {actionError && (
        <div
          role="alert"
          className="mx-4 mt-4 rounded-xl border border-[#F87171]/35 bg-[#F87171]/12 px-3.5 py-2.5 text-xs text-[#FECACA] sm:mx-6"
        >
          {actionError}
        </div>
      )}

      {/* Spotify-Style Tracklist Header (Desktop) */}
      <div className="hidden border-b border-white/[0.06] px-6 py-2.5 text-[11px] font-medium text-[#7A7A82] lg:grid lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto] lg:items-center lg:gap-4">
        <span># &nbsp; University &amp; Degree</span>
        <span>Partner Statuses</span>
        <span>Nearest Deadline &amp; Tuition</span>
        <span className="text-right">Actions</span>
      </div>

      {/* Shortlisted Universities Tracklist */}
      <div className="divide-y divide-white/[0.06]">
        {group.items.map((entry, idx) => {
          const { shortlistItem, university, myTrack, partnerTrack, programs } = entry;
          const myProgram = programs.find((p) => p.id === myTrack?.program_id);
          const partnerProgram = programs.find((p) => p.id === partnerTrack?.program_id);
          const isRowExpanded = Boolean(expandedRowIds[shortlistItem.id]);
          const isEditingThisShortlist = editingShortlistId === shortlistItem.id;

          const myUrgency = myTrack
            ? getDeadlineUrgency(myTrack.deadline, myTrack.status)
            : null;
          const partnerUrgency = partnerTrack
            ? getDeadlineUrgency(partnerTrack.deadline, partnerTrack.status)
            : null;

          // Nearest active deadline across caller & partner (excluding not_applying)
          const activeDeadlines = [
            myTrack && myTrack.status !== "not_applying" ? myTrack.deadline : null,
            partnerTrack && partnerTrack.status !== "not_applying"
              ? partnerTrack.deadline
              : null,
          ].filter((d): d is string => Boolean(d));
          activeDeadlines.sort();
          const nearestDeadline = activeDeadlines[0] ?? null;

          const topUrgency =
            myUrgency && partnerUrgency
              ? myUrgency.daysLeft <= partnerUrgency.daysLeft
                ? myUrgency
                : partnerUrgency
              : (myUrgency ?? partnerUrgency);

          const primaryTuition =
            entry.myTuition && entry.myTuition.amount != null
              ? entry.myTuition
              : (entry.partnerTuition ?? null);

          const myPill = partnerPillClasses(mySlot, myTrack?.status ?? null);
          const partnerPill = partnerPillClasses(
            partnerSlot,
            partnerTrack?.status ?? null
          );

          return (
            <div key={shortlistItem.id} className="transition hover:bg-[#232327]/40">
              <div className="flex flex-col gap-3.5 p-4 sm:px-6 sm:py-4 lg:grid lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_auto] lg:items-center lg:gap-4">
                {/* Col 1: Track Number + Square CoverArt + School & Degree */}
                <div className="flex min-w-0 items-center gap-3">
                  <span className="hidden w-5 shrink-0 text-xs text-[#7A7A82] tabular-nums lg:inline-block">
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  <Link
                    href={`/universities/${university.id}`}
                    className="shrink-0 overflow-hidden rounded-xl border border-white/[0.06]"
                  >
                    <CoverArt
                      imageUrl={university.image_url}
                      title={university.name}
                      kind="university"
                      monogramSize="sm"
                      overlayGradient={false}
                      className="h-12 w-12"
                    />
                  </Link>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <Link
                      href={`/universities/${university.id}`}
                      className="block truncate text-sm font-semibold text-[#F5F2EB] transition hover:text-[#D47E52]"
                    >
                      {university.name}
                    </Link>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A3A3A8]">
                      <span className="truncate">
                        {myProgram?.name ?? partnerProgram?.name ?? (
                          <EmptyNull
                            value={null}
                            fallback="Not found — add manually"
                            onAddClick={() => setDrawerEntry(entry)}
                          />
                        )}
                      </span>

                      {shortlistItem.campus_distance_notes && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#141417] px-2 py-0.5 text-[11px] text-[#C9D5EC]">
                          <Navigation className="h-2.5 w-2.5 text-[#7C90B8]" />
                          <span className="max-w-[140px] truncate">
                            {shortlistItem.campus_distance_notes}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Col 2: Side-by-Side Shabih & Shifa Partner Status Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {myTrack ? (
                    <button
                      type="button"
                      onClick={() => setDrawerEntry(entry)}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:opacity-90 ${myPill.wrapper}`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${myPill.dot}`} />
                      <span className="font-semibold">{myDisplayName}:</span>
                      <span>{APPLICATION_STATUS_LABELS[myTrack.status]}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDrawerEntry(entry)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-dashed border-[#D47E52]/45 bg-[#D47E52]/10 px-2.5 py-1 text-[11px] font-medium text-[#F5F2EB] transition hover:bg-[#D47E52]/20"
                    >
                      <Plus className="h-3 w-3 text-[#D47E52]" />
                      <span>{myDisplayName}: Start Track</span>
                    </button>
                  )}

                  <span
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      partnerTrack
                        ? partnerPill.wrapper
                        : "border-white/[0.06] bg-[#141417] text-[#7A7A82]"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        partnerTrack ? partnerPill.dot : "bg-[#52525B]"
                      }`}
                    />
                    <span className="font-semibold">{partnerDisplayName}:</span>
                    <span>
                      {partnerTrack
                        ? APPLICATION_STATUS_LABELS[partnerTrack.status]
                        : "No track"}
                    </span>
                  </span>
                </div>

                {/* Col 3: Tabular Deadline & Tuition */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs lg:flex-col lg:items-start lg:justify-center lg:gap-1">
                  <div className="flex items-center gap-1.5 tabular-nums">
                    {nearestDeadline ? (
                      <span className="font-medium text-[#F5F2EB]">{nearestDeadline}</span>
                    ) : (
                      <EmptyNull
                        value={null}
                        fallback="Set deadline"
                        onAddClick={() => setDrawerEntry(entry)}
                      />
                    )}

                    {topUrgency && (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                          topUrgency.tone === "overdue" || topUrgency.tone === "critical"
                            ? "border-[#F87171]/35 bg-[#F87171]/16 text-[#FECACA]"
                            : "border-[#F59E0B]/35 bg-[#F59E0B]/16 text-[#FDE68A]"
                        }`}
                      >
                        {topUrgency.label}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#A3A3A8] tabular-nums">
                    <FxAmount
                      amount={primaryTuition?.amount ?? null}
                      currency={primaryTuition?.currency ?? null}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/yr"
                      maximumFractionDigits={0}
                    />
                  </div>
                </div>

                {/* Col 4: Primary Track Action + Expand Toggle */}
                <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                  <button
                    type="button"
                    onClick={() => setDrawerEntry(entry)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#D47E52]" />
                    <span>{myTrack ? "Edit Track" : "Start Track"}</span>
                  </button>

                  <button
                    type="button"
                    aria-expanded={isRowExpanded}
                    onClick={() => toggleRowExpanded(shortlistItem.id)}
                    className={`inline-flex min-h-[40px] items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                      isRowExpanded
                        ? "border-[#D47E52]/35 bg-[#D47E52]/14 text-[#F5F2EB]"
                        : "border-white/[0.06] bg-[#141417] text-[#A3A3A8] hover:bg-[#232327] hover:text-[#F5F2EB]"
                    }`}
                  >
                    <span>Details</span>
                    {isRowExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Progressive-Disclosure Dual-Track & Shared Notes Panel */}
              {isRowExpanded && (
                <div className="space-y-4 border-t border-white/[0.06] bg-[#141417]/65 px-4 py-4 sm:px-6 sm:py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3A3A8]">
                      {shortlistItem.shared_notes ? (
                        <span>Shared note: {shortlistItem.shared_notes}</span>
                      ) : (
                        <span className="text-[#7A7A82]">
                          No shared university note yet
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingThisShortlist) {
                            setEditingShortlistId(null);
                          } else {
                            setEditingShortlistId(shortlistItem.id);
                            setShortlistNotesDraft(shortlistItem.shared_notes ?? "");
                            setShortlistDistanceDraft(
                              shortlistItem.campus_distance_notes ?? ""
                            );
                          }
                        }}
                        className="min-h-[36px] rounded-full border border-white/[0.08] bg-[#18181B] px-3 py-1 text-xs font-medium text-[#F5F2EB] hover:bg-[#232327]"
                      >
                        {isEditingThisShortlist ? "Cancel" : "Edit Shared Notes"}
                      </button>

                      <button
                        type="button"
                        disabled={removingId === shortlistItem.id}
                        onClick={() => void handleRemoveShortlist(shortlistItem.id)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#F87171]/30 bg-[#F87171]/12 px-3 py-1 text-xs font-medium text-[#FECACA] hover:bg-[#F87171]/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        {removingId === shortlistItem.id ? "Removing..." : "Remove"}
                      </button>
                    </div>
                  </div>

                  {isEditingThisShortlist && (
                    <div className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-3.5">
                      <input
                        type="text"
                        value={shortlistDistanceDraft}
                        onChange={(e) => setShortlistDistanceDraft(e.target.value)}
                        placeholder="Campus distance / neighborhood notes..."
                        className="min-h-[40px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3 py-1.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:text-xs"
                      />
                      <textarea
                        rows={2}
                        value={shortlistNotesDraft}
                        onChange={(e) => setShortlistNotesDraft(e.target.value)}
                        placeholder="Shared couple notes on this university..."
                        className="w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3 py-1.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:text-xs"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleSaveShortlistNotes(shortlistItem.id)}
                          className="min-h-[36px] rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] hover:bg-[#E08B60]"
                        >
                          Save Notes
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 md:grid-cols-2">
                    {/* Caller's Independent Track */}
                    <div
                      className={`space-y-3 rounded-2xl border bg-[#18181B] p-4 ${
                        mySlot === 1
                          ? "border-[#D47E52]/22"
                          : "border-[#7C90B8]/22"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              mySlot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]"
                            }`}
                          />
                          {myDisplayName}{" "}
                          <span className="font-normal text-[#A3A3A8]">(You)</span>
                        </span>

                        {myTrack ? (
                          <StatusBadge status={myTrack.status} compact />
                        ) : (
                          <span className="text-xs italic text-[#7A7A82]">
                            No track yet
                          </span>
                        )}
                      </div>

                      {myTrack ? (
                        <div className="space-y-3 text-xs">
                          <div className="space-y-1 text-[#A3A3A8]">
                            <p>
                              Degree:{" "}
                              <EmptyNull
                                value={myProgram?.name ?? null}
                                onAddClick={() => setDrawerEntry(entry)}
                              />
                            </p>
                            <p className="tabular-nums">
                              Intake:{" "}
                              <EmptyNull
                                value={myTrack.target_intake}
                                fallback="Set intake"
                                onAddClick={() => setDrawerEntry(entry)}
                              />{" "}
                              · Deadline:{" "}
                              <EmptyNull
                                value={myTrack.deadline}
                                fallback="Set deadline"
                                onAddClick={() => setDrawerEntry(entry)}
                              />
                            </p>
                          </div>

                          <ChecklistPanel
                            applicationId={myTrack.id}
                            items={entry.checklistsByAppId[myTrack.id] ?? []}
                            editable={true}
                          />

                          <button
                            type="button"
                            onClick={() => setDrawerEntry(entry)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
                          >
                            <Edit3 className="h-3.5 w-3.5 text-[#D47E52]" />
                            Open Track Sheet
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setDrawerEntry(entry)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
                          >
                            <Plus className="h-3.5 w-3.5 stroke-[2.4]" />
                            Start My Track
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleQuickMarkNotApplying(shortlistItem.id)
                            }
                            className="min-h-[40px] rounded-full border border-white/[0.08] bg-[#141417] px-3.5 py-1.5 text-xs font-medium text-[#A3A3A8] transition hover:bg-[#232327] hover:text-[#F5F2EB]"
                          >
                            Mark Not Applying
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Partner's Independent Track (Read-Only) */}
                    <div
                      className={`space-y-3 rounded-2xl border bg-[#18181B] p-4 ${
                        partnerSlot === 1
                          ? "border-[#D47E52]/22"
                          : "border-[#7C90B8]/22"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              partnerSlot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]"
                            }`}
                          />
                          {partnerDisplayName}
                        </span>

                        {partnerTrack ? (
                          <StatusBadge status={partnerTrack.status} compact />
                        ) : (
                          <span className="text-xs italic text-[#7A7A82]">
                            No track yet
                          </span>
                        )}
                      </div>

                      {partnerTrack ? (
                        <div className="space-y-3 text-xs">
                          <div className="space-y-1 text-[#A3A3A8]">
                            <p>
                              Degree: <EmptyNull value={partnerProgram?.name ?? null} />
                            </p>
                            <p className="tabular-nums">
                              Intake: <EmptyNull value={partnerTrack.target_intake} /> ·
                              Deadline: <EmptyNull value={partnerTrack.deadline} />
                            </p>
                            {partnerTrack.shared_notes && (
                              <p className="rounded-xl border border-white/[0.06] bg-[#141417] p-2.5 text-[#F5F2EB]/90">
                                {partnerTrack.shared_notes}
                              </p>
                            )}
                          </div>

                          <ChecklistPanel
                            applicationId={partnerTrack.id}
                            items={entry.checklistsByAppId[partnerTrack.id] ?? []}
                            editable={false}
                          />
                        </div>
                      ) : (
                        <p className="text-xs text-[#7A7A82]">
                          {partnerDisplayName} has not started a track for this university
                          yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {drawerEntry && (
        <TrackDrawer
          open={Boolean(drawerEntry)}
          onClose={() => setDrawerEntry(null)}
          shortlistItemId={drawerEntry.shortlistItem.id}
          universityId={drawerEntry.university.id}
          universityName={drawerEntry.university.name}
          programs={drawerEntry.programs}
          existingTrack={drawerEntry.myTrack}
          onSaved={() => router.refresh()}
        />
      )}
    </section>
  );
}
