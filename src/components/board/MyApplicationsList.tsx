"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Layers,
  MapPin,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import type { Database } from "@/lib/db/types";
import {
  computeChecklistProgress,
  getDeadlineUrgency,
  getUpcomingDeadlineAlerts,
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
  countryName: string | null;
  cityName: string | null;
  selectedProgramName: string | null;
  programs: ProgramRow[];
  checklists: ChecklistRow[];
  privateNoteBody: string;
}

function urgencyClasses(tone: DeadlineUrgency["tone"]): string {
  if (tone === "overdue") {
    return "border-rose-500/35 bg-rose-500/15 text-rose-200";
  }
  if (tone === "critical") {
    return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
  if (tone === "soon") {
    return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  }
  return "border-sky-500/30 bg-sky-500/10 text-sky-300";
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

  const allChecklistItems = items.flatMap((i) => i.checklists);
  const totalProgress = computeChecklistProgress(allChecklistItems);
  const submittedCount = items.filter(
    (i) => i.track.status === "submitted" || i.track.status === "offer_received"
  ).length;
  const upcomingAlerts = getUpcomingDeadlineAlerts(
    items.map((i) => ({
      id: i.track.id,
      universityId: i.track.university_id,
      universityName: i.track.university_name,
      status: i.track.status,
      deadline: i.track.deadline,
    })),
    30
  );
  const upcomingDeadlinesCount = items.filter((i) => {
    const urgency = getDeadlineUrgency(i.track.deadline, i.track.status);
    return urgency !== null && urgency.daysLeft >= 0 && urgency.daysLeft <= 45;
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            My Applications
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Active tracks sorted by nearest deadline.{" "}
            {notApplyingCount > 0 && (
              <span className="text-zinc-500">
                ({notApplyingCount} marked <em>Not Applying</em> excluded from active totals.)
              </span>
            )}
          </p>
        </div>

        <Link
          href="/discover"
          className="self-start rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 transition hover:bg-white sm:self-auto"
        >
          Discover Universities
        </Link>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Active Apps</span>
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {items.length}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Submitted / Offers</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {submittedCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Upcoming (≤ 45d)</span>
            <Clock className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {upcomingDeadlinesCount}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Checklist Completion</span>
            <span className="tabular-nums text-zinc-500">
              {totalProgress.done}/{totalProgress.total}
            </span>
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {totalProgress.percent}%
          </p>
          <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-zinc-950">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all"
              style={{ width: `${totalProgress.percent}%` }}
            />
          </div>
        </div>
      </div>

      {upcomingAlerts.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-100">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Upcoming &amp; Overdue Deadlines ({upcomingAlerts.length})
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {upcomingAlerts.map((alert) => (
              <Link
                key={alert.id}
                href={`/universities/${alert.universityId}`}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-zinc-950/70 px-3 py-1.5 text-xs text-zinc-100 transition hover:border-amber-400/40"
              >
                <span className="font-medium">{alert.universityName}</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums ${urgencyClasses(
                    alert.urgency.tone
                  )}`}
                >
                  {alert.urgency.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#111114] p-12 text-center">
          <Layers className="mx-auto mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">No active application tracks yet.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Shortlist a university from Discover or start your track on a Shared City Plan.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/discover"
              className="rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-white"
            >
              Browse Discover
            </Link>
            <Link
              href="/city-plans"
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              View City Plans
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((entry) => {
            const { track } = entry;
            const urgency = getDeadlineUrgency(track.deadline, track.status);
            return (
              <article
                key={track.id}
                className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset] sm:p-6"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-white/10 pb-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/universities/${track.university_id}`}
                        className="text-base font-semibold text-zinc-100 transition hover:text-indigo-300"
                      >
                        {track.university_name}
                      </Link>
                      <StatusBadge status={track.status} />
                      {urgency && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${urgencyClasses(
                            urgency.tone
                          )}`}
                        >
                          {urgency.label}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                        {entry.cityName ? `${entry.cityName}, ` : ""}
                        {entry.countryName ?? track.country_id}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                        Deadline:{" "}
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
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingItem(entry)}
                    className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Track
                  </button>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-zinc-500">Selected Degree</dt>
                    <dd className="mt-1 font-medium text-zinc-200">
                      <EmptyNull
                        value={entry.selectedProgramName}
                        onAddClick={() => setEditingItem(entry)}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Application Portal</dt>
                    <dd className="mt-1 text-zinc-200">
                      {track.portal_url ? (
                        <a
                          href={track.portal_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-300 hover:underline"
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
                    <dt className="text-zinc-500">Portal Reference ID</dt>
                    <dd className="mt-1 font-mono tabular-nums text-zinc-200">
                      <EmptyNull
                        value={track.portal_reference_id}
                        fallback="Add reference ID"
                        onAddClick={() => setEditingItem(entry)}
                      />
                    </dd>
                  </div>
                </dl>

                {track.shared_notes && (
                  <div className="mt-4 rounded-xl border border-white/10 bg-zinc-950/60 px-3.5 py-2.5 text-xs text-zinc-300">
                    <span className="font-medium text-zinc-400">Shared note: </span>
                    {track.shared_notes}
                  </div>
                )}

                <div className="mt-5 grid gap-5 lg:grid-cols-2">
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
              </article>
            );
          })}
        </div>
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
