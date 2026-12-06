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
  tracksByUserId: Record<string, ApplicationRow>;
  programNamesById: Record<string, string>;
  assessmentsByUserId: Record<string, AssessmentRow>;
  countryGuide: CountryGuideRow | null;
  cityGuide: CityGuideRow | null;
  visasByUserId: Record<string, VisaAssessmentRow>;
}

const SELECT_CLASS =
  "w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-hidden focus:border-indigo-500/70";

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
}: {
  entries: CompareMatrixEntry[];
  profiles: UserProfileRow[];
  currentUserId: string;
  referenceCurrency: string;
  fxRates: FxRateMap;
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Comparison Matrix
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Side-by-side tuition, city living cost, post-study work, PR/citizenship, and visa comparison in{" "}
            <strong className="text-zinc-200">{referenceCurrency}</strong>.
          </p>
        </div>
        <Link
          href="/city-plans"
          className="self-start rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08] sm:self-auto"
        >
          Open City Plans
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Compared Schools</span>
            <Scale className="h-3.5 w-3.5 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.shortlisted}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>City Plans</span>
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.cities}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Lowest Combined Tuition</span>
            <Coins className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-2 text-xl font-semibold tabular-nums text-zinc-100">
            {kpis.lowestTuition !== null ? (
              `≈ ${formatCurrencyAmount(kpis.lowestTuition, referenceCurrency)}/yr`
            ) : (
              <span className="text-sm font-normal italic text-zinc-500">
                Not found — add manually
              </span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Longest Post-Study Work</span>
            <Globe2 className="h-3.5 w-3.5 text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.bestPsw !== null ? (
              `${kpis.bestPsw} mo`
            ) : (
              <span className="text-sm font-normal italic text-zinc-500">
                Not found — add manually
              </span>
            )}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-3 rounded-2xl border border-white/10 bg-[#111114] p-3.5">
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
          <label className="inline-flex cursor-pointer items-center gap-2 text-zinc-300">
            <input
              type="checkbox"
              checked={bothActiveOnly}
              onChange={(e) => setBothActiveOnly(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-white/20 bg-zinc-950 accent-indigo-500"
            />
            <span>Both users actively applying only</span>
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/[0.08]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset filters
            </button>
          )}
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#111114] p-12 text-center">
          <FilterX className="mx-auto mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">
            {entries.length === 0
              ? "Shortlist universities to compare them side-by-side."
              : "No shortlisted universities match your current filters."}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {entries.length === 0
              ? "Visit Discover to shortlist schools into shared City Plans."
              : "Clear or adjust the country, city, status, or intake filter above."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111114]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-zinc-950/60 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <th className="px-4 py-3">University &amp; City Plan</th>
                  <th className="px-4 py-3">Status &amp; Eligibility</th>
                  <th className="px-4 py-3">Annual Tuition ({referenceCurrency})</th>
                  <th className="px-4 py-3">Combined Tuition</th>
                  <th className="px-4 py-3">Monthly City Cost</th>
                  <th className="px-4 py-3">PSW Permit</th>
                  <th className="px-4 py-3">PR / Citizenship</th>
                  <th className="px-4 py-3">Visa Proof ({referenceCurrency})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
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
                      className="align-top transition hover:bg-white/[0.02]"
                    >
                      {/* 1. University + City Plan */}
                      <td className="px-4 py-4">
                        <Link
                          href={`/universities/${entry.university.id}`}
                          className="font-semibold text-zinc-100 hover:text-indigo-300"
                        >
                          {entry.university.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                          <Building2 className="h-3 w-3 text-zinc-500" />
                          <span>
                            {entry.cityName}, {entry.countryName}
                          </span>
                          {entry.cityPlan.priority_rank != null && (
                            <span className="rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] tabular-nums text-indigo-300">
                              City #{entry.cityPlan.priority_rank}
                            </span>
                          )}
                        </div>
                        {entry.shortlistItem.campus_distance_notes && (
                          <p className="mt-1 text-[11px] text-zinc-500">
                            Distance: {entry.shortlistItem.campus_distance_notes}
                          </p>
                        )}
                      </td>

                      {/* 2. Per-user status & eligibility */}
                      <td className="px-4 py-4">
                        <div className="space-y-2.5">
                          {orderedProfiles.map((p) => {
                            const track = entry.tracksByUserId[p.user_id];
                            const assessment = entry.assessmentsByUserId[p.user_id];
                            const progName = track?.program_id
                              ? entry.programNamesById[track.program_id]
                              : null;
                            return (
                              <div key={p.user_id} className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-medium text-zinc-300">
                                    {p.display_name}:
                                  </span>
                                  {track ? (
                                    <StatusBadge status={track.status} />
                                  ) : (
                                    <span className="italic text-zinc-500">
                                      No track
                                    </span>
                                  )}
                                </div>
                                {track?.status !== "not_applying" && (
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <EligibilityPill tag={assessment?.eligibility_tag} />
                                    {progName && (
                                      <span className="text-[11px] text-zinc-400">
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
                          {orderedProfiles.map((p) => {
                            const track = entry.tracksByUserId[p.user_id];
                            const assessment = entry.assessmentsByUserId[p.user_id];
                            const isNotApplying = track?.status === "not_applying";
                            return (
                              <div key={p.user_id}>
                                <span className="block text-[11px] text-zinc-500">
                                  {p.display_name}
                                </span>
                                {isNotApplying ? (
                                  <span className="text-[11px] italic text-zinc-500">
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
                            );
                          })}
                        </div>
                      </td>

                      {/* 4. Combined Tuition */}
                      <td className="px-4 py-4">
                        {combined.activeApplicants === 0 ? (
                          <span className="italic text-zinc-500">
                            All tracks Not Applying
                          </span>
                        ) : combined.combinedConverted === null ? (
                          <EmptyNull value={null} />
                        ) : (
                          <div className="space-y-1">
                            <span className="font-semibold tabular-nums text-zinc-100">
                              ≈{" "}
                              {formatCurrencyAmount(
                                combined.combinedConverted,
                                referenceCurrency
                              )}
                              /yr
                            </span>
                            <div className="text-[11px] text-zinc-500">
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
                              <span className="block text-[11px] text-zinc-500">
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
                              <span className="block text-[11px] text-zinc-500">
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
                            <span className="font-medium tabular-nums text-zinc-100">
                              {entry.countryGuide.psw_duration_months} months
                            </span>
                            {entry.countryGuide.psw_permit_name && (
                              <p className="text-[11px] text-zinc-400">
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
                          <div className="space-y-1 tabular-nums text-zinc-200">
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
                                <span className="inline-block text-[11px] text-zinc-400">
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
                          {orderedProfiles.map((p) => {
                            const visa = entry.visasByUserId[p.user_id];
                            return (
                              <div key={p.user_id}>
                                <span className="block text-[11px] text-zinc-500">
                                  {p.display_name}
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <FxAttributionFooter
            referenceCurrency={referenceCurrency}
            fxRates={fxRates}
            className="border-t border-white/10 bg-zinc-950/50 px-4 py-3"
          />
        </div>
      )}
    </div>
  );
}
