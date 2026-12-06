"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Building2,
  Coins,
  FilterX,
  Globe2,
  MapPin,
  RotateCcw,
  Scale,
} from "lucide-react";
import { StatusBadge, ToneBadge } from "@/components/ui/Badge";
import { CoverArt } from "@/components/ui/CoverArt";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { FxAmount, FxAttributionFooter } from "@/components/ui/FxAmount";
import type {
  ApplicationStatus,
  Database,
  EligibilityTag,
} from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";
import {
  computeCityMonthlyTotals,
  computeCombinedAnnualTuition,
} from "@/lib/domain/compare";
import { formatCurrencyAmount, type FxRateMap } from "@/lib/fx/convert";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];
type UniversityRow = Database["public"]["Tables"]["universities"]["Row"];
type ShortlistRow = Database["public"]["Tables"]["shortlist_items"]["Row"];
type CityPlanRow = Database["public"]["Tables"]["city_plans"]["Row"];
type ApplicationRow = Database["public"]["Tables"]["user_applications"]["Row"];
type AssessmentRow =
  Database["public"]["Tables"]["university_profile_assessments"]["Row"];
type CountryGuideRow =
  Database["public"]["Tables"]["country_relocation_guides"]["Row"];
type CityGuideRow =
  Database["public"]["Tables"]["city_relocation_guides"]["Row"];
type VisaAssessmentRow =
  Database["public"]["Tables"]["country_visa_assessments"]["Row"];

export interface CompareMatrixEntry {
  shortlistItem: ShortlistRow;
  cityPlan: CityPlanRow;
  university: UniversityRow;
  countryName: string;
  cityName: string;
  cityImageUrl?: string | null;
  tracksByUserId: Record<string, ApplicationRow>;
  programNamesById: Record<string, string>;
  assessmentsByUserId: Record<string, AssessmentRow>;
  countryGuide: CountryGuideRow | null;
  cityGuide: CityGuideRow | null;
  visasByUserId: Record<string, VisaAssessmentRow>;
}

const SELECT_CLASS =
  "min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2 text-base text-[#F5F2EB] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-xs";

function EligibilityPill({ tag }: { tag: EligibilityTag | null | undefined }) {
  if (!tag) return <EmptyNull value={null} />;
  if (tag === "likely_eligible") {
    return <ToneBadge tone="success">Likely Eligible</ToneBadge>;
  }
  if (tag === "borderline") {
    return <ToneBadge tone="warn">Borderline</ToneBadge>;
  }
  return <ToneBadge tone="neutral">Verify Manually</ToneBadge>;
}

