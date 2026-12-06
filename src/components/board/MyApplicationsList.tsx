"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Edit3,
  ExternalLink,
  MapPin,
  Plus,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/Badge";
import { CoverArt } from "@/components/ui/CoverArt";
import { EmptyNull } from "@/components/ui/EmptyNull";
import type { Database } from "@/lib/db/types";
import {
  computeChecklistProgress,
  getDeadlineUrgency,
  type DeadlineUrgency,
} from "@/lib/domain/applications";
import { ChecklistPanel } from "./ChecklistPanel";
import { PrivateNotesBox } from "./PrivateNotesBox";
import { TrackDrawer } from "./TrackDrawer";

type ActiveAppViewRow = Database["public"]["Views"]["my_active_applications"]["Row"];
type ChecklistRow = Database["public"]["Tables"]["application_checklists"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];

export interface EnrichedActiveApplication {
  track: ActiveAppViewRow;
  universityImageUrl?: string | null;
  cityImageUrl?: string | null;
  countryName: string | null;
  cityName: string | null;
  selectedProgramName: string | null;
  programs: ProgramRow[];
  checklists: ChecklistRow[];
  privateNoteBody: string;
}

type StatusSlice =
  | "all"
  | "in_progress"
  | "researching"
  | "not_started"
  | "submitted_offers"
  | "other";

function urgencyPillClasses(tone: DeadlineUrgency["tone"]): string {
  if (tone === "overdue" || tone === "critical") {
    return "border-[#F87171]/35 bg-[#F87171]/16 text-[#FECACA]";
  }
  if (tone === "soon") {
    return "border-[#F59E0B]/35 bg-[#F59E0B]/16 text-[#FDE68A]";
  }
  return "border-[#7C90B8]/35 bg-[#7C90B8]/16 text-[#DCE5F5]";
}

