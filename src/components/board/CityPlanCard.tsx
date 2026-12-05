"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, MapPin, MessageSquare, Plus, Save, Trash2 } from "lucide-react";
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
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111114] shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
      {/* Distinct City Plan Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-white/10 bg-zinc-950/40 px-6 py-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-300">
              <MapPin className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-base font-semibold tracking-tight text-zinc-100">
              {group.cityName},{" "}
              <span className="font-normal text-zinc-400">{group.countryName}</span>
            </h2>
            {group.plan.priority_rank != null && (
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium tabular-nums text-indigo-300">
                Priority #{group.plan.priority_rank}
              </span>
            )}
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] tabular-nums text-zinc-400">
              {group.items.length} {group.items.length === 1 ? "school" : "schools"}
            </span>
          </div>

          {!editingPlan && (group.plan.shared_notes || group.plan.campus_transit_notes) && (
            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-400">
              {group.plan.shared_notes && (
                <p className="inline-flex items-center gap-1.5">
                  <MessageSquare className="h-3 w-3 text-zinc-500" />
                  <span>{group.plan.shared_notes}</span>
                </p>
              )}
              {group.plan.campus_transit_notes && (
                <p className="text-zinc-500">Transit: {group.plan.campus_transit_notes}</p>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setEditingPlan((v) => !v)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08]"
        >
          <Edit3 className="h-3.5 w-3.5" />
          {editingPlan ? "Cancel" : "City Notes & Rank"}
        </button>
      </div>

      <div className="p-6">
        {editingPlan && (
          <form
            onSubmit={handleSavePlan}
            className="mb-5 space-y-3 rounded-xl border border-white/10 bg-zinc-950/70 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Priority Rank
                </label>
                <input
                  type="number"
                  min={1}
                  value={planPriority}
                  onChange={(e) => setPlanPriority(e.target.value)}
                  placeholder="1"
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-sm tabular-nums text-zinc-100 outline-hidden focus:border-indigo-500/70"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Campus / Transit Notes
                </label>
                <input
                  type="text"
                  maxLength={5000}
                  value={transitNotes}
                  onChange={(e) => setTransitNotes(e.target.value)}
                  placeholder="Commute time between campuses, transit pass details..."
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Shared Couple Notes (City Plan)
              </label>
              <textarea
                rows={2}
                maxLength={20000}
                value={planNotes}
                onChange={(e) => setPlanNotes(e.target.value)}
                placeholder="Neighborhoods, housing ideas, shared priorities..."
                className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPlan}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50"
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
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
          >
            {actionError}
          </div>
        )}

        <div className="space-y-4">
          {group.items.map((entry) => {
            const { shortlistItem, university, myTrack, partnerTrack, programs } = entry;
            const myProgram = programs.find((p) => p.id === myTrack?.program_id);
            const partnerProgram = programs.find((p) => p.id === partnerTrack?.program_id);
            const isEditingThisShortlist = editingShortlistId === shortlistItem.id;

            return (
              <div
                key={shortlistItem.id}
                className="rounded-xl border border-white/10 bg-zinc-950/40 p-4"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Link
                        href={`/universities/${university.id}`}
                        className="text-sm font-semibold text-zinc-100 transition hover:text-indigo-300"
                      >
                        {university.name}
                      </Link>
                      {myTrack && <StatusBadge status={myTrack.status} />}
                      {partnerTrack && <StatusBadge status={partnerTrack.status} />}
                    </div>

                    {(shortlistItem.shared_notes || shortlistItem.campus_distance_notes) && (
                      <p className="mt-1.5 text-xs text-zinc-400">
                        {shortlistItem.shared_notes && <span>{shortlistItem.shared_notes}</span>}
                        {shortlistItem.shared_notes && shortlistItem.campus_distance_notes && " · "}
                        {shortlistItem.campus_distance_notes && (
                          <span className="text-zinc-500">
                            Distance: {shortlistItem.campus_distance_notes}
                          </span>
                        )}
                      </p>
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
                          setShortlistDistanceDraft(shortlistItem.campus_distance_notes ?? "");
                        }
                      }}
                      className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/[0.08]"
                    >
                      {isEditingThisShortlist ? "Cancel" : "Shared Notes"}
                    </button>

                    <button
                      type="button"
                      disabled={removingId === shortlistItem.id}
                      onClick={() => void handleRemoveShortlist(shortlistItem.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      {removingId === shortlistItem.id ? "Removing..." : "Remove"}
                    </button>
                  </div>
                </div>

                {isEditingThisShortlist && (
                  <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-[#111114] p-3">
                    <input
                      type="text"
                      value={shortlistDistanceDraft}
                      onChange={(e) => setShortlistDistanceDraft(e.target.value)}
                      placeholder="Campus distance / neighborhood notes..."
                      className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-hidden"
                    />
                    <textarea
                      rows={2}
                      value={shortlistNotesDraft}
                      onChange={(e) => setShortlistNotesDraft(e.target.value)}
                      placeholder="Shared couple notes on this university..."
                      className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-hidden"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleSaveShortlistNotes(shortlistItem.id)}
                        className="rounded-lg bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-950 hover:bg-white"
                      >
                        Save Notes
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {/* Caller's independent track */}
                  <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {myDisplayName} <span className="text-indigo-400">(You)</span>
                      </span>
                      {myTrack ? (
                        <StatusBadge status={myTrack.status} />
                      ) : (
                        <span className="text-xs italic text-zinc-500">No track yet</span>
                      )}
                    </div>

                    {myTrack ? (
                      <div className="space-y-3 text-xs">
                        <div className="space-y-1 text-zinc-400">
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
                        >
                          <Edit3 className="h-3 w-3" />
                          Open Track Drawer
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setDrawerEntry(entry)}
                          className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Start My Track
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleQuickMarkNotApplying(shortlistItem.id)}
                          className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200"
                        >
                          Mark Not Applying
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Partner's independent track (read-only) */}
                  <div className="rounded-xl border border-white/10 bg-[#111114] p-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {partnerDisplayName}
                      </span>
                      {partnerTrack ? (
                        <StatusBadge status={partnerTrack.status} />
                      ) : (
                        <span className="text-xs italic text-zinc-500">No track yet</span>
                      )}
                    </div>

                    {partnerTrack ? (
                      <div className="space-y-3 text-xs">
                        <div className="space-y-1 text-zinc-400">
                          <p>
                            Degree: <EmptyNull value={partnerProgram?.name ?? null} />
                          </p>
                          <p className="tabular-nums">
                            Intake: <EmptyNull value={partnerTrack.target_intake} /> · Deadline:{" "}
                            <EmptyNull value={partnerTrack.deadline} />
                          </p>
                          {partnerTrack.shared_notes && (
                            <p className="rounded-lg border border-white/10 bg-zinc-950/60 p-2 text-zinc-300">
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
                      <p className="text-xs text-zinc-500">
                        {partnerDisplayName} has not started a track for this school yet.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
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
