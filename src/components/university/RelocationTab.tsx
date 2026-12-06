"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { updateManualField } from "@/actions/universities";
import { ToneBadge } from "@/components/ui/Badge";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { FxAmount, FxAttributionFooter } from "@/components/ui/FxAmount";
import {
  PendingDiffModal,
  parsePendingUpdate,
} from "@/components/university/PendingDiffModal";
import { VerifiedBadge } from "@/components/university/VerifiedBadge";
import type { EditableAiTable } from "@/lib/ai/verified-merge";
import type { RelocationScope } from "@/lib/ai/schemas/relocation";
import type { Database, Json } from "@/lib/db/types";
import {
  computeCityMonthlyTotals,
  isRelocationGuideStale,
  isVisaAssessmentStale,
} from "@/lib/domain/compare";
import type { FxRateMap } from "@/lib/fx/convert";

type CountryGuideRow =
  Database["public"]["Tables"]["country_relocation_guides"]["Row"];
type CityGuideRow =
  Database["public"]["Tables"]["city_relocation_guides"]["Row"];
type VisaAssessmentRow =
  Database["public"]["Tables"]["country_visa_assessments"]["Row"];
type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

interface ProvenanceInfo {
  basis: "official_rule" | "estimate";
  source_urls: string[];
  source_date: string | null;
}

interface RefreshBannerState {
  tone: "success" | "warning" | "error";
  title: string;
  detail: string;
  canForceScope?: RelocationScope;
}

const INPUT_CLASS =
  "min-h-[40px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-xs";

