"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Save } from "lucide-react";
import { updateProfile } from "@/actions/profile";
import type { Database, DegreeLevel, EnglishTestType } from "@/lib/db/types";

type ProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];
type CountryOption = { id: string; name: string };

const DEGREE_LEVELS: Array<{ value: DegreeLevel; label: string }> = [
  { value: "foundation", label: "Foundation" },
  { value: "diploma", label: "Diploma" },
  { value: "certificate", label: "Certificate" },
  { value: "bachelor", label: "Bachelor's" },
  { value: "master", label: "Master's" },
  { value: "phd", label: "PhD" },
  { value: "other", label: "Other" },
];

const ENGLISH_TESTS: Array<{ value: EnglishTestType; label: string }> = [
  { value: "ielts_academic", label: "IELTS Academic" },
  { value: "toefl_ibt", label: "TOEFL iBT" },
  { value: "pte_academic", label: "PTE Academic" },
  { value: "duolingo", label: "Duolingo English Test" },
  { value: "cambridge", label: "Cambridge English" },
  { value: "other", label: "Other" },
  { value: "none", label: "None / Not Taken" },
];

function toNumberOrNull(v: string): number | null {
  const trimmed = v.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden transition focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20";

export function ProfileForm({
  initialProfile,
  defaultDisplayName,
  countries,
}: {
  initialProfile: ProfileRow | null;
  defaultDisplayName: string;
  countries: CountryOption[];
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(
    initialProfile?.display_name ?? defaultDisplayName
  );
  const [passportCountryId, setPassportCountryId] = useState(
    initialProfile?.passport_country_id ?? ""
  );
  const [residenceCountryId, setResidenceCountryId] = useState(
    initialProfile?.residence_country_id ?? ""
  );
  const [currentDegreeLevel, setCurrentDegreeLevel] = useState(
    initialProfile?.current_degree_level ?? ""
  );
  const [currentDegreeName, setCurrentDegreeName] = useState(
    initialProfile?.current_degree_name ?? ""
  );
  const [currentInstitution, setCurrentInstitution] = useState(
    initialProfile?.current_institution ?? ""
  );
  const [gpa, setGpa] = useState(
    initialProfile?.gpa != null ? String(initialProfile.gpa) : ""
  );
  const [gpaScaleMin, setGpaScaleMin] = useState(
    initialProfile?.gpa_scale_min != null ? String(initialProfile.gpa_scale_min) : ""
  );
  const [gpaScaleMax, setGpaScaleMax] = useState(
    initialProfile?.gpa_scale_max != null ? String(initialProfile.gpa_scale_max) : ""
  );
  const [gpaHigherIsBetter, setGpaHigherIsBetter] = useState(
    initialProfile?.gpa_higher_is_better ?? true
  );
  const [gpaScaleLabel, setGpaScaleLabel] = useState(
    initialProfile?.gpa_scale_label ?? ""
  );
  const [targetDegreeLevel, setTargetDegreeLevel] = useState(
    initialProfile?.target_degree_level ?? ""
  );
  const [targetFieldsText, setTargetFieldsText] = useState(
    (initialProfile?.target_fields ?? []).join(", ")
  );
  const [englishTestType, setEnglishTestType] = useState(
    initialProfile?.english_test_type ?? ""
  );
  const [englishOverallScore, setEnglishOverallScore] = useState(
    initialProfile?.english_overall_score != null
      ? String(initialProfile.english_overall_score)
      : ""
  );
  const [englishTestDate, setEnglishTestDate] = useState(
    initialProfile?.english_test_date ?? ""
  );
  const [englishValidUntil, setEnglishValidUntil] = useState(
    initialProfile?.english_valid_until ?? ""
  );
  const [maxAnnualTuition, setMaxAnnualTuition] = useState(
    initialProfile?.max_annual_tuition != null
      ? String(initialProfile.max_annual_tuition)
      : ""
  );
  const [livingBudgetMonthly, setLivingBudgetMonthly] = useState(
    initialProfile?.living_budget_monthly != null
      ? String(initialProfile.living_budget_monthly)
      : ""
  );
  const [budgetCurrency, setBudgetCurrency] = useState(
    initialProfile?.budget_currency ?? ""
  );
  const [referenceCurrency, setReferenceCurrency] = useState(
    initialProfile?.reference_currency ?? "USD"
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    const targetFields = targetFieldsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await updateProfile({
      displayName: displayName.trim(),
      passportCountryId: passportCountryId || null,
      residenceCountryId: residenceCountryId || null,
      currentDegreeLevel: (currentDegreeLevel || null) as DegreeLevel | null,
      currentDegreeName: currentDegreeName.trim() || null,
      currentInstitution: currentInstitution.trim() || null,
      gpa: toNumberOrNull(gpa),
      gpaScaleMin: toNumberOrNull(gpaScaleMin),
      gpaScaleMax: toNumberOrNull(gpaScaleMax),
      gpaHigherIsBetter,
      gpaScaleLabel: gpaScaleLabel.trim() || null,
      targetDegreeLevel: (targetDegreeLevel || null) as DegreeLevel | null,
      targetFields,
      englishTestType: (englishTestType || null) as EnglishTestType | null,
      englishOverallScore: toNumberOrNull(englishOverallScore),
      englishSubscores: null,
      englishTestDate: englishTestDate || null,
      englishValidUntil: englishValidUntil || null,
      maxAnnualTuition: toNumberOrNull(maxAnnualTuition),
      livingBudgetMonthly: toNumberOrNull(livingBudgetMonthly),
      budgetCurrency: budgetCurrency.trim().toUpperCase() || null,
      referenceCurrency: referenceCurrency.trim().toUpperCase() || "USD",
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    setSavedNotice(true);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          <Check className="h-4 w-4" />
          Profile saved. AI-relevant updates automatically increment your profile version.
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">Identity &amp; Citizenship</h2>
          {initialProfile && (
            <span className="rounded-full border border-white/10 bg-zinc-950 px-2.5 py-0.5 text-[11px] tabular-nums text-zinc-400">
              v{initialProfile.profile_version}
            </span>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Display Name *</label>
            <input
              type="text"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Passport Nationality
            </label>
            <select
              value={passportCountryId}
              onChange={(e) => setPassportCountryId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Select country...</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.id})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Country of Residence
            </label>
            <select
              value={residenceCountryId}
              onChange={(e) => setResidenceCountryId(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Select country...</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
        <h2 className="mb-4 text-sm font-semibold text-zinc-100">Academic Profile &amp; Targets</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Current Degree Level
            </label>
            <select
              value={currentDegreeLevel}
              onChange={(e) => setCurrentDegreeLevel(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Not set</option>
              {DEGREE_LEVELS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Current Degree Name
            </label>
            <input
              type="text"
              value={currentDegreeName}
              onChange={(e) => setCurrentDegreeName(e.target.value)}
              placeholder="e.g. BS Computer Science"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Current Institution
            </label>
            <input
              type="text"
              value={currentInstitution}
              onChange={(e) => setCurrentInstitution(e.target.value)}
              placeholder="University name"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">GPA / Grade</label>
            <input
              type="number"
              step="0.01"
              value={gpa}
              onChange={(e) => setGpa(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Scale Min</label>
            <input
              type="number"
              step="0.01"
              value={gpaScaleMin}
              onChange={(e) => setGpaScaleMin(e.target.value)}
              placeholder="e.g. 0.0"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Scale Max</label>
            <input
              type="number"
              step="0.01"
              value={gpaScaleMax}
              onChange={(e) => setGpaScaleMax(e.target.value)}
              placeholder="e.g. 4.0 or 100"
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Scale Label</label>
            <input
              type="text"
              value={gpaScaleLabel}
              onChange={(e) => setGpaScaleLabel(e.target.value)}
              placeholder="e.g. 4.0 CGPA"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Target Degree Level
            </label>
            <select
              value={targetDegreeLevel}
              onChange={(e) => setTargetDegreeLevel(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Not set</option>
              {DEGREE_LEVELS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={gpaHigherIsBetter}
                onChange={(e) => setGpaHigherIsBetter(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-zinc-950 accent-indigo-500"
              />
              Higher GPA is better
            </label>
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Target Fields (comma-separated)
          </label>
          <input
            type="text"
            value={targetFieldsText}
            onChange={(e) => setTargetFieldsText(e.target.value)}
            placeholder="e.g. Computer Science, Artificial Intelligence, Data Science"
            className={INPUT_CLASS}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
        <h2 className="mb-4 text-sm font-semibold text-zinc-100">
          English Proficiency &amp; Budget
        </h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">English Test</label>
            <select
              value={englishTestType}
              onChange={(e) => setEnglishTestType(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">Not set</option>
              {ENGLISH_TESTS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Overall Score</label>
            <input
              type="number"
              step="0.5"
              value={englishOverallScore}
              onChange={(e) => setEnglishOverallScore(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Test Date</label>
            <input
              type="date"
              value={englishTestDate}
              onChange={(e) => setEnglishTestDate(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Valid Until</label>
            <input
              type="date"
              value={englishValidUntil}
              onChange={(e) => setEnglishValidUntil(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Max Annual Tuition
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={maxAnnualTuition}
              onChange={(e) => setMaxAnnualTuition(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Monthly Living Budget
            </label>
            <input
              type="number"
              min="0"
              step="50"
              value={livingBudgetMonthly}
              onChange={(e) => setLivingBudgetMonthly(e.target.value)}
              className={`${INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Budget Currency (ISO)
            </label>
            <input
              type="text"
              maxLength={3}
              value={budgetCurrency}
              onChange={(e) => setBudgetCurrency(e.target.value.toUpperCase())}
              placeholder="USD / EUR / PKR"
              className={`${INPUT_CLASS} uppercase`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Reference Currency *
            </label>
            <input
              type="text"
              required
              maxLength={3}
              value={referenceCurrency}
              onChange={(e) => setReferenceCurrency(e.target.value.toUpperCase())}
              placeholder="USD"
              className={`${INPUT_CLASS} uppercase`}
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Profile"}
        </button>
      </div>
    </form>
  );
}
