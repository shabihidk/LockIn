"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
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
  "min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:min-h-[40px] sm:text-sm";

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

  const hasInitialPortalDetails = Boolean(
    existingTrack?.program_url ||
      existingTrack?.portal_url ||
      existingTrack?.portal_type ||
      existingTrack?.portal_reference_id
  );
  const [showPortalFields, setShowPortalFields] = useState(hasInitialPortalDetails);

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
      title={`My Track · ${universityName}`}
      subtitle="Owner-only edits. Partner sees status, degree, deadline, and shared notes (never private notes)."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#F87171]/35 bg-[#F87171]/12 px-3.5 py-2.5 text-xs text-[#FECACA]"
          >
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
              Application Status
            </label>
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
              <p className="mt-1.5 text-[11px] text-[#7A7A82]">
                Excluded from My Applications, active counts, and deadline alerts.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
              Application Deadline
            </label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
              Target Intake
            </label>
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
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
              Selected Degree
            </label>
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
        </div>

        {/* Quick-add custom degree */}
        <div className="flex flex-col gap-2 rounded-2xl border border-white/[0.06] bg-[#141417] p-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={newDegreeName}
            onChange={(e) => setNewDegreeName(e.target.value)}
            placeholder="Add a custom degree program..."
            className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden focus:border-[#D47E52]/65 sm:min-h-[38px] sm:text-xs"
          />
          <button
            type="button"
            disabled={addingDegree || newDegreeName.trim().length < 2}
            onClick={handleQuickAddDegree}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32] disabled:opacity-40 sm:min-h-[38px]"
          >
            <Plus className="h-3.5 w-3.5 text-[#D47E52]" />
            {addingDegree ? "Adding..." : "Add Degree"}
          </button>
        </div>

        {/* Progressive disclosure for portal URLs & reference ID */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#141417]">
          <button
            type="button"
            aria-expanded={showPortalFields}
            onClick={() => setShowPortalFields((v) => !v)}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-[#F5F2EB]"
          >
            <span>Portal Links &amp; Reference ID</span>
            <span className="inline-flex items-center gap-1.5 text-[#A3A3A8]">
              {portalUrl || portalReferenceId ? "Configured" : "Optional"}
              {showPortalFields ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          {showPortalFields && (
            <div className="grid gap-4 border-t border-white/[0.06] p-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                  Program URL
                </label>
                <input
                  type="url"
                  value={programUrl}
                  onChange={(e) => setProgramUrl(e.target.value)}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                  Application Portal URL
                </label>
                <input
                  type="url"
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  placeholder="https://..."
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                  Portal Type
                </label>
                <select
                  value={portalType}
                  onChange={(e) => setPortalType(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Not set</option>
                  <option value="direct_portal">Direct Portal</option>
                  <option value="centralized_system">Centralized System</option>
                  <option value="email_other">Email / Other</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
                  Portal Reference ID (never passwords)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={portalReferenceId}
                  onChange={(e) => setPortalReferenceId(e.target.value)}
                  placeholder="e.g. UNI-2027-4812"
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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

        <div className="sticky bottom-0 -mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] bg-[#18181B]/95 px-5 pt-4 pb-1 backdrop-blur-md sm:-mx-6 sm:px-6">
          {existingTrack ? (
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#F87171]/30 bg-[#F87171]/12 px-4 py-2 text-xs font-medium text-[#FECACA] transition hover:bg-[#F87171]/20 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting ? "Deleting..." : "Delete Track"}
            </button>
          ) : (
            <span />
          )}

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-full bg-[#D47E52] px-5 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Track"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