function formatRetryWindow(seconds?: number): string {
  if (!seconds || seconds <= 0) return "shortly";
  const hours = Math.floor(seconds / 3600);
  const mins = Math.ceil((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function isGroupLocked(
  verifiedFields: Json | null | undefined,
  columns: readonly string[]
): boolean {
  if (!verifiedFields || typeof verifiedFields !== "object" || Array.isArray(verifiedFields)) {
    return false;
  }
  const obj = verifiedFields as Record<string, unknown>;
  return columns.some((c) => Boolean(obj[c]));
}

function getProvenance(
  fieldProvenance: Json | null | undefined,
  col: string
): ProvenanceInfo | null {
  if (
    !fieldProvenance ||
    typeof fieldProvenance !== "object" ||
    Array.isArray(fieldProvenance)
  ) {
    return null;
  }
  const entry = (fieldProvenance as Record<string, unknown>)[col];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const obj = entry as Record<string, unknown>;
  if (obj.basis !== "official_rule" && obj.basis !== "estimate") return null;
  return {
    basis: obj.basis,
    source_urls: Array.isArray(obj.source_urls)
      ? obj.source_urls.filter((u): u is string => typeof u === "string")
      : [],
    source_date: typeof obj.source_date === "string" ? obj.source_date : null,
  };
}

function ProvenancePill({ prov }: { prov: ProvenanceInfo | null }) {
  if (!prov) return null;
  return (
    <span
      title={
        prov.source_urls[0]
          ? `Source: ${prov.source_urls[0]}`
          : undefined
      }
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
        prov.basis === "official_rule"
          ? "border-[#7C90B8]/35 bg-[#7C90B8]/14 text-[#C9D5EC]"
          : "border-white/[0.08] bg-[#232327] text-[#A3A3A8]"
      }`}
    >
      <span>{prov.basis === "official_rule" ? "Official Rule" : "Estimate"}</span>
      {prov.source_date && (
        <span className="tabular-nums opacity-75">· {prov.source_date}</span>
      )}
    </span>
  );
}

function SourceLinksRow({ urls }: { urls: string[] }) {
  if (!urls || urls.length === 0) return null;
  return (
    <div className="mt-4 border-t border-white/[0.06] pt-3">
      <p className="mb-1.5 text-[11px] font-medium text-[#7A7A82]">
        Grounded Sources
      </p>
      <div className="flex flex-wrap gap-1.5">
        {urls.map((url, idx) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#232327] px-2.5 py-0.5 text-[11px] text-[#C9D5EC] transition hover:border-[#7C90B8]/40 hover:text-[#DCE5F5]"
          >
            <span>Source {idx + 1}</span>
            <ExternalLink className="h-2.5 w-2.5" />
          </a>
        ))}
      </div>
    </div>
  );
}

export function RelocationTab({
  countryId,
  countryName,
  cityId,
  cityName,
  countryGuide,
  cityGuide,
  visaAssessments,
  profiles,
  currentUserId,
  fxRates,
  countryNamesById = {},
  compact = false,
  slotByUserId = {},
}: {
  countryId: string;
  countryName: string;
  cityId: string | null;
  cityName: string | null;
  countryGuide: CountryGuideRow | null;
  cityGuide: CityGuideRow | null;
  visaAssessments: VisaAssessmentRow[];
  profiles: UserProfileRow[];
  currentUserId: string;
  fxRates: FxRateMap;
  countryNamesById?: Record<string, string>;
  compact?: boolean;
  slotByUserId?: Record<string, 1 | 2>;
}) {
  const router = useRouter();
  const callerProfile = profiles.find((p) => p.user_id === currentUserId);
  const referenceCurrency = callerProfile?.reference_currency ?? "USD";

  const [refreshScope, setRefreshScope] = useState<RelocationScope | null>(null);
  const [banner, setBanner] = useState<RefreshBannerState | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const [editingCountry, setEditingCountry] = useState(false);
  const [editingCity, setEditingCity] = useState(false);
  const [editingVisaId, setEditingVisaId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Country edit draft
  const [cCurrency, setCCurrency] = useState(countryGuide?.local_currency ?? "");
  const [cPswName, setCPswName] = useState(countryGuide?.psw_permit_name ?? "");
  const [cPswMonths, setCPswMonths] = useState(
    countryGuide?.psw_duration_months != null
      ? String(countryGuide.psw_duration_months)
      : ""
  );
  const [cWorkTerm, setCWorkTerm] = useState(
    countryGuide?.work_hours_term_weekly != null
      ? String(countryGuide.work_hours_term_weekly)
      : ""
  );
  const [cWorkBreak, setCWorkBreak] = useState(
    countryGuide?.work_hours_break_weekly != null
      ? String(countryGuide.work_hours_break_weekly)
      : ""
  );
  const [cWageMin, setCWageMin] = useState(
    countryGuide?.student_wage_hourly_min != null
      ? String(countryGuide.student_wage_hourly_min)
      : ""
  );
  const [cWageTypical, setCWageTypical] = useState(
    countryGuide?.student_wage_hourly_typical != null
      ? String(countryGuide.student_wage_hourly_typical)
      : ""
  );
  const [cPrYears, setCPrYears] = useState(
    countryGuide?.pr_min_years != null ? String(countryGuide.pr_min_years) : ""
  );
  const [cCitYears, setCCitYears] = useState(
    countryGuide?.citizenship_min_years != null
      ? String(countryGuide.citizenship_min_years)
      : ""
  );
  const [cDualCit, setCDualCit] = useState<string>(
    countryGuide?.dual_citizenship_allowed == null
      ? ""
      : countryGuide.dual_citizenship_allowed
        ? "true"
        : "false"
  );
  const [cHealthcare, setCHealthcare] = useState(
    countryGuide?.healthcare_summary ?? ""
  );
  const [cDependent, setCDependent] = useState(
    countryGuide?.dependent_visa_rules ?? ""
  );

  // City edit draft
  const [cityCurrency, setCityCurrency] = useState(cityGuide?.cost_currency ?? "");
  const [cityShared, setCityShared] = useState(
    cityGuide?.rent_shared_room_monthly != null
      ? String(cityGuide.rent_shared_room_monthly)
      : ""
  );
  const [cityStudio, setCityStudio] = useState(
    cityGuide?.rent_studio_monthly != null ? String(cityGuide.rent_studio_monthly) : ""
  );
  const [cityGroceries, setCityGroceries] = useState(
    cityGuide?.groceries_monthly != null ? String(cityGuide.groceries_monthly) : ""
  );
  const [cityTransit, setCityTransit] = useState(
    cityGuide?.transit_pass_monthly != null
      ? String(cityGuide.transit_pass_monthly)
      : ""
  );
  const [cityInsurance, setCityInsurance] = useState(
    cityGuide?.insurance_monthly != null ? String(cityGuide.insurance_monthly) : ""
  );
  const [cityLanguage, setCityLanguage] = useState(
    cityGuide?.local_language_for_jobs ?? ""
  );
  const [cityMarket, setCityMarket] = useState(cityGuide?.graduate_job_market ?? "");
  const [citySafety, setCitySafety] = useState(cityGuide?.safety_summary ?? "");
  const [cityClimate, setCityClimate] = useState(cityGuide?.climate_summary ?? "");

  // Visa edit draft
  const [vName, setVName] = useState("");
  const [vProofAmt, setVProofAmt] = useState("");
  const [vProofCcy, setVProofCcy] = useState("");
  const [vProofPeriod, setVProofPeriod] = useState("");
  const [vProofMethod, setVProofMethod] = useState("");
  const [vFeeAmt, setVFeeAmt] = useState("");
  const [vFeeCcy, setVFeeCcy] = useState("");
  const [vDaysMin, setVDaysMin] = useState("");
  const [vDaysMax, setVDaysMax] = useState("");
  const [vRules, setVRules] = useState("");
  const [vScholarship, setVScholarship] = useState("");

  const [pendingModal, setPendingModal] = useState<{
    title: string;
    table: EditableAiTable;
    recordId: string;
    pending: Json | null;
  } | null>(null);

  async function handleRefresh(scope: RelocationScope, force = false) {
    setRefreshScope(scope);
    setBanner(null);
    setEditError(null);

    try {
      const response = await fetch("/api/ai/relocation/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          countryId,
          ...(cityId ? { cityId } : {}),
          scope,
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
        quota?: { calls_used: number; calls_cap: number } | null;
      };

      if (!response.ok || !payload.ok) {
        if (payload.code === "COOLDOWN_ACTIVE") {
          setBanner({
            tone: "warning",
            title: "12-hour relocation cooldown active",
            detail: `Cached relocation data is less than 12 hours old (clears in ${formatRetryWindow(
              payload.retryAfterSeconds
            )}).`,
            canForceScope: scope,
          });
          return;
        }
        if (payload.code === "AI_QUOTA_EXCEEDED") {
          setBanner({
            tone: "error",
            title: "Monthly AI quota exhausted",
            detail:
              payload.message ??
              "Monthly Gemini quota reached. Cached guides and manual edits remain available offline.",
          });
          return;
        }
        setBanner({
          tone: "error",
          title: "Relocation refresh failed — cached data preserved",
          detail:
            payload.message ??
            "Upstream search/AI failed. Existing cached and verified fields are untouched.",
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
            `Partial salvage: ${dropped.length} malformed field(s) dropped (${dropped.join(", ")}).`
          );
        }
        if (conflicts > 0) {
          parts.push(
            `${conflicts} verified field group(s) changed upstream and were staged for review.`
          );
        }
        setBanner({
          tone: "warning",
          title: "Relocation intelligence updated with review items",
          detail: `${parts.join(" ")}${quotaNote}`,
        });
      } else {
        setBanner({
          tone: "success",
          title: "Relocation intelligence refreshed",
          detail: `Updated ${scope} relocation & provenance cache.${quotaNote}`,
        });
      }

      router.refresh();
    } catch {
      setBanner({
        tone: "error",
        title: "Network error during relocation refresh",
        detail: "Could not reach /api/ai/relocation/refresh. Cached data remains safe.",
      });
    } finally {
      setRefreshScope(null);
    }
  }

  function numOrNull(val: string): number | null {
    if (!val.trim()) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  async function handleSaveCountry(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setEditError(null);
    const res = await updateManualField({
      table: "country_relocation_guides",
      recordId: countryId,
      fields: {
        local_currency: cCurrency.trim().toUpperCase() || null,
        psw_permit_name: cPswName.trim() || null,
        psw_duration_months: numOrNull(cPswMonths),
        work_hours_term_weekly: numOrNull(cWorkTerm),
        work_hours_break_weekly: numOrNull(cWorkBreak),
        student_wage_hourly_min: numOrNull(cWageMin),
        student_wage_hourly_typical: numOrNull(cWageTypical),
        pr_min_years: numOrNull(cPrYears),
        citizenship_min_years: numOrNull(cCitYears),
        dual_citizenship_allowed:
          cDualCit === "" ? null : cDualCit === "true",
        healthcare_summary: cHealthcare.trim() || null,
        dependent_visa_rules: cDependent.trim() || null,
      },
      lockVerified: true,
    });
    setSaving(false);
    if (!res.ok) {
      setEditError(res.message);
      return;
    }
    setEditingCountry(false);
    router.refresh();
  }

  async function handleSaveCity(e: React.FormEvent) {
    e.preventDefault();
    if (!cityId) return;
    setSaving(true);
    setEditError(null);
    const res = await updateManualField({
      table: "city_relocation_guides",
      recordId: cityId,
      fields: {
        cost_currency: cityCurrency.trim().toUpperCase() || null,
        rent_shared_room_monthly: numOrNull(cityShared),
        rent_studio_monthly: numOrNull(cityStudio),
        groceries_monthly: numOrNull(cityGroceries),
        transit_pass_monthly: numOrNull(cityTransit),
        insurance_monthly: numOrNull(cityInsurance),
        local_language_for_jobs: cityLanguage.trim() || null,
        graduate_job_market: cityMarket.trim() || null,
        safety_summary: citySafety.trim() || null,
        climate_summary: cityClimate.trim() || null,
      },
      lockVerified: true,
    });
    setSaving(false);
    if (!res.ok) {
      setEditError(res.message);
      return;
    }
    setEditingCity(false);
    router.refresh();
  }

  function startEditVisa(v: VisaAssessmentRow) {
    setEditingVisaId(v.id);
    setVName(v.student_visa_name ?? "");
    setVProofAmt(
      v.financial_proof_amount != null ? String(v.financial_proof_amount) : ""
    );
    setVProofCcy(v.financial_proof_currency ?? "");
    setVProofPeriod(v.financial_proof_period ?? "");
    setVProofMethod(v.financial_proof_method ?? "");
    setVFeeAmt(v.visa_fee_amount != null ? String(v.visa_fee_amount) : "");
    setVFeeCcy(v.visa_fee_currency ?? "");
    setVDaysMin(
      v.processing_days_min != null ? String(v.processing_days_min) : ""
    );
    setVDaysMax(
      v.processing_days_max != null ? String(v.processing_days_max) : ""
    );
    setVRules(v.visa_rules_summary ?? "");
    setVScholarship(v.scholarship_eligibility ?? "");
  }

  async function handleSaveVisa(e: React.FormEvent, visaId: string) {
    e.preventDefault();
    setSaving(true);
    setEditError(null);
    const res = await updateManualField({
      table: "country_visa_assessments",
      recordId: visaId,
      fields: {
        student_visa_name: vName.trim() || null,
        financial_proof_amount: numOrNull(vProofAmt),
        financial_proof_currency: vProofCcy.trim().toUpperCase() || null,
        financial_proof_period: vProofPeriod.trim() || null,
        financial_proof_method: vProofMethod.trim() || null,
        visa_fee_amount: numOrNull(vFeeAmt),
        visa_fee_currency: vFeeCcy.trim().toUpperCase() || null,
        processing_days_min: numOrNull(vDaysMin),
        processing_days_max: numOrNull(vDaysMax),
        visa_rules_summary: vRules.trim() || null,
        scholarship_eligibility: vScholarship.trim() || null,
      },
      lockVerified: true,
    });
    setSaving(false);
    if (!res.ok) {
      setEditError(res.message);
      return;
    }
    setEditingVisaId(null);
    router.refresh();
  }

  const countryPending = parsePendingUpdate(countryGuide?.pending_ai_update);
  const cityPending = parsePendingUpdate(cityGuide?.pending_ai_update);
  const countryStale = countryGuide
    ? isRelocationGuideStale(
        countryGuide.last_fetched_at,
        countryGuide.field_provenance
      )
    : { stale: false, reason: null };
  const cityStale = cityGuide
    ? isRelocationGuideStale(cityGuide.last_fetched_at, cityGuide.field_provenance)
    : { stale: false, reason: null };
  const cityTotals = computeCityMonthlyTotals(cityGuide);

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      {/* Control Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#18181B] p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h2 className="text-sm font-semibold text-[#F5F2EB]">
            Relocation &amp; Visa Hub — {cityName ? `${cityName}, ` : ""}
            {countryName}
          </h2>
          <p className="mt-0.5 text-xs text-[#A3A3A8]">
            Shared country &amp; city cache across all universities in this location. Costs convert to{" "}
            <strong className="text-[#F5F2EB]">{referenceCurrency}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { scope: "all", label: "Refresh All", disabled: false },
              { scope: "country", label: "Country", disabled: false },
              { scope: "city", label: "City", disabled: !cityId },
              { scope: "visa", label: "Visa", disabled: false },
            ] as const
          ).map((btn) => {
            const busy = refreshScope === btn.scope;
            return (
              <button
                key={btn.scope}
                type="button"
                disabled={refreshScope !== null || btn.disabled}
                onClick={() => void handleRefresh(btn.scope, false)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  btn.scope === "all"
                    ? "bg-[#D47E52] font-semibold text-[#111113] hover:bg-[#E08B60]"
                    : "border border-white/[0.08] bg-[#232327] font-medium text-[#F5F2EB] hover:border-white/[0.16] hover:bg-[#2B2B31]"
                }`}
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : btn.scope === "all" ? (
                  <Sparkles className="h-3.5 w-3.5" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                <span>{busy ? "Fetching..." : btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex flex-col justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs sm:flex-row sm:items-center ${
            banner.tone === "success"
              ? "border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]"
              : banner.tone === "warning"
                ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FDE68A]"
                : "border-[#F87171]/30 bg-[#F87171]/10 text-[#FECACA]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">{banner.title}</p>
              <p className="mt-0.5 opacity-90">{banner.detail}</p>
            </div>
          </div>
          {banner.canForceScope && (
            <button
              type="button"
              disabled={refreshScope !== null}
              onClick={() => void handleRefresh(banner.canForceScope!, true)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/30 sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Force Refresh Anyway
            </button>
          )}
        </div>
      )}

      {editError && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F87171]/30 bg-[#F87171]/10 px-4 py-3 text-xs text-[#FECACA]"
        >
          {editError}
        </div>
      )}

      {/* 1. SHARED COUNTRY GUIDE */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="h-4 w-4 text-[#D47E52]" />
            <h3 className="text-sm font-semibold text-[#F5F2EB]">
              Country Guide — {countryName}
            </h3>
            {countryStale.stale && (
              <ToneBadge tone="warn">
                Stale ({countryStale.reason})
              </ToneBadge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {countryPending && (
              <button
                type="button"
                onClick={() =>
                  setPendingModal({
                    title: `Pending AI Updates — ${countryName} Guide`,
                    table: "country_relocation_guides",
                    recordId: countryId,
                    pending: countryGuide?.pending_ai_update ?? null,
                  })
                }
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-3 py-1 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/25"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Review {Object.keys(countryPending.fields).length} Conflict(s)
              </button>
            )}
            <button
              type="button"
              onClick={() => setEditingCountry((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              {editingCountry ? "Close Editor" : "Edit Manually"}
            </button>
          </div>
        </div>

        {editingCountry ? (
          <form onSubmit={handleSaveCountry} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Local Currency (ISO)</label>
                <input
                  type="text"
                  maxLength={3}
                  value={cCurrency}
                  onChange={(e) => setCCurrency(e.target.value.toUpperCase())}
                  placeholder="EUR"
                  className={`${INPUT_CLASS} uppercase`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">PSW Permit Name</label>
                <input
                  type="text"
                  value={cPswName}
                  onChange={(e) => setCPswName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">PSW Duration (Months)</label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={cPswMonths}
                  onChange={(e) => setCPswMonths(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Work Hrs/Wk (Term)</label>
                <input
                  type="number"
                  min={0}
                  max={168}
                  step="0.5"
                  value={cWorkTerm}
                  onChange={(e) => setCWorkTerm(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Work Hrs/Wk (Break)</label>
                <input
                  type="number"
                  min={0}
                  max={168}
                  step="0.5"
                  value={cWorkBreak}
                  onChange={(e) => setCWorkBreak(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Dual Citizenship Allowed</label>
                <select
                  value={cDualCit}
                  onChange={(e) => setCDualCit(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Unknown</option>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Student Wage Min (/hr)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cWageMin}
                  onChange={(e) => setCWageMin(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Student Wage Typical (/hr)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cWageTypical}
                  onChange={(e) => setCWageTypical(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs text-[#A3A3A8]">PR Min Yrs</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={cPrYears}
                    onChange={(e) => setCPrYears(e.target.value)}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#A3A3A8]">Citizenship Yrs</label>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={cCitYears}
                    onChange={(e) => setCCitYears(e.target.value)}
                    className={`${INPUT_CLASS} tabular-nums`}
                  />
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Healthcare Summary</label>
                <textarea
                  rows={2}
                  value={cHealthcare}
                  onChange={(e) => setCHealthcare(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Dependent Visa Rules</label>
                <textarea
                  rows={2}
                  value={cDependent}
                  onChange={(e) => setCDependent(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCountry(false)}
                className="min-h-[38px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save & Lock Verified"}
              </button>
            </div>
          </form>
        ) : !countryGuide ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#141417] p-5 text-xs text-[#A3A3A8]">
            No cached country relocation guide yet for {countryName}. Click{" "}
            <strong className="text-[#F5F2EB]">Refresh All / Country</strong> or{" "}
            <button
              type="button"
              onClick={() => setEditingCountry(true)}
              className="text-[#C9D5EC] underline hover:text-[#DCE5F5]"
            >
              add facts manually
            </button>
            .
          </div>
        ) : (
          <div>
            <dl className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="flex flex-wrap items-center justify-between gap-1 text-[#7A7A82]">
                  <span>Post-Study Work Permit</span>
                  <div className="flex items-center gap-1">
                    <ProvenancePill
                      prov={getProvenance(
                        countryGuide.field_provenance,
                        "psw_duration_months"
                      )}
                    />
                    <VerifiedBadge
                      compact
                      table="country_relocation_guides"
                      recordId={countryId}
                      fieldGroupKey="psw_duration_months"
                      verified={isGroupLocked(countryGuide.verified_fields, [
                        "psw_duration_months",
                      ])}
                    />
                  </div>
                </dt>
                <dd className="mt-1 space-y-1 text-[#F5F2EB]">
                  <div className="font-medium tabular-nums">
                    {countryGuide.psw_duration_months != null ? (
                      `${countryGuide.psw_duration_months} months`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    )}
                    {countryGuide.psw_permit_name
                      ? ` · ${countryGuide.psw_permit_name}`
                      : ""}
                  </div>
                  {countryGuide.psw_eligibility && (
                    <p className="text-[11px] text-[#A3A3A8]">
                      {countryGuide.psw_eligibility}
                    </p>
                  )}
                  {countryGuide.psw_job_search_rules && (
                    <p className="text-[11px] text-[#7A7A82]">
                      {countryGuide.psw_job_search_rules}
                    </p>
                  )}
                </dd>
              </div>

              <div>
                <dt className="flex flex-wrap items-center justify-between gap-1 text-[#7A7A82]">
                  <span>Student Work Rights</span>
                  <div className="flex items-center gap-1">
                    <ProvenancePill
                      prov={getProvenance(
                        countryGuide.field_provenance,
                        "work_hours_term_weekly"
                      )}
                    />
                    <VerifiedBadge
                      compact
                      table="country_relocation_guides"
                      recordId={countryId}
                      fieldGroupKey="work_hours_term_weekly"
                      verified={isGroupLocked(countryGuide.verified_fields, [
                        "work_hours_term_weekly",
                      ])}
                    />
                  </div>
                </dt>
                <dd className="mt-1 space-y-1 text-[#F5F2EB] tabular-nums">
                  <div>
                    Term:{" "}
                    {countryGuide.work_hours_term_weekly != null ? (
                      `${countryGuide.work_hours_term_weekly} hrs/wk`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    )}{" "}
                    · Break:{" "}
                    {countryGuide.work_hours_break_weekly != null ? (
                      `${countryGuide.work_hours_break_weekly} hrs/wk`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    )}
                  </div>
                  <div className="text-[11px] text-[#A3A3A8]">
                    Hourly wage (min / typical):{" "}
                    <FxAmount
                      amount={countryGuide.student_wage_hourly_min}
                      currency={countryGuide.local_currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/hr"
                      maximumFractionDigits={2}
                      onAddClick={() => setEditingCountry(true)}
                    />{" "}
                    /{" "}
                    <FxAmount
                      amount={countryGuide.student_wage_hourly_typical}
                      currency={countryGuide.local_currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/hr"
                      maximumFractionDigits={2}
                      onAddClick={() => setEditingCountry(true)}
                    />
                  </div>
                  {countryGuide.work_rights_notes && (
                    <p className="text-[11px] text-[#7A7A82]">
                      {countryGuide.work_rights_notes}
                    </p>
                  )}
                </dd>
              </div>

              <div>
                <dt className="flex flex-wrap items-center justify-between gap-1 text-[#7A7A82]">
                  <span>PR &amp; Citizenship</span>
                  <div className="flex items-center gap-1">
                    <ProvenancePill
                      prov={getProvenance(
                        countryGuide.field_provenance,
                        "pr_min_years"
                      )}
                    />
                    <VerifiedBadge
                      compact
                      table="country_relocation_guides"
                      recordId={countryId}
                      fieldGroupKey="pr_min_years"
                      verified={isGroupLocked(countryGuide.verified_fields, [
                        "pr_min_years",
                      ])}
                    />
                  </div>
                </dt>
                <dd className="mt-1 space-y-1 text-[#F5F2EB] tabular-nums">
                  <div>
                    PR:{" "}
                    {countryGuide.pr_min_years != null ? (
                      `${countryGuide.pr_min_years} yrs`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    )}{" "}
                    · Citizenship:{" "}
                    {countryGuide.citizenship_min_years != null ? (
                      `${countryGuide.citizenship_min_years} yrs`
                    ) : (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    )}
                  </div>
                  <div className="text-[11px] text-[#A3A3A8]">
                    Dual citizenship:{" "}
                    {countryGuide.dual_citizenship_allowed === null ? (
                      <EmptyNull value={null} onAddClick={() => setEditingCountry(true)} />
                    ) : countryGuide.dual_citizenship_allowed ? (
                      "Allowed"
                    ) : (
                      "Restricted / Not allowed"
                    )}
                  </div>
                  {countryGuide.pr_requirements && (
                    <p className="text-[11px] text-[#7A7A82]">
                      PR: {countryGuide.pr_requirements}
                    </p>
                  )}
                  {countryGuide.citizenship_requirements && (
                    <p className="text-[11px] text-[#7A7A82]">
                      Citizenship: {countryGuide.citizenship_requirements}
                    </p>
                  )}
                </dd>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <div className="grid gap-4 border-t border-white/[0.06] pt-3.5 sm:grid-cols-2">
                  <div>
                    <dt className="flex items-center justify-between gap-2 text-[#7A7A82]">
                      <span>Healthcare Summary</span>
                      <VerifiedBadge
                        compact
                        table="country_relocation_guides"
                        recordId={countryId}
                        fieldGroupKey="healthcare_summary"
                        verified={isGroupLocked(countryGuide.verified_fields, [
                          "healthcare_summary",
                        ])}
                      />
                    </dt>
                    <dd className="mt-1 text-[#A3A3A8]">
                      <EmptyNull
                        value={countryGuide.healthcare_summary}
                        onAddClick={() => setEditingCountry(true)}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt className="flex items-center justify-between gap-2 text-[#7A7A82]">
                      <span>Dependent / Spouse Visa Rules</span>
                      <VerifiedBadge
                        compact
                        table="country_relocation_guides"
                        recordId={countryId}
                        fieldGroupKey="dependent_visa_rules"
                        verified={isGroupLocked(countryGuide.verified_fields, [
                          "dependent_visa_rules",
                        ])}
                      />
                    </dt>
                    <dd className="mt-1 text-[#A3A3A8]">
                      <EmptyNull
                        value={countryGuide.dependent_visa_rules}
                        onAddClick={() => setEditingCountry(true)}
                      />
                    </dd>
                  </div>
                </div>
              </div>
            </dl>
            <SourceLinksRow urls={countryGuide.source_urls} />
          </div>
        )}
      </section>

      {/* 2. SHARED CITY GUIDE */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="h-4 w-4 text-[#7C90B8]" />
            <h3 className="text-sm font-semibold text-[#F5F2EB]">
              City Cost &amp; Life — {cityName ?? "No City Assigned"}
            </h3>
            {cityStale.stale && (
              <ToneBadge tone="warn">Stale ({cityStale.reason})</ToneBadge>
            )}
          </div>
          {cityId && (
            <div className="flex flex-wrap items-center gap-2">
              {cityPending && (
                <button
                  type="button"
                  onClick={() =>
                    setPendingModal({
                      title: `Pending AI Updates — ${cityName ?? "City"} Guide`,
                      table: "city_relocation_guides",
                      recordId: cityId,
                      pending: cityGuide?.pending_ai_update ?? null,
                    })
                  }
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-3 py-1 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/25"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Review {Object.keys(cityPending.fields).length} Conflict(s)
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingCity((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                {editingCity ? "Close Editor" : "Edit Manually"}
              </button>
            </div>
          )}
        </div>

        {!cityId ? (
          <p className="text-xs text-[#7A7A82]">
            Assign a city to this university to load city-level monthly living costs and job-market intelligence.
          </p>
        ) : editingCity ? (
          <form onSubmit={handleSaveCity} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Cost Currency (ISO)</label>
                <input
                  type="text"
                  maxLength={3}
                  value={cityCurrency}
                  onChange={(e) => setCityCurrency(e.target.value.toUpperCase())}
                  placeholder="EUR"
                  className={`${INPUT_CLASS} uppercase`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Shared Room / mo</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cityShared}
                  onChange={(e) => setCityShared(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Studio / mo</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cityStudio}
                  onChange={(e) => setCityStudio(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Groceries / mo</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cityGroceries}
                  onChange={(e) => setCityGroceries(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Transit Pass / mo</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cityTransit}
                  onChange={(e) => setCityTransit(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Insurance / mo</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={cityInsurance}
                  onChange={(e) => setCityInsurance(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Local Language for Jobs</label>
                <input
                  type="text"
                  value={cityLanguage}
                  onChange={(e) => setCityLanguage(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Graduate Job Market</label>
                <input
                  type="text"
                  value={cityMarket}
                  onChange={(e) => setCityMarket(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Safety Summary</label>
                <input
                  type="text"
                  value={citySafety}
                  onChange={(e) => setCitySafety(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#A3A3A8]">Climate Summary</label>
                <input
                  type="text"
                  value={cityClimate}
                  onChange={(e) => setCityClimate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCity(false)}
                className="min-h-[38px] rounded-full border border-white/[0.08] bg-[#232327] px-4 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save & Lock Verified"}
              </button>
            </div>
          </form>
        ) : !cityGuide ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] bg-[#141417] p-5 text-xs text-[#A3A3A8]">
            No cached living-cost guide yet for {cityName}. Click{" "}
            <strong className="text-[#F5F2EB]">Refresh All / City</strong> or{" "}
            <button
              type="button"
              onClick={() => setEditingCity(true)}
              className="text-[#C9D5EC] underline hover:text-[#DCE5F5]"
            >
              enter costs manually
            </button>
            .
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A3A3A8]">
                <span>Monthly Cost Breakdown</span>
                <ProvenancePill
                  prov={getProvenance(
                    cityGuide.field_provenance,
                    "rent_shared_room_monthly"
                  )}
                />
              </div>
              <VerifiedBadge
                compact
                label={
                  isGroupLocked(cityGuide.verified_fields, [
                    "cost_currency",
                    "rent_shared_room_monthly",
                    "rent_studio_monthly",
                    "groceries_monthly",
                    "transit_pass_monthly",
                    "insurance_monthly",
                  ])
                    ? "Costs Verified"
                    : "Lock Costs"
                }
                table="city_relocation_guides"
                recordId={cityId}
                fieldGroupKey="city_costs"
                verified={isGroupLocked(cityGuide.verified_fields, [
                  "cost_currency",
                  "rent_shared_room_monthly",
                  "rent_studio_monthly",
                  "groceries_monthly",
                  "transit_pass_monthly",
                  "insurance_monthly",
                ])}
              />
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "Shared Room / mo", val: cityGuide.rent_shared_room_monthly },
                { label: "Studio / mo", val: cityGuide.rent_studio_monthly },
                { label: "Groceries / mo", val: cityGuide.groceries_monthly },
                { label: "Transit Pass / mo", val: cityGuide.transit_pass_monthly },
                { label: "Health Insurance / mo", val: cityGuide.insurance_monthly },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5"
                >
                  <div className="text-[11px] text-[#7A7A82]">{item.label}</div>
                  <div className="mt-1">
                    <FxAmount
                      amount={item.val}
                      currency={cityGuide.cost_currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      onAddClick={() => setEditingCity(true)}
                    />
                  </div>
                </div>
              ))}

              <div className="rounded-xl border border-[#D47E52]/30 bg-gradient-to-br from-[#D47E52]/[0.1] via-[#141417] to-[#7C90B8]/[0.08] p-3.5">
                <div className="text-[11px] font-medium text-[#F3CBB5]">
                  Est. Monthly Total (Shared / Studio)
                </div>
                <div className="mt-1.5 space-y-0.5 text-xs text-[#F5F2EB]">
                  <div>
                    Shared:{" "}
                    <FxAmount
                      amount={cityTotals.sharedTotal}
                      currency={cityTotals.currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/mo"
                    />
                  </div>
                  <div>
                    Studio:{" "}
                    <FxAmount
                      amount={cityTotals.studioTotal}
                      currency={cityTotals.currency}
                      referenceCurrency={referenceCurrency}
                      fxRates={fxRates}
                      suffix="/mo"
                    />
                  </div>
                </div>
              </div>
            </div>

            <dl className="grid gap-4 border-t border-white/[0.06] pt-3.5 text-xs sm:grid-cols-2">
              {(
                [
                  ["local_language_for_jobs", "Local Language for Jobs", cityGuide.local_language_for_jobs],
                  ["graduate_job_market", "Graduate Job Market", cityGuide.graduate_job_market],
                  ["safety_summary", "Safety Summary", cityGuide.safety_summary],
                  ["climate_summary", "Climate Summary", cityGuide.climate_summary],
                ] as const
              ).map(([key, label, value]) => (
                <div key={key}>
                  <dt className="flex items-center justify-between gap-2 text-[#7A7A82]">
                    <span>{label}</span>
                    <VerifiedBadge
                      compact
                      table="city_relocation_guides"
                      recordId={cityId}
                      fieldGroupKey={key}
                      verified={isGroupLocked(cityGuide.verified_fields, [key])}
                    />
                  </dt>
                  <dd className="mt-1 text-[#A3A3A8]">
                    <EmptyNull value={value} onAddClick={() => setEditingCity(true)} />
                  </dd>
                </div>
              ))}
            </dl>

            <FxAttributionFooter
              referenceCurrency={referenceCurrency}
              fxRates={fxRates}
              className="border-t border-white/[0.06] pt-3"
            />
            <SourceLinksRow urls={cityGuide.source_urls} />
          </div>
        )}
      </section>

      {/* 3. PER-USER VISA & FINANCIAL PROOF CARDS */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#34D399]" />
          <h3 className="text-sm font-semibold text-[#F5F2EB]">
            Student Visa &amp; Financial Proof (Per Applicant Passport)
          </h3>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {profiles.map((profile, idx) => {
            const visa = visaAssessments.find((v) => v.user_id === profile.user_id) ?? null;
            const slot: 1 | 2 = slotByUserId[profile.user_id] ?? (idx === 0 ? 1 : 2);
            const cardShell =
              slot === 1
                ? "border-[#D47E52]/25 bg-gradient-to-b from-[#D47E52]/[0.07] via-[#18181B] to-[#18181B]"
                : "border-[#7C90B8]/28 bg-gradient-to-b from-[#7C90B8]/[0.08] via-[#18181B] to-[#18181B]";
            const dotClass = slot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]";
            const passportLabel = profile.passport_country_id
              ? (countryNamesById[profile.passport_country_id] ??
                  profile.passport_country_id)
              : "Passport not set";
            const staleInfo = visa
              ? isVisaAssessmentStale({ assessment: visa, profile })
              : { stale: false, reason: null };
            const visaPending = parsePendingUpdate(visa?.pending_ai_update);
            const isEditingThisVisa = visa && editingVisaId === visa.id;

            return (
              <div
                key={profile.user_id}
                className={`rounded-2xl border p-5 ${cardShell}`}
              >
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                      <span className="text-sm font-semibold text-[#F5F2EB]">
                        {profile.display_name}
                      </span>
                      <span className="rounded-full border border-white/[0.08] bg-[#141417] px-2.5 py-0.5 text-[11px] text-[#A3A3A8]">
                        {passportLabel}
                      </span>
                      {staleInfo.stale && (
                        <ToneBadge tone="warn">
                          Stale: {staleInfo.reason}
                        </ToneBadge>
                      )}
                    </div>
                  </div>
                  {visa && (
                    <div className="flex items-center gap-1.5">
                      {visaPending && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingModal({
                              title: `Pending Visa Updates — ${profile.display_name}`,
                              table: "country_visa_assessments",
                              recordId: visa.id,
                              pending: visa.pending_ai_update,
                            })
                          }
                          className="min-h-[32px] rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 px-3 py-1 text-[11px] font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/25"
                        >
                          {Object.keys(visaPending.fields).length} Conflict(s)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          isEditingThisVisa
                            ? setEditingVisaId(null)
                            : startEditVisa(visa)
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-white/[0.08] bg-[#232327] px-3 py-1 text-[11px] font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
                      >
                        <Edit3 className="h-3 w-3" />
                        {isEditingThisVisa ? "Cancel" : "Edit"}
                      </button>
                    </div>
                  )}
                </div>

                {!visa ? (
                  <p className="text-xs text-[#7A7A82]">
                    No passport-specific visa assessment cached yet. Click{" "}
                    <strong className="text-[#F5F2EB]">Refresh All</strong> or{" "}
                    <strong className="text-[#F5F2EB]">Visa</strong> above to generate.
                  </p>
                ) : isEditingThisVisa ? (
                  <form
                    onSubmit={(e) => void handleSaveVisa(e, visa.id)}
                    className="space-y-3"
                  >
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Visa Name
                        </label>
                        <input
                          type="text"
                          value={vName}
                          onChange={(e) => setVName(e.target.value)}
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Financial Proof Amount
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={vProofAmt}
                          onChange={(e) => setVProofAmt(e.target.value)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Proof Currency (ISO)
                        </label>
                        <input
                          type="text"
                          maxLength={3}
                          value={vProofCcy}
                          onChange={(e) => setVProofCcy(e.target.value.toUpperCase())}
                          className={`${INPUT_CLASS} uppercase`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Proof Period
                        </label>
                        <input
                          type="text"
                          value={vProofPeriod}
                          onChange={(e) => setVProofPeriod(e.target.value)}
                          placeholder="per year"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Proof Method
                        </label>
                        <input
                          type="text"
                          value={vProofMethod}
                          onChange={(e) => setVProofMethod(e.target.value)}
                          placeholder="Blocked account"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Visa Fee Amount
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={vFeeAmt}
                          onChange={(e) => setVFeeAmt(e.target.value)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Visa Fee Currency (ISO)
                        </label>
                        <input
                          type="text"
                          maxLength={3}
                          value={vFeeCcy}
                          onChange={(e) => setVFeeCcy(e.target.value.toUpperCase())}
                          className={`${INPUT_CLASS} uppercase`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Min Days
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={vDaysMin}
                          onChange={(e) => setVDaysMin(e.target.value)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                          Max Days
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={vDaysMax}
                          onChange={(e) => setVDaysMax(e.target.value)}
                          className={`${INPUT_CLASS} tabular-nums`}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                        Visa Rules Summary
                      </label>
                      <textarea
                        rows={2}
                        value={vRules}
                        onChange={(e) => setVRules(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[#A3A3A8]">
                        Scholarship Eligibility
                      </label>
                      <textarea
                        rows={2}
                        value={vScholarship}
                        onChange={(e) => setVScholarship(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingVisaId(null)}
                        className="min-h-[36px] rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving}
                        className="min-h-[36px] rounded-full bg-[#D47E52] px-4 py-1 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
                      >
                        {saving ? "Saving..." : "Save & Lock"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[#7A7A82]">
                        <span>Visa Type</span>
                        <VerifiedBadge
                          compact
                          table="country_visa_assessments"
                          recordId={visa.id}
                          fieldGroupKey="student_visa_name"
                          verified={isGroupLocked(visa.verified_fields, [
                            "student_visa_name",
                          ])}
                        />
                      </div>
                      <p className="mt-0.5 font-medium text-[#F5F2EB]">
                        <EmptyNull value={visa.student_visa_name} />
                      </p>
                      {visa.visa_rules_summary && (
                        <p className="mt-1 text-[11px] text-[#A3A3A8]">
                          {visa.visa_rules_summary}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[#7A7A82]">
                        <span>Financial Proof</span>
                        <div className="flex items-center gap-1">
                          <ProvenancePill
                            prov={getProvenance(
                              visa.field_provenance,
                              "financial_proof_amount"
                            )}
                          />
                          <VerifiedBadge
                            compact
                            table="country_visa_assessments"
                            recordId={visa.id}
                            fieldGroupKey="financial_proof"
                            verified={isGroupLocked(visa.verified_fields, [
                              "financial_proof_amount",
                              "financial_proof_currency",
                            ])}
                          />
                        </div>
                      </div>
                      <div className="mt-1">
                        <FxAmount
                          amount={visa.financial_proof_amount}
                          currency={visa.financial_proof_currency}
                          referenceCurrency={referenceCurrency}
                          fxRates={fxRates}
                          suffix={
                            visa.financial_proof_period
                              ? ` (${visa.financial_proof_period})`
                              : ""
                          }
                        />
                      </div>
                      {visa.financial_proof_method && (
                        <p className="mt-1 text-[11px] text-[#A3A3A8]">
                          Method: {visa.financial_proof_method}
                        </p>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[#7A7A82]">
                          <span>Visa Fee</span>
                          <VerifiedBadge
                            compact
                            table="country_visa_assessments"
                            recordId={visa.id}
                            fieldGroupKey="visa_fee"
                            verified={isGroupLocked(visa.verified_fields, [
                              "visa_fee_amount",
                              "visa_fee_currency",
                            ])}
                          />
                        </div>
                        <div className="mt-1">
                          <FxAmount
                            amount={visa.visa_fee_amount}
                            currency={visa.visa_fee_currency}
                            referenceCurrency={referenceCurrency}
                            fxRates={fxRates}
                          />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-1 text-[#7A7A82]">
                          <span>Processing Time</span>
                          <VerifiedBadge
                            compact
                            table="country_visa_assessments"
                            recordId={visa.id}
                            fieldGroupKey="processing_days"
                            verified={isGroupLocked(visa.verified_fields, [
                              "processing_days_min",
                              "processing_days_max",
                            ])}
                          />
                        </div>
                        <div className="mt-1 tabular-nums text-[#F5F2EB]">
                          {visa.processing_days_min == null &&
                          visa.processing_days_max == null ? (
                            <EmptyNull value={null} />
                          ) : visa.processing_days_min != null &&
                            visa.processing_days_max != null ? (
                            `${visa.processing_days_min}–${visa.processing_days_max} days`
                          ) : (
                            `${visa.processing_days_min ?? visa.processing_days_max} days`
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="text-[#7A7A82]">Required Documents</span>
                      {visa.required_documents.length === 0 ? (
                        <div className="mt-1">
                          <EmptyNull value={null} />
                        </div>
                      ) : (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {visa.required_documents.map((doc) => (
                            <span
                              key={doc}
                              className="rounded-full border border-white/[0.08] bg-[#141417] px-2.5 py-0.5 text-[11px] text-[#A3A3A8]"
                            >
                              {doc}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-[#7A7A82]">Scholarship Eligibility</span>
                      <p className="mt-0.5 text-[#A3A3A8]">
                        <EmptyNull value={visa.scholarship_eligibility} />
                      </p>
                    </div>

                    <SourceLinksRow urls={visa.source_urls} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {pendingModal && (
        <PendingDiffModal
          open={Boolean(pendingModal)}
          onClose={() => setPendingModal(null)}
          title={pendingModal.title}
          table={pendingModal.table}
          recordId={pendingModal.recordId}
          pending={parsePendingUpdate(pendingModal.pending)}
        />
      )}
    </div>
  );
}