export function MyApplicationsList({
  items,
  notApplyingCount,
}: {
  items: EnrichedActiveApplication[];
  notApplyingCount: number;
}) {
  const router = useRouter();
  const [editingItem, setEditingItem] = useState<EnrichedActiveApplication | null>(null);
  const [statusSlice, setStatusSlice] = useState<StatusSlice>("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    items[0] ? { [items[0].track.id]: true } : {}
  );

  function toggleExpanded(appId: string) {
    setExpandedIds((prev) => ({ ...prev, [appId]: !prev[appId] }));
  }

  const allChecklistItems = useMemo(() => items.flatMap((i) => i.checklists), [items]);
  const totalProgress = useMemo(
    () => computeChecklistProgress(allChecklistItems),
    [allChecklistItems]
  );

  const submittedCount = useMemo(
    () =>
      items.filter(
        (i) => i.track.status === "submitted" || i.track.status === "offer_received"
      ).length,
    [items]
  );

  const upcomingCount = useMemo(
    () =>
      items.filter((i) => {
        const u = getDeadlineUrgency(i.track.deadline, i.track.status);
        return u !== null && u.daysLeft <= 45;
      }).length,
    [items]
  );

  // Horizontal Netflix-style shelf: tracks with active deadline urgency or set deadlines
  const deadlineShelfItems = useMemo(() => {
    const withUrgency = items
      .map((entry) => ({
        entry,
        urgency: getDeadlineUrgency(entry.track.deadline, entry.track.status),
      }))
      .filter((x) => x.urgency !== null || Boolean(x.entry.track.deadline));

    withUrgency.sort((a, b) => {
      if (a.urgency && b.urgency) return a.urgency.daysLeft - b.urgency.daysLeft;
      if (a.urgency) return -1;
      if (b.urgency) return 1;
      return (a.entry.track.deadline ?? "").localeCompare(b.entry.track.deadline ?? "");
    });

    return withUrgency.slice(0, 8);
  }, [items]);

  const filterChips = useMemo(() => {
    const counts = {
      all: items.length,
      in_progress: items.filter((i) => i.track.status === "in_progress").length,
      researching: items.filter((i) => i.track.status === "researching").length,
      not_started: items.filter((i) => i.track.status === "not_started").length,
      submitted_offers: items.filter(
        (i) => i.track.status === "submitted" || i.track.status === "offer_received"
      ).length,
      other: items.filter(
        (i) => i.track.status === "waitlisted" || i.track.status === "rejected"
      ).length,
    };

    return [
      { id: "all" as const, label: "All Active", count: counts.all },
      { id: "in_progress" as const, label: "In Progress", count: counts.in_progress },
      { id: "researching" as const, label: "Researching", count: counts.researching },
      { id: "not_started" as const, label: "Not Started", count: counts.not_started },
      {
        id: "submitted_offers" as const,
        label: "Submitted & Offers",
        count: counts.submitted_offers,
      },
      ...(counts.other > 0
        ? [{ id: "other" as const, label: "Waitlisted / Closed", count: counts.other }]
        : []),
    ];
  }, [items]);

  const visibleItems = useMemo(() => {
    if (statusSlice === "all") return items;
    if (statusSlice === "submitted_offers") {
      return items.filter(
        (i) => i.track.status === "submitted" || i.track.status === "offer_received"
      );
    }
    if (statusSlice === "other") {
      return items.filter(
        (i) => i.track.status === "waitlisted" || i.track.status === "rejected"
      );
    }
    return items.filter((i) => i.track.status === statusSlice);
  }, [items, statusSlice]);

  return (
    <div className="space-y-7">
      {/* Editorial Header + Inline Live Summary Strip */}
      <header className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <h1 className="font-serif-display text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-[32px]">
              My Applications
            </h1>
            <p className="max-w-[65ch] text-sm text-[#A3A3A8]">
              Active degree tracks ordered by nearest deadline.
              {notApplyingCount > 0 && (
                <span className="text-[#7A7A82]">
                  {" "}
                  ({notApplyingCount} marked <em>Not Applying</em> excluded from active
                  totals.)
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <Link
              href="/city-plans"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181B] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#232327]"
            >
              Shared City Plans
            </Link>
            <Link
              href="/discover"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.4]" />
              Discover Universities
            </Link>
          </div>
        </div>

        {/* Inline Status Strip (Replaces generic 4-box SaaS KPI grid) */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/[0.06] bg-[#18181B] px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#232327] px-3 py-1 font-medium text-[#F5F2EB] tabular-nums">
            <span className="h-2 w-2 rounded-full bg-[#D47E52]" />
            {items.length} Active {items.length === 1 ? "Track" : "Tracks"}
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141417] px-3 py-1 text-[#A3A3A8] tabular-nums">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
            <strong className="font-semibold text-[#F5F2EB]">{submittedCount}</strong>{" "}
            Submitted / Offers
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141417] px-3 py-1 text-[#A3A3A8] tabular-nums">
            <Clock className="h-3.5 w-3.5 text-[#F59E0B]" />
            <strong className="font-semibold text-[#F5F2EB]">{upcomingCount}</strong> Due
            ≤ 45d
          </span>

          <div className="ml-auto flex min-w-[170px] flex-1 items-center justify-end gap-2.5 sm:flex-initial">
            <span className="text-[#A3A3A8] tabular-nums">
              Checklist{" "}
              <strong className="font-semibold text-[#F5F2EB]">
                {totalProgress.done}/{totalProgress.total}
              </strong>{" "}
              ({totalProgress.percent}%)
            </span>
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#141417]">
              <div
                className="h-full rounded-full bg-[#34D399] transition-all"
                style={{ width: `${totalProgress.percent}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Netflix-Style Horizontal Snap Shelf: Deadlines on Deck */}
      {deadlineShelfItems.length > 0 && (
        <section aria-label="Deadlines on deck" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[#F5F2EB]">
              Deadlines on Deck
            </h2>
            <span className="text-xs text-[#7A7A82] tabular-nums">
              {deadlineShelfItems.length}{" "}
              {deadlineShelfItems.length === 1 ? "scheduled track" : "scheduled tracks"}
            </span>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {deadlineShelfItems.map(({ entry, urgency }) => {
              const { track } = entry;
              const progress = computeChecklistProgress(entry.checklists);
              return (
                <div
                  key={`shelf-${track.id}`}
                  className="group relative flex w-[264px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B] transition hover:border-white/[0.14] sm:w-[288px]"
                >
                  <div className="relative h-32 w-full overflow-hidden">
                    <CoverArt
                      imageUrl={entry.universityImageUrl ?? entry.cityImageUrl}
                      title={track.university_name}
                      subtitle={entry.cityName ?? entry.countryName}
                      kind="university"
                      monogramSize="md"
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#18181B] via-[#18181B]/35 to-black/25"
                    />

                    <div className="absolute top-2.5 right-2.5 left-2.5 z-30 flex items-center justify-between gap-2">
                      {urgency ? (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md tabular-nums ${urgencyPillClasses(
                            urgency.tone
                          )}`}
                        >
                          {urgency.label}
                        </span>
                      ) : (
                        <span />
                      )}
                      <StatusBadge status={track.status} compact />
                    </div>

                    <div className="absolute right-3 bottom-2.5 left-3 z-30">
                      <Link
                        href={`/universities/${track.university_id}`}
                        className="line-clamp-1 text-sm font-semibold text-[#F5F2EB] hover:underline"
                      >
                        {track.university_name}
                      </Link>
                      <p className="truncate text-[11px] text-[#A3A3A8]">
                        {entry.cityName ? `${entry.cityName}, ` : ""}
                        {entry.countryName ?? track.country_id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#F5F2EB] tabular-nums">
                        {track.deadline}
                      </p>
                      <p className="truncate text-[11px] text-[#7A7A82] tabular-nums">
                        Checklist {progress.done}/{progress.total}
                        {track.target_intake ? ` · ${track.target_intake}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingItem(entry)}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-[#232327] px-3 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
                    >
                      <Edit3 className="h-3 w-3 text-[#D47E52]" />
                      Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#18181B] px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#232327] text-[#D47E52]">
            <Compass className="h-5 w-5" />
          </div>
          <p className="text-base font-semibold text-[#F5F2EB]">
            No active application tracks yet
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#A3A3A8]">
            Shortlist a university from Discover or start your track on a Shared City Plan
            to track deadlines, checklists, and private notes here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <Link
              href="/discover"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#D47E52] px-5 py-2.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
            >
              Browse Discover
            </Link>
            <Link
              href="/city-plans"
              className="inline-flex min-h-[44px] items-center rounded-full border border-white/[0.08] bg-[#232327] px-5 py-2.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
            >
              Open City Plans
            </Link>
          </div>
        </div>
      ) : (
        <section className="space-y-4" aria-label="Application tracklist">
          {/* Horizontal Swipe Filter Pills */}
          <div
            role="tablist"
            aria-label="Filter applications by status"
            className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          >
            {filterChips.map((chip) => {
              const selected = statusSlice === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setStatusSlice(chip.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                    selected
                      ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                      : "border-white/[0.06] bg-[#18181B] font-medium text-[#A3A3A8] hover:bg-[#232327] hover:text-[#F5F2EB]"
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      selected
                        ? "bg-[#111113]/15 text-[#111113]"
                        : "bg-[#232327] text-[#A3A3A8]"
                    }`}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>

          {visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-8 text-center">
              <p className="text-sm font-medium text-[#F5F2EB]">
                No tracks in this status filter
              </p>
              <button
                type="button"
                onClick={() => setStatusSlice("all")}
                className="mt-3 inline-flex min-h-[40px] items-center rounded-full bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] hover:bg-[#2C2C32]"
              >
                Show all active tracks
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleItems.map((entry) => {
                const { track } = entry;
                const urgency = getDeadlineUrgency(track.deadline, track.status);
                const progress = computeChecklistProgress(entry.checklists);
                const isExpanded = Boolean(expandedIds[track.id]);

                return (
                  <article
                    key={track.id}
                    className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B] transition hover:border-white/[0.1]"
                  >
                    {/* Spotify-Style Tracklist Row */}
                    <div className="flex flex-col gap-3.5 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                      <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                        <Link
                          href={`/universities/${track.university_id}`}
                          className="shrink-0 overflow-hidden rounded-xl border border-white/[0.06]"
                        >
                          <CoverArt
                            imageUrl={entry.universityImageUrl ?? entry.cityImageUrl}
                            title={track.university_name}
                            kind="university"
                            monogramSize="sm"
                            overlayGradient={false}
                            className="h-14 w-14"
                          />
                        </Link>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              href={`/universities/${track.university_id}`}
                              className="text-base font-semibold tracking-tight text-[#F5F2EB] transition hover:text-[#D47E52]"
                            >
                              {track.university_name}
                            </Link>
                            <StatusBadge status={track.status} compact />
                            {urgency && (
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${urgencyPillClasses(
                                  urgency.tone
                                )}`}
                              >
                                {urgency.label}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A3A3A8]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[#7A7A82]" />
                              {entry.cityName ? `${entry.cityName}, ` : ""}
                              {entry.countryName ?? track.country_id}
                            </span>

                            <span className="text-[#F5F2EB]/90">
                              <EmptyNull
                                value={entry.selectedProgramName}
                                onAddClick={() => setEditingItem(entry)}
                              />
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-[#A3A3A8]">
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Calendar className="h-3.5 w-3.5 text-[#7A7A82]" />
                              <EmptyNull
                                value={track.deadline}
                                fallback="Set deadline"
                                onAddClick={() => setEditingItem(entry)}
                              />
                            </span>

                            <span>
                              Intake:{" "}
                              <EmptyNull
                                value={track.target_intake}
                                fallback="Set intake"
                                onAddClick={() => setEditingItem(entry)}
                              />
                            </span>

                            <span className="inline-flex items-center gap-1.5 tabular-nums">
                              <span>
                                Checklist {progress.done}/{progress.total}
                              </span>
                              <span className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-[#141417]">
                                <span
                                  className="block h-full rounded-full bg-[#34D399]"
                                  style={{ width: `${progress.percent}%` }}
                                />
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end">
                        {track.portal_url && (
                          <a
                            href={track.portal_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141417] px-3.5 py-1.5 text-xs font-medium text-[#C9D5EC] transition hover:bg-[#232327] hover:text-[#F5F2EB]"
                          >
                            Portal
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setEditingItem(entry)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#D47E52]" />
                          Edit Track
                        </button>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleExpanded(track.id)}
                          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                            isExpanded
                              ? "border-[#D47E52]/35 bg-[#D47E52]/14 text-[#F5F2EB]"
                              : "border-white/[0.06] bg-[#141417] text-[#A3A3A8] hover:bg-[#232327] hover:text-[#F5F2EB]"
                          }`}
                        >
                          <span>Checklist &amp; Notes</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Progressive Disclosure Workspace Panel */}
                    {isExpanded && (
                      <div className="space-y-4 border-t border-white/[0.06] bg-[#141417]/55 p-4 sm:p-5">
                        <dl className="grid gap-3 rounded-xl border border-white/[0.06] bg-[#141417] p-3.5 text-xs sm:grid-cols-3">
                          <div>
                            <dt className="text-[#7A7A82]">Selected Degree</dt>
                            <dd className="mt-1 font-medium text-[#F5F2EB]">
                              <EmptyNull
                                value={entry.selectedProgramName}
                                onAddClick={() => setEditingItem(entry)}
                              />
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[#7A7A82]">Application Portal</dt>
                            <dd className="mt-1 text-[#F5F2EB]">
                              {track.portal_url ? (
                                <a
                                  href={track.portal_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#C9D5EC] hover:text-[#F5F2EB] hover:underline"
                                >
                                  Open portal <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                <EmptyNull
                                  value={null}
                                  onAddClick={() => setEditingItem(entry)}
                                />
                              )}
                            </dd>
                          </div>

                          <div>
                            <dt className="text-[#7A7A82]">Portal Reference ID</dt>
                            <dd className="mt-1 font-mono tabular-nums text-[#F5F2EB]">
                              <EmptyNull
                                value={track.portal_reference_id}
                                fallback="Not found — add manually"
                                onAddClick={() => setEditingItem(entry)}
                              />
                            </dd>
                          </div>
                        </dl>

                        {track.shared_notes && (
                          <div className="rounded-xl border border-white/[0.06] bg-[#141417] px-3.5 py-2.5 text-xs text-[#F5F2EB]/90">
                            <span className="font-medium text-[#A3A3A8]">
                              Shared note:{" "}
                            </span>
                            {track.shared_notes}
                          </div>
                        )}

                        <div className="grid gap-4 lg:grid-cols-2">
                          <ChecklistPanel
                            applicationId={track.id}
                            items={entry.checklists}
                            editable={true}
                          />
                          <PrivateNotesBox
                            applicationId={track.id}
                            initialBody={entry.privateNoteBody}
                          />
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {editingItem && (
        <TrackDrawer
          open={Boolean(editingItem)}
          onClose={() => setEditingItem(null)}
          shortlistItemId={editingItem.track.shortlist_item_id}
          universityId={editingItem.track.university_id}
          universityName={editingItem.track.university_name}
          programs={editingItem.programs}
          existingTrack={editingItem.track}
          onSaved={() => router.refresh()}
        />
      )}
    </div>
  );
}
