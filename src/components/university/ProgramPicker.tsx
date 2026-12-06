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
  "w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70";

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
    <section className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Degrees &amp; Programs{" "}
            <span className="tabular-nums text-zinc-500">({programs.length})</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08]"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Custom Degree
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="mb-5 space-y-3 rounded-xl border border-white/10 bg-zinc-950/70 p-4"
        >
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Program Name *</label>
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
              <label className="mb-1 block text-xs font-medium text-zinc-300">Degree Level</label>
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
              <label className="mb-1 block text-xs font-medium text-zinc-300">Field of Study</label>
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
                <label className="mb-1 block text-xs font-medium text-zinc-300">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="English"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Months</label>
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
            <label className="mb-1 block text-xs font-medium text-zinc-300">Program URL</label>
            <input
              type="url"
              value={programUrl}
              onChange={(e) => setProgramUrl(e.target.value)}
              placeholder="https://..."
              className={INPUT_CLASS}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Degree"}
            </button>
          </div>
        </form>
      )}

      {programs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-zinc-950/50 p-6 text-center">
          <p className="text-xs text-zinc-400">
            No degrees recorded yet. Add a custom degree manually so either track can select it.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="mt-3 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add First Degree
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-white/10">
          {programs.map((p) => (
            <li
              key={p.id}
              className="flex flex-col justify-between gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-zinc-100">{p.name}</span>
                  {p.degree_level && <ToneBadge>{p.degree_level}</ToneBadge>}
                  {p.is_custom && <ToneBadge tone="info">Custom</ToneBadge>}
                </div>
                <p className="mt-1 text-xs tabular-nums text-zinc-500">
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
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 hover:underline"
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
