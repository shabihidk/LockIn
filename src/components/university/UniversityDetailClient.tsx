"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { shortlistUniversity } from "@/actions/shortlist";
import { updateManualField } from "@/actions/universities";
import { SetCityDialog } from "@/components/discover/SetCityDialog";
import { SourceBadge } from "@/components/ui/Badge";
import { CoverArt } from "@/components/ui/CoverArt";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { LinkStatusBadge } from "@/components/university/LinkStatusBadge";
import {
  PendingDiffModal,
  parsePendingUpdate,
} from "@/components/university/PendingDiffModal";
import { ProfileAssessments } from "@/components/university/ProfileAssessments";
import { RelocationTab } from "@/components/university/RelocationTab";
import { VerifiedBadge } from "@/components/university/VerifiedBadge";
import type { Database, Json, PortalType } from "@/lib/db/types";
import type { FxRateMap } from "@/lib/fx/convert";
import { isCoverCacheFresh } from "@/lib/media/cover-cache";
import { ProgramPicker } from "./ProgramPicker";

type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ProgramRow = Database["public"]["Tables"]["university_programs"]["Row"];
type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];
type AssessmentRow =
  Database["public"]["Tables"]["university_profile_assessments"]["Row"];
type CountryGuideRow =
  Database["public"]["Tables"]["country_relocation_guides"]["Row"];
type CityGuideRow =
  Database["public"]["Tables"]["city_relocation_guides"]["Row"];
type VisaAssessmentRow =
  Database["public"]["Tables"]["country_visa_assessments"]["Row"];

interface IntakeWindowItem {
  label: string;
  term: string | null;
  deadline_date: string | null;
  notes: string | null;
}

interface RefreshBannerState {
  tone: "success" | "warning" | "error";
  title: string;
  detail: string;
  canForceRefresh?: boolean;
}

const INPUT_CLASS =
  "min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm";

function parseIntakes(raw: Json | null | undefined): IntakeWindowItem[] {
  if (!Array.isArray(raw)) return [];
  const items: IntakeWindowItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const label =
      typeof obj.label === "string" && obj.label.trim()
        ? obj.label.trim()
        : typeof obj.term === "string" && obj.term.trim()
          ? obj.term.trim()
          : null;
    if (!label) continue;
    items.push({
      label,
      term: typeof obj.term === "string" ? obj.term : null,
      deadline_date:
        typeof obj.deadline_date === "string" ? obj.deadline_date : null,
      notes: typeof obj.notes === "string" ? obj.notes : null,
    });
  }
  return items;
}

