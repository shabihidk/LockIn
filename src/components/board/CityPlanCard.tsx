"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, MapPin, Plus, Save, Trash2 } from "lucide-react";
import { upsertMyApplication } from "@/actions/applications";
import {
  removeShortlistItem,
  updateCityPlan,
  updateShortlistItem,
} from "@/actions/shortlist";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import type { Database } from "@/lib/db/types";
import { ChecklistPanel } from "./ChecklistPanel";
import { TrackDrawer } from "./TrackDrawer";

type CityPlanRow = Database["public"]["Tables"]["city_plans"]["Row"];
type ShortlistRow = Database["public"]["Tables"]["shortlist_items"]["Row"];
type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["user_applications"]["Row"];
type ChecklistRow = Database["public"]["Tables"]["application_checklists"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];

export interface CityPlanShortlistEntry {
  shortlistItem: ShortlistRow;
  university: UniversityRow;
  programs: ProgramRow[];
  myTrack: ApplicationRow | null;
  partnerTrack: ApplicationRow | null;
  checklistsByAppId: Record<string, ChecklistRow[]>;
}

export interface CityPlanGroup {
  plan: CityPlanRow;
  countryName: string;
  cityName: string;
  items: CityPlanShortlistEntry[];
}

export function CityPlanCard({
  group,
  myDisplayName,
  partnerDisplayName,
}: {
  group: CityPlanGroup;
  myDisplayName: string;
  partnerDisplayName: string;
}) {
  const router = useRouter();
  const [editingPlan, setEditingPlan] = useState(false);
  const [planPriority, setPlanPriority] = useState(
    group.plan.priority_rank != null ? String(group.plan.priority_rank) : ""
  );
  const [planNotes, setPlanNotes] = useState(group.plan.shared_notes ?? "");
  const [transitNotes, setTransitNotes] = useState(group.plan.campus_transit_notes ?? "");
  const [savingPlan, setSavingPlan] = useState(false);

  const [drawerEntry, setDrawerEntry] = useState<CityPlanShortlistEntry | null>(null);
  const [editingShortlistId, setEditingShortlistId] = useState<string | null>(null);
  const [shortlistNotesDraft, setShortlistNotesDraft] = useState("");
  const [shortlistDistanceDraft, setShortlistDistanceDraft] = useState("");

  const [removingId, setRemovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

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

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-500" />
            <h2 className="text-lg font-semibold text-slate-900">
              {group.cityName}, {group.countryName}
            </h2>
            {group.plan.priority_rank != null && (
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-medium text-white">
                Priority #{group.plan.priority_rank}
              </span>
            )}
          </div>
          {!editingPlan && (
            <div className="mt-2 space-y-1 text-xs text-slate-600">
              <p>
                <strong>Shared City Notes:</strong>{" "}
                <EmptyNull value={group.plan.shared_notes} fallback="None yet" />
              </p>
              <p>
                <strong>Campus / Transit Notes:</strong>{" "}
                <EmptyNull value={group.plan.campus_transit_notes} fallback="None yet" />
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setEditingPlan((v) => !v)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Edit3 className="h-3.5 w-3.5" />
          {editingPlan ? "Cancel" : "Edit City Plan"}
        </button>
      </div>

      {editingPlan && (
        <form onSubmit={handleSavePlan} className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Priority Rank</label>
              <input
                type="number"
                min={1}
                value={planPriority}
                onChange={(e) => setPlanPriority(e.target.value)}
                placeholder="1"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Campus / Transit Notes
              </label>
              <input
                type="text"
                maxLength={5000}
                value={transitNotes}
                onChange={(e) => setTransitNotes(e.target.value)}
                placeholder="Commute time between campuses, transit pass notes..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Shared Couple Notes (City Plan)
            </label>
            <textarea
              rows={2}
              maxLength={20000}
              value={planNotes}
              onChange={(e) => setPlanNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingPlan}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPlan ? "Saving..." : "Save City Plan"}
            </button>
          </div>
        </form>
      )}

      {actionError && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          {actionError}
        </div>
      )}

      <div className="mt-5 space-y-4">
        {group.items.map((entry) => {
          const { shortlistItem, university, myTrack, partnerTrack, programs } = entry;
          const myProgram = programs.find((p) => p.id === myTrack?.program_id);
          const partnerProgram = programs.find((p) => p.id === partnerTrack?.program_id);
          const isEditingThisShortlist = editingShortlistId === shortlistItem.id;

          return (
            <div
              key={shortlistItem.id}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                  <Link
                    href={`/universities/${university.id}`}
                    className="text-base font-semibold text-slate-900 hover:underline"
                  >
                    {university.name}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    Shared note: <EmptyNull value={shortlistItem.shared_notes} fallback="None" /> ·
                    Distance: <EmptyNull value={shortlistItem.campus_distance_notes} fallback="None" />
                  </p>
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
                        setShortlistDistanceDraft(shortlistItem.campus_distance_notes ?? "");
                      }
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {isEditingThisShortlist ? "Cancel" : "Shared Notes"}
                  </button>

                  <button
                    type="button"
                    disabled={removingId === shortlistItem.id}
                    onClick={() => void handleRemoveShortlist(shortlistItem.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    {removingId === shortlistItem.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              </div>

              {isEditingThisShortlist && (
                <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                  <input
                    type="text"
                    value={shortlistDistanceDraft}
                    onChange={(e) => setShortlistDistanceDraft(e.target.value)}
                    placeholder="Campus distance / neighborhood notes..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={shortlistNotesDraft}
                    onChange={(e) => setShortlistNotesDraft(e.target.value)}
                    placeholder="Collaborative university notes..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveShortlistNotes(shortlistItem.id)}
                      className="rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white"
                    >
                      Save Notes
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {/* Caller's independent track */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {myDisplayName} (You)
                    </span>
                    {myTrack ? (
                      <StatusBadge status={myTrack.status} />
                    ) : (
                      <span className="text-xs italic text-slate-400">No track yet</span>
                    )}
                  </div>

                  {myTrack ? (
                    <div className="space-y-3 text-xs">
                      <div className="space-y-1 text-slate-600">
                        <p>
                          Degree: <EmptyNull value={myProgram?.name ?? null} />
                        </p>
                        <p>
                          Intake: <EmptyNull value={myTrack.target_intake} /> · Deadline:{" "}
                          <EmptyNull value={myTrack.deadline} />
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
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit My Track
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setDrawerEntry(entry)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Start My Track
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickMarkNotApplying(shortlistItem.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Mark Not Applying
                      </button>
                    </div>
                  )}
                </div>

                {/* Partner's independent track (strictly read-only) */}
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {partnerDisplayName}
                    </span>
                    {partnerTrack ? (
                      <StatusBadge status={partnerTrack.status} />
                    ) : (
                      <span className="text-xs italic text-slate-400">No track yet</span>
                    )}
                  </div>

                  {partnerTrack ? (
                    <div className="space-y-3 text-xs">
                      <div className="space-y-1 text-slate-600">
                        <p>
                          Degree: <EmptyNull value={partnerProgram?.name ?? null} />
                        </p>
                        <p>
                          Intake: <EmptyNull value={partnerTrack.target_intake} /> · Deadline:{" "}
                          <EmptyNull value={partnerTrack.deadline} />
                        </p>
                        {partnerTrack.shared_notes && (
                          <p className="rounded-lg bg-slate-50 p-2 text-slate-700">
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
                    <p className="text-xs text-slate-400">
                      Your partner has not started a track for this university yet.
                    </p>
                  )}
                </div>
              </div>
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
