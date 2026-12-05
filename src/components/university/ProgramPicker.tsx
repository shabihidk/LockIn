"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, GraduationCap, Plus } from "lucide-react";
import { addCustomProgram } from "@/actions/universities";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { ToneBadge } from "@/components/ui/Badge";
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

export function ProgramPicker({
  universityId,
  programs,
}: {
  universityId: string;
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
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-slate-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Degrees &amp; Programs ({programs.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Custom Degree
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="mb-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Program Name *</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. M.Sc. Computer Science"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Degree Level</label>
              <select
                value={degreeLevel}
                onChange={(e) => setDegreeLevel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Field of Study</label>
              <input
                type="text"
                value={fieldOfStudy}
                onChange={(e) => setFieldOfStudy(e.target.value)}
                placeholder="e.g. Artificial Intelligence"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="English"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Months</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  placeholder="24"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Program URL</label>
            <input
              type="url"
              value={programUrl}
              onChange={(e) => setProgramUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Degree"}
            </button>
          </div>
        </form>
      )}

      {programs.length === 0 ? (
        <p className="text-sm text-slate-500">
          No degrees listed yet. Add a custom degree manually so both tracks can select it.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {programs.map((p) => (
            <li key={p.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{p.name}</span>
                  {p.degree_level && <ToneBadge>{p.degree_level}</ToneBadge>}
                  {p.is_custom && <ToneBadge tone="info">Custom</ToneBadge>}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Field: <EmptyNull value={p.field_of_study} /> · Language:{" "}
                  <EmptyNull value={p.language_of_instruction} /> · Duration:{" "}
                  <EmptyNull
                    value={p.duration_months != null ? `${p.duration_months} months` : null}
                  />
                </p>
              </div>
              {p.program_url && (
                <a
                  href={p.program_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:underline"
                >
                  Program link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