export function ComparisonMatrixTable({
  entries,
  profiles,
  currentUserId,
  referenceCurrency,
  fxRates,
  slotByUserId = {},
}: {
  entries: CompareMatrixEntry[];
  profiles: UserProfileRow[];
  currentUserId: string;
  referenceCurrency: string;
  fxRates: FxRateMap;
  slotByUserId?: Record<string, 1 | 2>;
}) {
  const [countryFilter, setCountryFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [intakeFilter, setIntakeFilter] = useState("");
  const [bothActiveOnly, setBothActiveOnly] = useState(false);

  const orderedProfiles = useMemo(() => {
    return [...profiles].sort((a, b) => {
      if (a.user_id === currentUserId) return -1;
      if (b.user_id === currentUserId) return 1;
      return a.display_name.localeCompare(b.display_name);
    });
  }, [profiles, currentUserId]);

  const countryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      map.set(e.cityPlan.country_id, e.countryName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries]);

  const cityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      if (!countryFilter || e.cityPlan.country_id === countryFilter) {
        map.set(e.cityPlan.city_id, e.cityName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [entries, countryFilter]);

  const intakeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      for (const track of Object.values(e.tracksByUserId)) {
        if (track.target_intake) set.add(track.target_intake);
      }
    }
    return Array.from(set).sort();
  }, [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (countryFilter && entry.cityPlan.country_id !== countryFilter) return false;
      if (cityFilter && entry.cityPlan.city_id !== cityFilter) return false;

      const tracks = Object.values(entry.tracksByUserId);
      if (statusFilter) {
        if (!tracks.some((t) => t.status === statusFilter)) return false;
      }
      if (intakeFilter) {
        if (!tracks.some((t) => t.target_intake === intakeFilter)) return false;
      }
      if (bothActiveOnly) {
        const activeCount = orderedProfiles.filter((p) => {
          const t = entry.tracksByUserId[p.user_id];
          return t && t.status !== "not_applying";
        }).length;
        if (activeCount < 2) return false;
      }
      return true;
    });
  }, [
    entries,
    countryFilter,
    cityFilter,
    statusFilter,
    intakeFilter,
    bothActiveOnly,
    orderedProfiles,
  ]);

  const kpis = useMemo(() => {
    const distinctCities = new Set(filteredEntries.map((e) => e.cityPlan.city_id)).size;
    let lowestTuition: number | null = null;
    let bestPsw: number | null = null;

    for (const e of filteredEntries) {
      const combined = computeCombinedAnnualTuition({
        entries: orderedProfiles.map((p) => ({
          userId: p.user_id,
          status: e.tracksByUserId[p.user_id]?.status ?? null,
          annualTuition:
            e.assessmentsByUserId[p.user_id]?.tuition_annual_amount ?? null,
          currency: e.assessmentsByUserId[p.user_id]?.tuition_currency ?? null,
        })),
        targetCurrency: referenceCurrency,
        fxRates,
      });
      if (
        combined.combinedConverted !== null &&
        (lowestTuition === null || combined.combinedConverted < lowestTuition)
      ) {
        lowestTuition = combined.combinedConverted;
      }

      const psw = e.countryGuide?.psw_duration_months ?? null;
      if (psw !== null && (bestPsw === null || psw > bestPsw)) {
        bestPsw = psw;
      }
    }

    return {
      shortlisted: filteredEntries.length,
      cities: distinctCities,
      lowestTuition,
      bestPsw,
    };
  }, [filteredEntries, orderedProfiles, referenceCurrency, fxRates]);

  const hasActiveFilters = Boolean(
    countryFilter || cityFilter || statusFilter || intakeFilter || bothActiveOnly
  );

  function resetFilters() {
    setCountryFilter("");
    setCityFilter("");
    setStatusFilter("");
    setIntakeFilter("");
    setBothActiveOnly(false);
  }

  function slotDotClass(userId: string, index: number): string {
    const slot: 1 | 2 = slotByUserId[userId] ?? (index === 0 ? 1 : 2);
    return slot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif-display text-3xl font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-4xl">
            Comparison Matrix
          </h1>
          <p className="mt-1.5 text-sm text-[#A3A3A8]">
            Side-by-side tuition, city living cost, post-study work, PR/citizenship, and visa comparison in{" "}
            <strong className="text-[#F5F2EB]">{referenceCurrency}</strong>.
          </p>
        </div>
        <Link
          href="/city-plans"
          className="inline-flex min-h-[40px] items-center self-start rounded-full border border-white/[0.08] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31] sm:self-auto"
        >
          Open City Plans
        </Link>
      </div>

      {/* Inline Summary Strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 rounded-2xl border border-white/[0.06] bg-[#18181B] px-5 py-3.5 text-xs">
        <div className="flex items-center gap-2">
          <Scale className="h-3.5 w-3.5 text-[#D47E52]" />
          <span className="text-[#A3A3A8]">Compared Schools:</span>
          <strong className="tabular-nums text-[#F5F2EB]">{kpis.shortlisted}</strong>
        </div>
        <div className="flex items-center gap-2">
          <MapPin className="h-3.5 w-3.5 text-[#7C90B8]" />
          <span className="text-[#A3A3A8]">City Plans:</span>
          <strong className="tabular-nums text-[#F5F2EB]">{kpis.cities}</strong>
        </div>
        <div className="flex items-center gap-2">
          <Coins className="h-3.5 w-3.5 text-[#34D399]" />
          <span className="text-[#A3A3A8]">Lowest Combined Tuition:</span>
          {kpis.lowestTuition !== null ? (
            <strong className="tabular-nums text-[#F5F2EB]">
              ≈ {formatCurrencyAmount(kpis.lowestTuition, referenceCurrency)}/yr
            </strong>
          ) : (
            <span className="italic text-[#7A7A82]">Not found — add manually</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Globe2 className="h-3.5 w-3.5 text-[#F59E0B]" />
          <span className="text-[#A3A3A8]">Longest Post-Study Work:</span>
          {kpis.bestPsw !== null ? (
            <strong className="tabular-nums text-[#F5F2EB]">{kpis.bestPsw} mo</strong>
          ) : (
            <span className="italic text-[#7A7A82]">Not found — add manually</span>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-3.5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-4 sm:p-5">
        {countryOptions.length > 0 && (
          <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
            <button
              type="button"
              onClick={() => {
                setCountryFilter("");
                setCityFilter("");
              }}
              className={`min-h-[34px] shrink-0 rounded-full border px-3.5 py-1 text-xs transition ${
                countryFilter === ""
                  ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                  : "border-white/[0.06] bg-[#232327] font-medium text-[#A3A3A8] hover:border-white/[0.14] hover:text-[#F5F2EB]"
              }`}
            >
              All Countries
            </button>
            {countryOptions.map(([id, name]) => {
              const active = countryFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setCountryFilter(id);
                    setCityFilter("");
                  }}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3.5 py-1 text-xs transition ${
                    active
                      ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                      : "border-white/[0.06] bg-[#232327] font-medium text-[#A3A3A8] hover:border-white/[0.14] hover:text-[#F5F2EB]"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={countryFilter}
            onChange={(e) => {
              setCountryFilter(e.target.value);
              setCityFilter("");
            }}
            aria-label="Filter comparison by country"
            className={SELECT_CLASS}
          >
            <option value="">All countries</option>
            {countryOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            aria-label="Filter comparison by city"
            className={SELECT_CLASS}
          >
            <option value="">All cities</option>
            {cityOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter comparison by status"
            className={SELECT_CLASS}
          >
            <option value="">All statuses</option>
            {(Object.keys(APPLICATION_STATUS_LABELS) as ApplicationStatus[]).map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABELS[s]}
              </option>
            ))}
          </select>

          <select
            value={intakeFilter}
            onChange={(e) => setIntakeFilter(e.target.value)}
            aria-label="Filter comparison by intake"
            className={SELECT_CLASS}
          >
            <option value="">All intakes</option>
            {intakeOptions.map((intake) => (
              <option key={intake} value={intake}>
                {intake}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-[#A3A3A8]">
            <input
              type="checkbox"
              checked={bothActiveOnly}
              onChange={(e) => setBothActiveOnly(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#141417] accent-[#D47E52]"
            />
            <span>Both users actively applying only</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#18181B] p-12 text-center">
          <FilterX className="mx-auto mb-3 h-7 w-7 text-[#7A7A82]" />
          <p className="text-sm font-medium text-[#F5F2EB]">
            {entries.length === 0
              ? "Shortlist universities to compare them side-by-side."
              : "No shortlisted universities match your current filters."}
          </p>
          <p className="mt-1 text-xs text-[#A3A3A8]">
            {entries.length === 0
              ? "Visit Discover to shortlist schools into shared City Plans."
              : "Clear or adjust the country, city, status, or intake filter above."}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Comparison Cards (< lg) — zero horizontal overflow */}
          <div className="space-y-3.5 lg:hidden">
            {filteredEntries.map((entry) => {
              const combined = computeCombinedAnnualTuition({
                entries: orderedProfiles.map((p) => ({
                  userId: p.user_id,
                  status: entry.tracksByUserId[p.user_id]?.status ?? null,
                  annualTuition:
                    entry.assessmentsByUserId[p.user_id]?.tuition_annual_amount ?? null,
                  currency:
                    entry.assessmentsByUserId[p.user_id]?.tuition_currency ?? null,
                })),
                targetCurrency: referenceCurrency,
                fxRates,
              });
              const cityTotals = computeCityMonthlyTotals(entry.cityGuide);

              return (
                <article
                  key={`mobile-${entry.shortlistItem.id}`}
                  className="space-y-3.5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-4"
                >
                  <div className="flex items-start gap-3">
                    <CoverArt
                      imageUrl={entry.university.image_url ?? entry.cityImageUrl}
                      title={entry.university.name}
                      subtitle={entry.cityName}
                      kind="university"
                      monogramSize="sm"
                      className="h-12 w-12 shrink-0 rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/universities/${entry.university.id}`}
                        className="text-sm font-semibold leading-snug text-[#F5F2EB] transition hover:text-[#F3CBB5]"
                      >
                        {entry.university.name}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#A3A3A8]">
                        <Building2 className="h-3 w-3 shrink-0 text-[#7A7A82]" />
                        <span>
                          {entry.cityName}, {entry.countryName}
                        </span>
                        {entry.cityPlan.priority_rank != null && (
                          <span className="rounded-full border border-[#D47E52]/30 bg-[#D47E52]/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#F3CBB5]">
                            City #{entry.cityPlan.priority_rank}
                          </span>
                        )}
                      </div>
                      {entry.shortlistItem.campus_distance_notes && (
                        <p className="mt-1 text-[11px] text-[#7A7A82]">
                          Distance: {entry.shortlistItem.campus_distance_notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Per-partner Status, Eligibility & Individual Tuition */}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {orderedProfiles.map((p, idx) => {
                      const track = entry.tracksByUserId[p.user_id];
                      const assessment = entry.assessmentsByUserId[p.user_id];
                      const progName = track?.program_id
                        ? entry.programNamesById[track.program_id]
                        : null;
                      const isNotApplying = track?.status === "not_applying";

                      return (
                        <div
                          key={p.user_id}
                          className="space-y-1.5 rounded-xl border border-white/[0.06] bg-[#141417] p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F2EB]">
                              <span
                                className={`h-2 w-2 rounded-full ${slotDotClass(
                                  p.user_id,
                                  idx
                                )}`}
                              />
                              {p.display_name}
                            </span>
                            {track ? (
                              <StatusBadge compact status={track.status} />
                            ) : (
                              <span className="text-[11px] italic text-[#7A7A82]">
                                No track
                              </span>
                            )}
                          </div>

                          {isNotApplying ? (
                            <p className="text-[11px] italic text-[#7A7A82]">
                              Excluded (Not Applying)
                            </p>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <EligibilityPill tag={assessment?.eligibility_tag} />
                                {progName && (
                                  <span className="line-clamp-1 text-[11px] text-[#A3A3A8]">
                                    · {progName}
                                  </span>
                                )}
                              </div>
                              <div className="pt-0.5 text-[11px] text-[#A3A3A8]">
                                Tuition:{" "}
                                <FxAmount
                                  amount={assessment?.tuition_annual_amount}
                                  currency={assessment?.tuition_currency}
                                  referenceCurrency={referenceCurrency}
                                  fxRates={fxRates}
                                  suffix="/yr"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Key Comparison Metrics Grid */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3">
                      <div className="text-[11px] text-[#7A7A82]">Combined Tuition</div>
                      <div className="mt-1">
                        {combined.activeApplicants === 0 ? (
                          <span className="italic text-[#7A7A82]">
                            All tracks Not Applying
                          </span>
                        ) : combined.combinedConverted === null ? (
                          <EmptyNull value={null} />
                        ) : (
                          <div>
                            <span className="font-semibold tabular-nums text-[#F5F2EB]">
                              ≈{" "}
                              {formatCurrencyAmount(
                                combined.combinedConverted,
                                referenceCurrency
                              )}
                              /yr
                            </span>
                            <div className="text-[10px] text-[#7A7A82]">
                              {combined.convertedCount} active applicant
                              {combined.convertedCount === 1 ? "" : "s"}
                              {combined.partial ? " (partial)" : ""}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3">
                      <div className="text-[11px] text-[#7A7A82]">Monthly City Cost</div>
                      <div className="mt-1 space-y-1">
                        {cityTotals.sharedTotal == null &&
                        cityTotals.studioTotal == null ? (
                          <EmptyNull value={null} />
                        ) : (
                          <>
                            <div className="text-[11px] text-[#A3A3A8]">
                              Shared:{" "}
                              <FxAmount
                                amount={cityTotals.sharedTotal}
                                currency={cityTotals.currency}
                                referenceCurrency={referenceCurrency}
                                fxRates={fxRates}
                                suffix="/mo"
                              />
                            </div>
                            <div className="text-[11px] text-[#A3A3A8]">
                              Studio:{" "}
                              <FxAmount
                                amount={cityTotals.studioTotal}
                                currency={cityTotals.currency}
                                referenceCurrency={referenceCurrency}
                                fxRates={fxRates}
                                suffix="/mo"
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3">
                      <div className="text-[11px] text-[#7A7A82]">PSW Permit</div>
                      <div className="mt-1">
                        {entry.countryGuide?.psw_duration_months != null ? (
                          <div>
                            <span className="font-medium tabular-nums text-[#F5F2EB]">
                              {entry.countryGuide.psw_duration_months} months
                            </span>
                            {entry.countryGuide.psw_permit_name && (
                              <p className="mt-0.5 text-[11px] text-[#A3A3A8]">
                                {entry.countryGuide.psw_permit_name}
                              </p>
                            )}
                          </div>
                        ) : (
                          <EmptyNull value={null} />
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-3">
                      <div className="text-[11px] text-[#7A7A82]">PR / Citizenship</div>
                      <div className="mt-1 tabular-nums text-[#F5F2EB]">
                        {entry.countryGuide?.pr_min_years == null &&
                        entry.countryGuide?.citizenship_min_years == null ? (
                          <EmptyNull value={null} />
                        ) : (
                          <div className="space-y-0.5">
                            <div>
                              PR:{" "}
                              {entry.countryGuide?.pr_min_years != null ? (
                                `${entry.countryGuide.pr_min_years} yrs`
                              ) : (
                                <EmptyNull value={null} />
                              )}
                            </div>
                            <div>
                              Cit:{" "}
                              {entry.countryGuide?.citizenship_min_years != null ? (
                                `${entry.countryGuide.citizenship_min_years} yrs`
                              ) : (
                                <EmptyNull value={null} />
                              )}
                            </div>
                            {entry.countryGuide?.dual_citizenship_allowed !== null &&
                              entry.countryGuide?.dual_citizenship_allowed !==
                                undefined && (
                                <span className="inline-block text-[10px] text-[#A3A3A8]">
                                  Dual:{" "}
                                  {entry.countryGuide.dual_citizenship_allowed
                                    ? "Yes"
                                    : "No"}
                                </span>
                              )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="col-span-2 rounded-xl border border-white/[0.06] bg-[#141417] p-3">
                      <div className="mb-1 text-[11px] text-[#7A7A82]">
                        Visa Proof ({referenceCurrency})
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {orderedProfiles.map((p, idx) => {
                          const visa = entry.visasByUserId[p.user_id];
                          return (
                            <div key={p.user_id} className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${slotDotClass(
                                  p.user_id,
                                  idx
                                )}`}
                              />
                              <span className="text-[11px] text-[#A3A3A8]">
                                {p.display_name}:
                              </span>
                              <FxAmount
                                amount={visa?.financial_proof_amount}
                                currency={visa?.financial_proof_currency}
                                referenceCurrency={referenceCurrency}
                                fxRates={fxRates}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Matrix Table (lg+) with Sticky First Column */}
          <div className="hidden overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B] lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1060px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-[#141417] text-[11px] font-semibold text-[#A3A3A8]">
                    <th className="sticky left-0 z-20 w-[268px] min-w-[268px] border-r border-white/[0.06] bg-[#141417] px-4 py-3.5">
                      University &amp; City Plan
                    </th>
                    <th className="px-4 py-3.5">Status &amp; Eligibility</th>
                    <th className="px-4 py-3.5">Annual Tuition ({referenceCurrency})</th>
                    <th className="px-4 py-3.5">Combined Tuition</th>
                    <th className="px-4 py-3.5">Monthly City Cost</th>
                    <th className="px-4 py-3.5">PSW Permit</th>
                    <th className="px-4 py-3.5">PR / Citizenship</th>
                    <th className="px-4 py-3.5">Visa Proof ({referenceCurrency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredEntries.map((entry) => {
                    const combined = computeCombinedAnnualTuition({
                      entries: orderedProfiles.map((p) => ({
                        userId: p.user_id,
                        status: entry.tracksByUserId[p.user_id]?.status ?? null,
                        annualTuition:
                          entry.assessmentsByUserId[p.user_id]
                            ?.tuition_annual_amount ?? null,
                        currency:
                          entry.assessmentsByUserId[p.user_id]?.tuition_currency ??
                          null,
                      })),
                      targetCurrency: referenceCurrency,
                      fxRates,
                    });
                    const cityTotals = computeCityMonthlyTotals(entry.cityGuide);

                    return (
                      <tr
                        key={entry.shortlistItem.id}
                        className="group align-top transition hover:bg-[#1D1D22]"
                      >
                        {/* 1. Sticky University + City Plan */}
                        <td className="sticky left-0 z-10 w-[268px] min-w-[268px] border-r border-white/[0.06] bg-[#18181B] px-4 py-4 transition group-hover:bg-[#1D1D22]">
                          <div className="flex items-start gap-3">
                            <CoverArt
                              imageUrl={entry.university.image_url ?? entry.cityImageUrl}
                              title={entry.university.name}
                              subtitle={entry.cityName}
                              kind="university"
                              monogramSize="sm"
                              className="h-11 w-11 shrink-0 rounded-xl"
                            />
                            <div className="min-w-0">
                              <Link
                                href={`/universities/${entry.university.id}`}
                                className="font-semibold text-[#F5F2EB] transition hover:text-[#F3CBB5]"
                              >
                                {entry.university.name}
                              </Link>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#A3A3A8]">
                                <Building2 className="h-3 w-3 shrink-0 text-[#7A7A82]" />
                                <span>
                                  {entry.cityName}, {entry.countryName}
                                </span>
                                {entry.cityPlan.priority_rank != null && (
                                  <span className="rounded-full border border-[#D47E52]/30 bg-[#D47E52]/12 px-2 py-0.5 text-[10px] font-medium tabular-nums text-[#F3CBB5]">
                                    City #{entry.cityPlan.priority_rank}
                                  </span>
                                )}
                              </div>
                              {entry.shortlistItem.campus_distance_notes && (
                                <p className="mt-1 text-[11px] text-[#7A7A82]">
                                  Distance: {entry.shortlistItem.campus_distance_notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Per-user status & eligibility */}
                        <td className="px-4 py-4">
                          <div className="space-y-2.5">
                            {orderedProfiles.map((p, idx) => {
                              const track = entry.tracksByUserId[p.user_id];
                              const assessment = entry.assessmentsByUserId[p.user_id];
                              const progName = track?.program_id
                                ? entry.programNamesById[track.program_id]
                                : null;
                              return (
                                <div key={p.user_id} className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${slotDotClass(
                                        p.user_id,
                                        idx
                                      )}`}
                                    />
                                    <span className="font-medium text-[#F5F2EB]">
                                      {p.display_name}:
                                    </span>
                                    {track ? (
                                      <StatusBadge compact status={track.status} />
                                    ) : (
                                      <span className="italic text-[#7A7A82]">
                                        No track
                                      </span>
                                    )}
                                  </div>
                                  {track?.status !== "not_applying" && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <EligibilityPill tag={assessment?.eligibility_tag} />
                                      {progName && (
                                        <span className="text-[11px] text-[#A3A3A8]">
                                          · {progName}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        {/* 3. Individual Annual Tuition */}
                        <td className="px-4 py-4">
                          <div className="space-y-2">
                            {orderedProfiles.map((p, idx) => {
                              const track = entry.tracksByUserId[p.user_id];
                              const assessment = entry.assessmentsByUserId[p.user_id];
                              const isNotApplying = track?.status === "not_applying";
                              return (
                                <div key={p.user_id}>
                                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#7A7A82]">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${slotDotClass(
                                        p.user_id,
                                        idx
                                      )}`}
                                    />
                                    {p.display_name}
                                  </span>
                                  <div>
                                    {isNotApplying ? (
                                      <span className="text-[11px] italic text-[#7A7A82]">
                                        Excluded (Not Applying)
                                      </span>
                                    ) : (
                                      <FxAmount
                                        amount={assessment?.tuition_annual_amount}
                                        currency={assessment?.tuition_currency}
                                        referenceCurrency={referenceCurrency}
                                        fxRates={fxRates}
                                        suffix="/yr"
                                      />
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        {/* 4. Combined Tuition */}
                        <td className="px-4 py-4">
                          {combined.activeApplicants === 0 ? (
                            <span className="italic text-[#7A7A82]">
                              All tracks Not Applying
                            </span>
                          ) : combined.combinedConverted === null ? (
                            <EmptyNull value={null} />
                          ) : (
                            <div className="space-y-1">
                              <span className="font-semibold tabular-nums text-[#F5F2EB]">
                                ≈{" "}
                                {formatCurrencyAmount(
                                  combined.combinedConverted,
                                  referenceCurrency
                                )}
                                /yr
                              </span>
                              <div className="text-[11px] text-[#7A7A82]">
                                {combined.convertedCount} active applicant
                                {combined.convertedCount === 1 ? "" : "s"}
                                {combined.partial ? " (partial)" : ""}
                              </div>
                            </div>
                          )}
                        </td>

                        {/* 5. Monthly City Cost */}
                        <td className="px-4 py-4">
                          {cityTotals.sharedTotal == null &&
                          cityTotals.studioTotal == null ? (
                            <EmptyNull value={null} />
                          ) : (
                            <div className="space-y-1.5">
                              <div>
                                <span className="block text-[11px] text-[#7A7A82]">
                                  Shared room total
                                </span>
                                <FxAmount
                                  amount={cityTotals.sharedTotal}
                                  currency={cityTotals.currency}
                                  referenceCurrency={referenceCurrency}
                                  fxRates={fxRates}
                                  suffix="/mo"
                                />
                              </div>
                              <div>
                                <span className="block text-[11px] text-[#7A7A82]">
                                  Studio total
                                </span>
                                <FxAmount
                                  amount={cityTotals.studioTotal}
                                  currency={cityTotals.currency}
                                  referenceCurrency={referenceCurrency}
                                  fxRates={fxRates}
                                  suffix="/mo"
                                />
                              </div>
                            </div>
                          )}
                        </td>

                        {/* 6. PSW Duration */}
                        <td className="px-4 py-4">
                          {entry.countryGuide?.psw_duration_months != null ? (
                            <div className="space-y-1">
                              <span className="font-medium tabular-nums text-[#F5F2EB]">
                                {entry.countryGuide.psw_duration_months} months
                              </span>
                              {entry.countryGuide.psw_permit_name && (
                                <p className="text-[11px] text-[#A3A3A8]">
                                  {entry.countryGuide.psw_permit_name}
                                </p>
                              )}
                            </div>
                          ) : (
                            <EmptyNull value={null} />
                          )}
                        </td>

                        {/* 7. PR / Citizenship */}
                        <td className="px-4 py-4">
                          {entry.countryGuide?.pr_min_years == null &&
                          entry.countryGuide?.citizenship_min_years == null ? (
                            <EmptyNull value={null} />
                          ) : (
                            <div className="space-y-1 tabular-nums text-[#F5F2EB]">
                              <div>
                                PR:{" "}
                                {entry.countryGuide?.pr_min_years != null ? (
                                  `${entry.countryGuide.pr_min_years} yrs`
                                ) : (
                                  <EmptyNull value={null} />
                                )}
                              </div>
                              <div>
                                Cit:{" "}
                                {entry.countryGuide?.citizenship_min_years != null ? (
                                  `${entry.countryGuide.citizenship_min_years} yrs`
                                ) : (
                                  <EmptyNull value={null} />
                                )}
                              </div>
                              {entry.countryGuide?.dual_citizenship_allowed !== null &&
                                entry.countryGuide?.dual_citizenship_allowed !==
                                  undefined && (
                                  <span className="inline-block text-[11px] text-[#A3A3A8]">
                                    Dual:{" "}
                                    {entry.countryGuide.dual_citizenship_allowed
                                      ? "Yes"
                                      : "No"}
                                  </span>
                                )}
                            </div>
                          )}
                        </td>

                        {/* 8. Visa Financial Proof */}
                        <td className="px-4 py-4">
                          <div className="space-y-2">
                            {orderedProfiles.map((p, idx) => {
                              const visa = entry.visasByUserId[p.user_id];
                              return (
                                <div key={p.user_id}>
                                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#7A7A82]">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${slotDotClass(
                                        p.user_id,
                                        idx
                                      )}`}
                                    />
                                    {p.display_name}
                                  </span>
                                  <div>
                                    <FxAmount
                                      amount={visa?.financial_proof_amount}
                                      currency={visa?.financial_proof_currency}
                                      referenceCurrency={referenceCurrency}
                                      fxRates={fxRates}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <FxAttributionFooter
            referenceCurrency={referenceCurrency}
            fxRates={fxRates}
            className="rounded-2xl border border-white/[0.06] bg-[#18181B] px-4 py-3"
          />
        </>
      )}
    </div>
  );
}
