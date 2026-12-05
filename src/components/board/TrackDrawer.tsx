"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteMyApplication, upsertMyApplication } from "@/actions/applications";
import { addCustomProgram } from "@/actions/universities";
import { Modal } from "@/components/ui/Modal";
import type { ApplicationStatus, Database, PortalType } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";

type ApplicationRow = Database["public"]["Tables"]["user_applications"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];

const STATUSES: ApplicationStatus[] = [
  "not_started",
  "researching",
  "in_progress",
  "submitted",
  "offer_received",
  "waitlisted",
  "rejected",
  "not_applying",
];

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70";

export function TrackDrawer({
  open,
  onClose,
  shortlistItemId,
  universityId,
  universityName,
  programs: initialPrograms,
  existingTrack,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  shortlistItemId: string;
  universityId: string;
  universityName: string;
  programs: ProgramRow[];
  existingTrack: ApplicationRow | null;
  onSaved: () => void;
}) {
  const [programs, setPrograms] = useState<ProgramRow[]>(initialPrograms);
  const [status, setStatus] = useState<ApplicationStatus>(
    existingTrack?.status ?? "not_started"
  );
  const [programId, setProgramId] = useState(existingTrack?.program_id ?? "");
  const [newDegreeName, setNewDegreeName] = useState("");
  const [addingDegree, setAddingDegree] = useState(false);

  const [programUrl, setProgramUrl] = useState(existingTrack?.program_url ?? "");
  const [portalUrl, setPortalUrl] = useState(existingTrack?.portal_url ?? "");
  const [portalType, setPortalType] = useState<string>(existingTrack?.portal_type ?? "");
  const [portalReferenceId, setPortalReferenceId] = useState(
    existingTrack?.portal_reference_id ?? ""
  );
  const [targetIntake, setTargetIntake] = useState(existingTrack?.target_intake ?? "");
  const [deadline, setDeadline] = useState(existingTrack?.deadline ?? "");
  const [sharedNotes, setSharedNotes] = useState(existingTrack?.shared_notes ?? "");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleQuickAddDegree() {
    const trimmed = newDegreeName.trim();
    if (trimmed.length < 2) return;
    setAddingDegree(true);
    setError(null);
    const res = await addCustomProgram({ universityId, name: trimmed });
    setAddingDegree(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPrograms((prev) => [...prev, res.data]);
    setProgramId(res.data.id);
    setNewDegreeName("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const res = await upsertMyApplication({
      shortlistItemId,
      status,
      programId: programId || null,
      programUrl: programUrl.trim() || null,
      portalUrl: portalUrl.trim() || null,
      portalType: (portalType || null) as PortalType | null,
      portalReferenceId: portalReferenceId.trim() || null,
      targetIntake: targetIntake.trim() || null,
      deadline: deadline || null,
      sharedNotes: sharedNotes.trim() || null,
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    onSaved();
    onClose();
  }

  async function handleDelete() {
    if (!existingTrack) return;
    setDeleting(true);
    setError(null);
    const res = await deleteMyApplication({ applicationId: existingTrack.id });
    setDeleting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="drawer"
      title={`My Track — ${universityName}`}
      subtitle="Owner-only edits. Partner sees status, degree, deadline, and shared notes (never private notes)."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              className={INPUT_CLASS}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {APPLICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            {status === "not_applying" && (
              <p className="mt-1 text-[11px] text-zinc-500">
                Excluded from My Applications, active counts, and deadline alerts.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Target Intake</label>
            <input
              type="text"
              maxLength={60}
              value={targetIntake}
              onChange={(e) => setTargetIntake(e.target.value)}
              placeholder="e.g. Winter 2027"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Selected Degree</label>
            <select
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Not selected</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.degree_level ? ` (${p.degree_level})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Deadline</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>

        <div className="flex gap-2 rounded-xl border border-white/10 bg-zinc-950/70 p-3">
          <input
            type="text"
            value={newDegreeName}
            onChange={(e) => setNewDegreeName(e.target.value)}
            placeholder="Quick-add custom degree name..."
            className="flex-1 rounded-lg border border-white/10 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 outline-hidden"
          />
          <button
            type="button"
            disabled={addingDegree || newDegreeName.trim().length < 2}
            onClick={handleQuickAddDegree}
            className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1] disabled:opacity-40"
          >
            {addingDegree ? "Adding..." : "+ Add Degree"}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Program URL</label>
            <input
              type="url"
              value={programUrl}
              onChange={(e) => setProgramUrl(e.target.value)}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Portal URL</label>
            <input
              type="url"
              value={portalUrl}
              onChange={(e) => setPortalUrl(e.target.value)}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Portal Type</label>
            <select
              value={portalType}
              onChange={(e) => setPortalType(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Not set</option>
              <option value="direct_portal">Direct Portal</option>
              <option value="centralized_system">Centralized System</option>
              <option value="email_other">Email/Other</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Portal Reference ID (never passwords)
            </label>
            <input
              type="text"
              maxLength={120}
              value={portalReferenceId}
              onChange={(e) => setPortalReferenceId(e.target.value)}
              placeholder="e.g. UNI-2027-4812"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Shared Track Notes (visible to partner)
          </label>
          <textarea
            rows={3}
            maxLength={10000}
            value={sharedNotes}
            onChange={(e) => setSharedNotes(e.target.value)}
            placeholder="Scholarship targets, credit requirements, fee waivers..."
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          {existingTrack ? (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? "Deleting..." : "Delete Track"}
            </button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Track"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