function formatRetryWindow(seconds?: number): string {
  if (!seconds || seconds <= 0) return "shortly";
  const hours = Math.floor(seconds / 3600);
  const mins = Math.ceil((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function isGroupLocked(
  verifiedFields: Record<string, unknown>,
  columns: readonly string[]
): boolean {
  return columns.some((c) => Boolean(verifiedFields[c]));
}

export function UniversityDetailClient({
  university,
  countryName,
  cityName,
  cityImageUrl,
  cityImageFetchedAt,
  programs,
  shortlistItemId,
  profiles,
  assessments,
  countryGuide,
  cityGuide,
  visaAssessments,
  fxRates,
  countryNamesById,
  currentUserId,
  slotByUserId = {},
}: {
  university: UniversityRow;
  countryName: string | null;
  cityName: string | null;
  cityImageUrl?: string | null;
  cityImageFetchedAt?: string | null;
  programs: ProgramRow[];
  shortlistItemId: string | null;
  profiles: UserProfileRow[];
  assessments: AssessmentRow[];
  countryGuide: CountryGuideRow | null;
  cityGuide: CityGuideRow | null;
  visaAssessments: VisaAssessmentRow[];
  fxRates: FxRateMap;
  countryNamesById: Record<string, string>;
  currentUserId: string;
  slotByUserId?: Record<string, 1 | 2>;
}) {
  const router = useRouter();
  const callerProfile = profiles.find((p) => p.user_id === currentUserId);
  const referenceCurrency = callerProfile?.reference_currency ?? "USD";
  const [activeTab, setActiveTab] = useState<"overview" | "programs" | "relocation">(
    "overview"
  );
  const [coverUrl, setCoverUrl] = useState<string | null>(university.image_url);
  const [editing, setEditing] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState(university.website_url ?? "");
  const [admissionsUrl, setAdmissionsUrl] = useState(university.admissions_url ?? "");
  const [portalType, setPortalType] = useState<string>(university.portal_type ?? "");
  const [centralizedPortalName, setCentralizedPortalName] = useState(
    university.centralized_portal_name ?? ""
  );
  const [feeAmount, setFeeAmount] = useState(
    university.application_fee_amount != null
      ? String(university.application_fee_amount)
      : ""
  );
  const [feeCurrency, setFeeCurrency] = useState(
    university.application_fee_currency ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [shortlisting, setShortlisting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshBanner, setRefreshBanner] = useState<RefreshBannerState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cityDialogMode, setCityDialogMode] = useState<"shortlist" | "assign_only" | null>(
    null
  );
  const [pendingModal, setPendingModal] = useState<{
    title: string;
    table:
      | "universities"
      | "university_programs"
      | "university_profile_assessments";
    recordId: string;
    pending: Json | null;
  } | null>(null);

  const verifiedFields = (university.verified_fields ?? {}) as Record<string, unknown>;
  const universityPending = parsePendingUpdate(university.pending_ai_update);
  const universityConflictCount = universityPending
    ? Object.keys(universityPending.fields).length
    : 0;
  const intakes = parseIntakes(university.intakes);
  const coverTriggeredForIdRef = useRef<string | null>(null);

  useEffect(() => {
    setCoverUrl(university.image_url);
  }, [university.image_url]);

  useEffect(() => {
    if (coverTriggeredForIdRef.current === university.id) return;
    coverTriggeredForIdRef.current = university.id;

    let cancelled = false;
    const tasks: Promise<unknown>[] = [];
    if (
      university.image_url === null &&
      !isCoverCacheFresh(university.image_url, university.image_fetched_at)
    ) {
      tasks.push(
        fetch("/api/media/cover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "university", id: university.id }),
        })
          .then((res) => (res.ok ? (res.json() as Promise<{ imageUrl?: string | null }>) : null))
          .then((payload) => {
            if (!cancelled && payload?.imageUrl) {
              setCoverUrl(payload.imageUrl);
            }
          })
          .catch(() => undefined)
      );
    }

    if (
      university.city_id &&
      (cityImageUrl ?? null) === null &&
      !isCoverCacheFresh(cityImageUrl ?? null, cityImageFetchedAt ?? null)
    ) {
      tasks.push(
        fetch("/api/media/cover", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "city", id: university.city_id }),
        }).catch(() => undefined)
      );
    }

    if (tasks.length > 0) {
      void Promise.allSettled(tasks);
    }

    return () => {
      cancelled = true;
    };
  }, [
    university.id,
    university.image_url,
    university.image_fetched_at,
    university.city_id,
    cityImageUrl,
    cityImageFetchedAt,
  ]);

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

  async function handleRefreshLiveData(force = false) {
    setRefreshing(true);
    setError(null);
    setRefreshBanner(null);

    try {
      const response = await fetch("/api/ai/university/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          universityId: university.id,
          force,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
        retryAfterSeconds?: number;
        partial?: boolean;
        droppedFields?: string[];
        pendingConflictsCount?: number;
        quota?: {
          calls_used: number;
          calls_cap: number;
        } | null;
      };

      if (!response.ok || !payload.ok) {
        if (payload.code === "COOLDOWN_ACTIVE") {
          setRefreshBanner({
            tone: "warning",
            title: "12-hour refresh cooldown active",
            detail: `Cached grounded data is less than 12 hours old (cooldown clears in ${formatRetryWindow(
              payload.retryAfterSeconds
            )}). You can force a fresh search if needed.`,
            canForceRefresh: true,
          });
          return;
        }

        if (payload.code === "AI_QUOTA_EXCEEDED") {
          setRefreshBanner({
            tone: "error",
            title: "Monthly AI quota exhausted",
            detail:
              payload.message ??
              "Monthly Gemini quota reached. Cached data and manual editing remain fully available offline.",
          });
          return;
        }

        setRefreshBanner({
          tone: "error",
          title: "Live refresh failed — cached data preserved",
          detail:
            payload.message ??
            "Upstream AI grounding failed. Existing cached and manually verified fields are untouched.",
        });
        return;
      }

      const dropped = payload.droppedFields ?? [];
      const conflicts = payload.pendingConflictsCount ?? 0;
      const quotaNote = payload.quota
        ? ` Monthly quota: ${payload.quota.calls_used}/${payload.quota.calls_cap} calls.`
        : "";

      if (dropped.length > 0 || conflicts > 0) {
        const parts: string[] = [];
        if (dropped.length > 0) {
          parts.push(
            `Partial salvage: ${dropped.length} malformed field(s) dropped (${dropped.join(
              ", "
            )}); valid data saved.`
          );
        }
        if (conflicts > 0) {
          parts.push(
            `${conflicts} verified field group(s) changed upstream and were staged for your approval.`
          );
        }
        setRefreshBanner({
          tone: "warning",
          title: "Live data updated with review items",
          detail: `${parts.join(" ")}${quotaNote}`,
        });
      } else {
        setRefreshBanner({
          tone: "success",
          title: "Live university intelligence refreshed",
          detail: `Grounded admissions facts, validated links, and both profile assessments are up to date.${quotaNote}`,
        });
      }

      router.refresh();
    } catch {
      setRefreshBanner({
        tone: "error",
        title: "Network error during live refresh",
        detail:
          "Could not reach the AI refresh endpoint. Cached data and manual editing continue to work offline.",
      });
    } finally {
      setRefreshing(false);
    }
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
        application_fee_amount:
          parsedFee !== null && Number.isFinite(parsedFee) ? parsedFee : null,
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
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-3.5 text-xs text-[#FDE68A] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              <strong>City not set:</strong> Assign a city before shortlisting this university into a shared City Plan.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCityDialogMode("assign_only")}
            className="min-h-[36px] self-start rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-4 py-1.5 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/30 sm:self-auto"
          >
            Set City
          </button>
        </div>
      )}

      {/* Atmospheric Spotify-style Hero Banner */}
      <div className="relative overflow-hidden rounded-[24px] border border-white/[0.06] bg-[#18181B]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(212,126,82,0.16),rgba(124,144,184,0.08)_48%,transparent_80%)]"
        />
        <div className="relative z-10 p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <CoverArt
                imageUrl={coverUrl}
                title={university.name}
                subtitle={cityName ?? countryName}
                kind="university"
                monogramSize="lg"
                className="h-36 w-full shrink-0 rounded-2xl border border-white/[0.08] shadow-xl sm:h-32 sm:w-32"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-serif-display text-2xl font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-3xl">
                    {university.name}
                  </h1>
                  <SourceBadge source={university.source} />
                </div>
                {university.aliases.length > 0 && (
                  <p className="mt-1 line-clamp-1 text-xs text-[#7A7A82]">
                    Also known as: {university.aliases.join(" · ")}
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[#A3A3A8]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#D47E52]" />
                    {cityName ? `${cityName}, ` : ""}
                    {countryName ?? university.country_id}
                  </span>
                  <LinkStatusBadge
                    compact
                    table="universities"
                    recordId={university.id}
                    column="admissions_url"
                    url={university.admissions_url}
                    status={university.admissions_url_status}
                    universityName={university.name}
                    cityName={cityName}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={refreshing}
                onClick={() => handleRefreshLiveData(false)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#D47E52] px-5 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {refreshing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>
                  {refreshing
                    ? "Fetching Live Data (10–40s)..."
                    : university.last_fetched_at
                      ? "Refresh Live Data"
                      : "Fetch Live Data"}
                </span>
              </button>

              {shortlistItemId ? (
                <Link
                  href="/city-plans"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/12 px-4 py-2 text-xs font-medium text-[#6EE7B7] transition hover:bg-[#34D399]/20"
                >
                  <Check className="h-4 w-4" />
                  Shortlisted — Open City Plans
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={shortlisting}
                  onClick={handleShortlist}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.18] hover:bg-[#2B2B31] disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {shortlisting ? "Adding..." : "Add to Shortlist"}
                </button>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-center gap-1.5 overflow-x-auto rounded-full border border-white/[0.06] bg-[#141417] p-1 no-scrollbar sm:inline-flex">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs transition ${
                activeTab === "overview"
                  ? "bg-[#D47E52] font-semibold text-[#111113]"
                  : "font-medium text-[#A3A3A8] hover:text-[#F5F2EB]"
              }`}
            >
              Overview &amp; Eligibility
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("programs")}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs transition ${
                activeTab === "programs"
                  ? "bg-[#D47E52] font-semibold text-[#111113]"
                  : "font-medium text-[#A3A3A8] hover:text-[#F5F2EB]"
              }`}
            >
              <span>Programs</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  activeTab === "programs"
                    ? "bg-[#111113]/15 text-[#111113]"
                    : "bg-[#232327] text-[#A3A3A8]"
                }`}
              >
                {programs.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("relocation")}
              className={`min-h-[38px] shrink-0 rounded-full px-4 py-1.5 text-xs transition ${
                activeTab === "relocation"
                  ? "bg-[#D47E52] font-semibold text-[#111113]"
                  : "font-medium text-[#A3A3A8] hover:text-[#F5F2EB]"
              }`}
            >
              Relocation &amp; Visa
            </button>
          </div>
        </div>
      </div>

      {refreshBanner && (
        <div
          role={refreshBanner.tone === "error" ? "alert" : "status"}
          className={`flex flex-col justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs sm:flex-row sm:items-center ${
            refreshBanner.tone === "success"
              ? "border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]"
              : refreshBanner.tone === "warning"
                ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FDE68A]"
                : "border-[#F87171]/30 bg-[#F87171]/10 text-[#FECACA]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {refreshBanner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">{refreshBanner.title}</p>
              <p className="mt-0.5 opacity-90">{refreshBanner.detail}</p>
            </div>
          </div>

          {refreshBanner.canForceRefresh && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => handleRefreshLiveData(true)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/30 disabled:opacity-50 sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Force Refresh Anyway</span>
            </button>
          )}
        </div>
      )}

      {universityConflictCount > 0 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-4 py-3.5 text-xs text-[#FDE68A] sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              <strong>
                {universityConflictCount} pending AI update
                {universityConflictCount === 1 ? "" : "s"}
              </strong>{" "}
              for verified university facts — review before applying.
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              setPendingModal({
                title: `Pending AI Updates — ${university.name}`,
                table: "universities",
                recordId: university.id,
                pending: university.pending_ai_update,
              })
            }
            className="min-h-[36px] self-start rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-4 py-1.5 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/30 sm:self-auto"
          >
            Review Conflicts
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F87171]/30 bg-[#F87171]/10 px-4 py-3 text-sm text-[#FECACA]"
        >
          {error}
        </div>
      )}

      {activeTab === "overview" ? (
        <>
          <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#F5F2EB]">
                  Institutional Facts
                </h2>
                {university.last_fetched_at && (
                  <p className="mt-0.5 text-[11px] text-[#7A7A82]">
                    Last grounded fetch:{" "}
                    {new Date(university.last_fetched_at).toLocaleString()}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editing ? "Close Editor" : "Edit Manually"}
              </button>
            </div>

            {editing ? (
              <form onSubmit={handleSaveFacts} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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
                    <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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
                      <option value="email_other">Email/Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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
                    <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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
                    <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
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
                    className="min-h-[40px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[40px] rounded-full bg-[#D47E52] px-5 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save & Lock Verified"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <dl className="grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-[#7A7A82]">
                      Website
                      {Boolean(verifiedFields.website_url) && (
                        <Lock className="h-3 w-3 text-[#34D399]" />
                      )}
                    </dt>
                    <dd className="mt-1">
                      {university.website_url ? (
                        <a
                          href={university.website_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 break-all text-xs text-[#C9D5EC] hover:text-[#DCE5F5] hover:underline"
                        >
                          {university.website_url}{" "}
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ) : (
                        <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center justify-between gap-2 text-xs text-[#7A7A82]">
                      <span>Admissions Portal URL</span>
                      <VerifiedBadge
                        compact
                        table="universities"
                        recordId={university.id}
                        fieldGroupKey="admissions_url"
                        verified={isGroupLocked(verifiedFields, ["admissions_url"])}
                      />
                    </dt>
                    <dd className="mt-1 space-y-2">
                      {university.admissions_url ? (
                        <a
                          href={university.admissions_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 break-all text-xs text-[#C9D5EC] hover:text-[#DCE5F5] hover:underline"
                        >
                          {university.admissions_url}{" "}
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ) : (
                        <EmptyNull value={null} onAddClick={() => setEditing(true)} />
                      )}
                      <div>
                        <LinkStatusBadge
                          table="universities"
                          recordId={university.id}
                          column="admissions_url"
                          url={university.admissions_url}
                          status={university.admissions_url_status}
                          universityName={university.name}
                          cityName={cityName}
                        />
                      </div>
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center justify-between gap-2 text-xs text-[#7A7A82]">
                      <span>Portal Type &amp; Name</span>
                      <div className="flex items-center gap-1">
                        <VerifiedBadge
                          compact
                          label="Type"
                          table="universities"
                          recordId={university.id}
                          fieldGroupKey="portal_type"
                          verified={isGroupLocked(verifiedFields, ["portal_type"])}
                        />
                        <VerifiedBadge
                          compact
                          label="Portal"
                          table="universities"
                          recordId={university.id}
                          fieldGroupKey="centralized_portal_name"
                          verified={isGroupLocked(verifiedFields, [
                            "centralized_portal_name",
                          ])}
                        />
                      </div>
                    </dt>
                    <dd className="mt-1 text-xs text-[#F5F2EB]">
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
                    <dt className="flex items-center justify-between gap-2 text-xs text-[#7A7A82]">
                      <span>Application Fee</span>
                      <VerifiedBadge
                        compact
                        table="universities"
                        recordId={university.id}
                        fieldGroupKey="application_fee"
                        verified={isGroupLocked(verifiedFields, [
                          "application_fee_amount",
                          "application_fee_currency",
                        ])}
                      />
                    </dt>
                    <dd className="mt-1 text-xs tabular-nums text-[#F5F2EB]">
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

                {/* Intakes */}
                <div className="border-t border-white/[0.06] pt-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A3A3A8]">
                      <Calendar className="h-3.5 w-3.5 text-[#D47E52]" />
                      Application Intakes &amp; Deadlines
                    </span>
                    <VerifiedBadge
                      compact
                      table="universities"
                      recordId={university.id}
                      fieldGroupKey="intakes"
                      verified={isGroupLocked(verifiedFields, ["intakes"])}
                    />
                  </div>
                  {intakes.length === 0 ? (
                    <EmptyNull value={null} className="text-xs" />
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {intakes.map((intake, idx) => (
                        <div
                          key={`${intake.label}-${idx}`}
                          className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5 text-xs"
                        >
                          <div className="font-medium text-[#F5F2EB]">
                            {intake.label}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#A3A3A8]">
                            {intake.term && <span>{intake.term}</span>}
                            <span className="font-mono tabular-nums text-[#F5F2EB]">
                              {intake.deadline_date ?? "Deadline TBD"}
                            </span>
                          </div>
                          {intake.notes && (
                            <p className="mt-1 text-[11px] text-[#7A7A82]">
                              {intake.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Source URLs */}
                {university.source_urls.length > 0 && (
                  <div className="border-t border-white/[0.06] pt-4">
                    <p className="mb-2 text-[11px] font-medium text-[#7A7A82]">
                      Grounded Sources
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {university.source_urls.map((url, idx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#232327] px-3 py-1 text-[11px] text-[#C9D5EC] transition hover:border-[#7C90B8]/40 hover:text-[#DCE5F5]"
                        >
                          <span>Source {idx + 1}</span>
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          <ProfileAssessments
            profiles={profiles}
            assessments={assessments}
            currentUserId={currentUserId}
            slotByUserId={slotByUserId}
            referenceCurrency={referenceCurrency}
            fxRates={fxRates}
            onOpenPendingModal={(opts) => setPendingModal(opts)}
          />
        </>
      ) : activeTab === "programs" ? (
        <ProgramPicker
          universityId={university.id}
          universityName={university.name}
          cityName={cityName}
          programs={programs}
        />
      ) : (
        <RelocationTab
          countryId={university.country_id}
          countryName={countryName ?? university.country_id}
          cityId={university.city_id}
          cityName={cityName}
          countryGuide={countryGuide}
          cityGuide={cityGuide}
          visaAssessments={visaAssessments}
          profiles={profiles}
          currentUserId={currentUserId}
          fxRates={fxRates}
          countryNamesById={countryNamesById}
          slotByUserId={slotByUserId}
        />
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

      {pendingModal && (
        <PendingDiffModal
          open={Boolean(pendingModal)}
          onClose={() => setPendingModal(null)}
          title={pendingModal.title}
          table={pendingModal.table}
          recordId={pendingModal.recordId}
          pending={parsePendingUpdate(
            pendingModal.table === "universities"
              ? university.pending_ai_update
              : assessments.find((a) => a.id === pendingModal.recordId)
                  ?.pending_ai_update ?? pendingModal.pending
          )}
        />
      )}
    </div>
  );
}
