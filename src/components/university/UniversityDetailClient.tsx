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

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70";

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
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              <strong>City not set:</strong> Assign a city before shortlisting this university into a shared City Plan.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCityDialogMode("assign_only")}
            className="self-start rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30 sm:self-auto"
          >
            Set City
          </button>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
                {university.name}
              </h1>
              <SourceBadge source={university.source} />
            </div>
            {university.aliases.length > 0 && (
              <p className="mt-1 text-xs text-zinc-500">
                Also known as: {university.aliases.join(" · ")}
              </p>
            )}
            <p className="mt-2.5 flex items-center gap-1.5 text-xs text-zinc-400">
              <MapPin className="h-3.5 w-3.5 text-zinc-500" />
              {cityName ? `${cityName}, ` : ""}
              {countryName ?? university.country_id}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {shortlistItemId ? (
              <Link
                href="/city-plans"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <Check className="h-4 w-4" />
                Shortlisted — Open City Plans
              </Link>
            ) : (
              <button
                type="button"
                disabled={shortlisting}
                onClick={handleShortlist}
                className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {shortlisting ? "Adding..." : "Add to Shortlist"}
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 flex gap-1.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "overview"
                ? "bg-white/[0.1] text-zinc-100"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            Overview &amp; Programs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("relocation")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "relocation"
                ? "bg-white/[0.1] text-zinc-100"
                : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
            }`}
          >
            Country &amp; City Relocation
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {activeTab === "overview" ? (
        <>
          <section className="rounded-2xl border border-white/10 bg-[#111114] p-6 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-100">Institutional Facts</h2>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editing ? "Close Editor" : "Edit Manually"}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveFacts} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Website URL
                    </label>
                    <input
                      type="url"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="https://..."
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Admissions URL (https://)
                    </label>
                    <input
                      type="url"
                      value={admissionsUrl}
                      onChange={(e) => setAdmissionsUrl(e.target.value)}
                      placeholder="https://..."
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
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
                      <option value="email_other">Email/Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Centralized Portal Name
                    </label>
                    <input
                      type="text"
                      value={centralizedPortalName}
                      onChange={(e) => setCentralizedPortalName(e.target.value)}
                      placeholder="e.g. UCAS / Uni-Assist / Studielink"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Application Fee
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={feeAmount}
                      onChange={(e) => setFeeAmount(e.target.value)}
                      className={`${INPUT_CLASS} tabular-nums`}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                      Fee Currency (ISO)
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      value={feeCurrency}
                      onChange={(e) => setFeeCurrency(e.target.value.toUpperCase())}
                      placeholder="EUR / USD / GBP"
                      className={`${INPUT_CLASS} uppercase`}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save & Lock Verified"}
                  </button>
                </div>
              </form>
            ) : (
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                    Website
                    {Boolean(verifiedFields.website_url) && (
                      <Lock className="h-3 w-3 text-emerald-400" />
                    )}
                  </dt>
                  <dd className="mt-1">
                    {university.website_url ? (
                      <a
                        href={university.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline"
                      >
                        {university.website_url} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-zinc-500">
                    Admissions Portal URL
                    {Boolean(verifiedFields.admissions_url) && (
                      <Lock className="h-3 w-3 text-emerald-400" />
                    )}
                  </dt>
                  <dd className="mt-1">
                    {university.admissions_url ? (
                      <a
                        href={university.admissions_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-indigo-300 hover:underline"
                      >
                        {university.admissions_url} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Portal Type &amp; Name</dt>
                  <dd className="mt-1 text-xs text-zinc-200">
                    {university.portal_type ? (
                      <span>
                        {university.portal_type}
                        {university.centralized_portal_name
                          ? ` — ${university.centralized_portal_name}`
                          : ""}
                      </span>
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Application Fee</dt>
                  <dd className="mt-1 text-xs tabular-nums text-zinc-200">
                    {university.application_fee_amount != null ? (
                      `${university.application_fee_amount} ${
                        university.application_fee_currency ?? ""
                      }`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                    )}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <ProgramPicker universityId={university.id} programs={programs} />

          <section className="rounded-2xl border border-dashed border-white/10 bg-[#111114]/60 p-5">
            <div className="flex items-center gap-2">
              <ToneBadge tone="info">Milestone 2</ToneBadge>
              <h2 className="text-xs font-semibold text-zinc-200">
                Profile-Aware Live University Intelligence
              </h2>
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              Grounded live tuition, intake windows, and separate tailored assessments for both profiles unlock in Milestone 2. All manual edits and verified locks above are active offline now.
            </p>
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-dashed border-white/10 bg-[#111114]/60 p-6">
          <div className="flex items-center gap-2">
            <ToneBadge tone="info">Milestone 3</ToneBadge>
            <h2 className="text-xs font-semibold text-zinc-200">
              Country &amp; City Relocation Intelligence Tab
            </h2>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Post-study work permits, PR/citizenship timelines, city cost-of-living breakdowns, and passport-specific visa &amp; financial proof assessments unlock in Milestone 3.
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
