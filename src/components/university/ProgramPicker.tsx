"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, GraduationCap, Plus } from "lucide-react";
import { addCustomProgram } from "@/actions/universities";
import { ToneBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { LinkStatusBadge } from "@/components/university/LinkStatusBadge";
import type { Database, DegreeLevel } from "@/lib/db/types";

type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];

const DEGREE_LEVELS: DegreeLevel[] = [
  "foundation",
  "diploma",
  "certificate",
  "bachelor",
  "master",
  "phd",
  "other",
];

const INPUT_CLASS =
  "min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm";

export function ProgramPicker({
  universityId,
  universityName,
  cityName,
  programs,
}: {
  universityId: string;
  universityName: string;
  cityName?: string | null;
  programs: ProgramRow[];
}) {
  const router = useRouter();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [degreeLevel, setDegreeLevel] = useState<string>("master");
  const [fieldOfStudy, setFieldOfStudy] = useState("");
  const [language, setLanguage] = useState("");
  const [durationMonths, setDurationMonths] = useState("");
  const [programUrl, setProgramUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parsedDuration = durationMonths.trim() ? Number(durationMonths) : null;
    const res = await addCustomProgram({
      universityId,
      name: name.trim(),
      degreeLevel: (degreeLevel || null) as DegreeLevel | null,
      fieldOfStudy: fieldOfStudy.trim() || null,
      languageOfInstruction: language.trim() || null,
      durationMonths: parsedDuration && Number.isFinite(parsedDuration) ? parsedDuration : null,
      programUrl: programUrl.trim() || null,
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    setName("");
    setFieldOfStudy("");
    setLanguage("");
    setDurationMonths("");
    setProgramUrl("");
    setShowAdd(false);
    router.refresh();
  }

  return (
    <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-[#D47E52]" />
          <h2 className="text-sm font-semibold text-[#F5F2EB]">
            Degrees &amp; Programs{" "}
            <span className="tabular-nums text-[#7A7A82]">({programs.length})</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Custom Degree
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="mb-5 space-y-3 rounded-2xl border border-white/[0.06] bg-[#141417] p-4"
        >
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3 py-2 text-xs text-[#FECACA]"
            >
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Program Name *</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. M.Sc. Informatics"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Degree Level</label>
              <select
                value={degreeLevel}
                onChange={(e) => setDegreeLevel(e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Not specified</option>
                {DEGREE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Field of Study</label>
              <input
                type="text"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                placeholder="e.g. Artificial Intelligence"
                className={INPUT_CLASS}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="English"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Months</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  placeholder="24"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Program URL</label>
            <input
              type="url"
              value={programUrl}
              onChange={(e) => setProgramUrl(e.target.value)}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[38px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Degree"}
            </button>
          </div>
        </form>
      )}

      {programs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#141417] p-7 text-center">
          <p className="text-xs text-[#A3A3A8]">
            No degrees recorded yet. Add a custom degree manually so either track can select it.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add First Degree
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {programs.map((p) => (
            <li
              key={p.id}
              className="flex flex-col justify-between gap-2.5 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[#F5F2EB]">{p.name}</span>
                  {p.degree_level && <ToneBadge>{p.degree_level}</ToneBadge>}
                  {p.is_custom && <ToneBadge tone="info">Custom</ToneBadge>}
                </div>
                <p className="mt-1 text-xs tabular-nums text-[#7A7A82]">
                  Field: <EmptyNull value={p.field_of_study} /> · Language:{" "}
                  <EmptyNull value={p.language_of_instruction} /> · Duration:{" "}
                  <EmptyNull
                    value={p.duration_months != null ? `${p.duration_months} mo` : null}
                  />
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {p.program_url && (
                  <a
                    href={p.program_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#C9D5EC] hover:text-[#DCE5F5] hover:underline"
                  >
                    Program page <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                <LinkStatusBadge
                  compact
                  table="university_programs"
                  recordId={p.id}
                  column="program_url"
                  url={p.program_url}
                  status={p.program_url_status}
                  universityName={universityName}
                  cityName={cityName}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
