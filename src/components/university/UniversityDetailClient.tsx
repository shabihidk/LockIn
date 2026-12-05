"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Edit3,
  ExternalLink,
  Lock,
  MapPin,
  Plus,
} from "lucide-react";
import { shortlistUniversity } from "@/actions/shortlist";
import { updateManualField } from "@/actions/universities";
import { SetCityDialog } from "@/components/discover/SetCityDialog";
import { SourceBadge, ToneBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import type { Database, PortalType } from "@/lib/db/types";
import { ProgramPicker } from "./ProgramPicker";

type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];

export function UniversityDetailClient({
  university,
  countryName,
  cityName,
  programs,
  shortlistItemId,
}: {
  university: UniversityRow;
  countryName: string | null;
  cityName: string | null;
  programs: ProgramRow[];
  shortlistItemId: string | null;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"overview" | "relocation">("overview");
  const [editing, setEditing] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState(university.website_url ?? "");
  const [admissionsUrl, setAdmissionsUrl] = useState(university.admissions_url ?? "");
  const [portalType, setPortalType] = useState<string>(university.portal_type ?? "");
  const [centralizedPortalName, setCentralizedPortalName] = useState(
    university.centralized_portal_name ?? ""
  );
  const [feeAmount, setFeeAmount] = useState(
    university.application_fee_amount != null ? String(university.application_fee_amount) : ""
  );
  const [feeCurrency, setFeeCurrency] = useState(university.application_fee_currency ?? "");
  const [saving, setSaving] = useState(false);
  const [shortlisting, setShortlisting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cityDialogMode, setCityDialogMode] = useState<"shortlist" | "assign_only" | null>(
    null
  );

  const verifiedFields = (university.verified_fields ?? {}) as Record<string, unknown>;

  async function handleShortlist() {
    setShortlisting(true);
    setError(null);
    const res = await shortlistUniversity({ universityId: university.id });
    setShortlisting(false);
    if (!res.ok) {
      if (res.code === "CITY_REQUIRED") {
        setCityDialogMode("shortlist");
        return;
      }
      setError(res.message);
      return;
    }
    router.refresh();
  }

  async function handleSaveFacts(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parsedFee = feeAmount.trim() ? Number(feeAmount) : null;
    const res = await updateManualField({
      table: "universities",
      recordId: university.id,
      fields: {
        website_url: websiteUrl.trim() || null,
        admissions_url: admissionsUrl.trim() || null,
        portal_type: (portalType || null) as PortalType | null,
        centralized_portal_name: centralizedPortalName.trim() || null,
        application_fee_amount: parsedFee !== null && Number.isFinite(parsedFee) ? parsedFee : null,
        application_fee_currency: feeCurrency.trim().toUpperCase() || null,
      },
      lockVerified: true,
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    setEditing(false);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {!university.city_id && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>City not set:</strong> This university was imported without a city. Assign a city before shortlisting it into a shared City Plan.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCityDialogMode("assign_only")}
            className="self-start rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 sm:self-auto"
          >
            Set City
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-slate-900">{university.name}</h1>
              <SourceBadge source={university.source} />
            </div>
            {university.aliases.length > 0 && (
              <p className="mt-1 text-sm text-slate-500">
                Also known as: {university.aliases.join(", ")}
              </p>
            )}
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin className="h-4 w-4 text-slate-400" />
              {cityName ? `${cityName}, ` : ""}
              {countryName ?? university.country_id}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {shortlistItemId ? (
              <Link
                href="/city-plans"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700"
              >
                <Check className="h-4 w-4" />
                Shortlisted — Open City Plans
              </Link>
            ) : (
              <button
                type="button"
                disabled={shortlisting}
                onClick={handleShortlist}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {shortlisting ? "Adding..." : "Add to Shortlist"}
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 flex gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              activeTab === "overview"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Overview &amp; Programs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("relocation")}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              activeTab === "relocation"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Country &amp; City Relocation
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {activeTab === "overview" ? (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Institutional Facts</h2>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editing ? "Close Editor" : "Edit Manually"}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveFacts} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Website URL</label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Admissions URL (https://)
                    </label>
                    <input
                      type="url"
                      value={admissionsUrl}
                      onChange={(e) => setAdmissionsUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Portal Type</label>
                    <select
                      value={portalType}
                      onChange={(e) => setPortalType(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Not set</option>
                      <option value="direct_portal">Direct Portal</option>
                      <option value="centralized_system">Centralized System</option>
                      <option value="email_other">Email/Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Centralized Portal Name
                    </label>
                    <input
                      type="text"
                      value={centralizedPortalName}
                      onChange={(e) => setCentralizedPortalName(e.target.value)}
                      placeholder="e.g. UCAS / Uni-Assist / Studielink"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Application Fee</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Fee Currency (ISO)
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={feeCurrency}
                      onChange={(e) => setFeeCurrency(e.target.value.toUpperCase())}
                      placeholder="EUR / USD / GBP"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
                  >
                    {saving ? "Saving..." : "Save & Lock Verified"}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                    Website
                    {Boolean(verifiedFields.website_url) && <Lock className="h-3 w-3 text-emerald-600" />}
                  </dt>
                  <dd className="mt-0.5">
                    {university.website_url ? (
                      <a
                        href={university.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-900 underline"
                      >
                        {university.website_url} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <EmptyNull value={null} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                    Admissions Portal URL
                    {Boolean(verifiedFields.admissions_url) && (
                      <Lock className="h-3 w-3 text-emerald-600" />
                    )}
                  </dt>
                  <dd className="mt-0.5">
                    {university.admissions_url ? (
                      <a
                        href={university.admissions_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-slate-900 underline"
                      >
                        {university.admissions_url} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <EmptyNull value={null} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Portal Type &amp; Name</dt>
                  <dd className="mt-0.5">
                    <EmptyNull value={university.portal_type} />
                    {university.centralized_portal_name
                      ? ` — ${university.centralized_portal_name}`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Application Fee</dt>
                  <dd className="mt-0.5">
                    <EmptyNull
                      value={
                        university.application_fee_amount != null
                          ? `${university.application_fee_amount} ${university.application_fee_currency ?? ""}`
                          : null
                      }
                    />
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <ProgramPicker universityId={university.id} programs={programs} />

          <section className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-5">
            <div className="flex items-center gap-2">
              <ToneBadge>Milestone 2</ToneBadge>
              <h2 className="text-sm font-semibold text-slate-800">
                Profile-Aware Live University Intelligence
              </h2>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Live Gemini + Google Search Grounding fetch/refresh for tuition, intakes, and separate tailored assessments for both profiles will be added in Milestone 2. All offline data and manual editing above are live now.
            </p>
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6">
          <div className="flex items-center gap-2">
            <ToneBadge>Milestone 3</ToneBadge>
            <h2 className="text-sm font-semibold text-slate-800">
              Country &amp; City Relocation Intelligence Tab
            </h2>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Shared Country post-study work/PR guides, City living cost breakdowns, and per-user passport-specific visa &amp; financial proof assessments will be enabled in Milestone 3.
          </p>
        </section>
      )}

      {cityDialogMode && (
        <SetCityDialog
          open={Boolean(cityDialogMode)}
          onClose={() => setCityDialogMode(null)}
          universityId={university.id}
          universityName={university.name}
          countryId={university.country_id}
          mode={cityDialogMode}
          onSuccess={() => router.refresh()}
        />
      )}
    </div>
  );
}
