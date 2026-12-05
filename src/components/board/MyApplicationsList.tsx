"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Edit3, ExternalLink, MapPin } from "lucide-react";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import type { Database } from "@/lib/db/types";
import { computeChecklistProgress } from "@/lib/domain/applications";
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">My Applications</h1>
          <p className="mt-1 text-sm text-slate-500">
            Your active application tracks sorted by nearest deadline.{" "}
            {notApplyingCount > 0 && (
              <span>
                ({notApplyingCount} track{notApplyingCount === 1 ? "" : "s"} marked{" "}
                <em>Not Applying</em> hidden from active totals.)
              </span>
            )}
          </p>
        </div>

        <Link
          href="/discover"
          className="self-start rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:self-auto"
        >
          Discover Universities
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Active Applications</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{items.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Submitted / Offers</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{submittedCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Overall Checklist Progress</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{totalProgress.percent}%</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No active application tracks yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Shortlist a university from Discover or start your track on a Shared City Plan.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link
              href="/discover"
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Browse Discover
            </Link>
            <Link
              href="/city-plans"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
            >
              View City Plans
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {items.map((entry) => {
            const { track } = entry;
            return (
              <article
                key={track.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/universities/${track.university_id}`}
                        className="text-lg font-semibold text-slate-900 hover:underline"
                      >
                        {track.university_name}
                      </Link>
                      <StatusBadge status={track.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {entry.cityName ? `${entry.cityName}, ` : ""}
                        {entry.countryName ?? track.country_id}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Deadline: <EmptyNull value={track.deadline} fallback="No deadline set" />
                      </span>
                      <span>
                        Intake: <EmptyNull value={track.target_intake} fallback="Not set" />
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setEditingItem(entry)}
                    className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Track
                  </button>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Selected Degree</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      <EmptyNull value={entry.selectedProgramName} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Application Portal</dt>
                    <dd className="mt-0.5 text-slate-800">
                      {track.portal_url ? (
                        <a
                          href={track.portal_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline"
                        >
                          Open portal <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <EmptyNull value={null} />
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Portal Reference ID</dt>
                    <dd className="mt-0.5 font-mono text-slate-800">
                      <EmptyNull value={track.portal_reference_id} fallback="Not recorded" />
                    </dd>
                  </div>
                </dl>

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
