"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Clock,
  MapPinned,
  Plus,
  RotateCcw,
  Scale,
} from "lucide-react";
import { CoverArt } from "@/components/ui/CoverArt";
import { FxAmount, FxAttributionFooter } from "@/components/ui/FxAmount";
import type { ApplicationStatus, Database } from "@/lib/db/types";
import {
  APPLICATION_STATUS_LABELS,
  getUpcomingDeadlineAlerts,
} from "@/lib/domain/applications";
import { computeCityMonthlyTotals } from "@/lib/domain/compare";
import type { FxRateMap } from "@/lib/fx/convert";
import { CityPlanCard, type CityPlanGroup } from "./CityPlanCard";

const SELECT_CLASS =
  "min-h-[40px] rounded-full border border-white/[0.08] bg-[#18181B] px-3.5 py-1.5 text-base text-[#F5F2EB] outline-hidden transition focus:border-[#D47E52]/65 sm:text-xs";

function slotDotClass(slot: 1 | 2): string {
  return slot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]";
}

export function CityPlansBoard({
  groups,
  profiles,
  currentUserId,
  fxRates,
  countryNamesById,
  myDisplayName,
  partnerDisplayName,
  mySlot = 1,
  partnerSlot = 2,
}: {
  groups: CityPlanGroup[];
  profiles: Database["public"]["Tables"]["user_profiles"]["Row"][];
  currentUserId: string;
  fxRates: FxRateMap;
  countryNamesById: Record<string, string>;
  myDisplayName: string;
  partnerDisplayName: string;
  mySlot?: 1 | 2;
  partnerSlot?: 1 | 2;
}) {
  const [countryFilter, setCountryFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [intakeFilter, setIntakeFilter] = useState("");

  const callerProfile = profiles.find((p) => p.user_id === currentUserId);
  const referenceCurrency = callerProfile?.reference_currency ?? "USD";

  const summary = useMemo(() => {
    const citiesPlanned = groups.length;
    let totalShortlisted = 0;
    let sharedSchools = 0;
    for (const g of groups) {
      totalShortlisted += g.items.length;
      for (const item of g.items) {
        const myActive = Boolean(item.myTrack && item.myTrack.status !== "not_applying");
        const partnerActive = Boolean(
          item.partnerTrack && item.partnerTrack.status !== "not_applying"
        );
        if (myActive && partnerActive) sharedSchools += 1;
      }
    }
    return { citiesPlanned, totalShortlisted, sharedSchools };
  }, [groups]);

  const countryOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of groups) {
      map.set(g.plan.country_id, g.countryName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [groups]);

  const cityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of groups) {
      if (!countryFilter || g.plan.country_id === countryFilter) {
        map.set(g.plan.city_id, g.cityName);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [groups, countryFilter]);

  const intakeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of groups) {
      for (const item of g.items) {
        if (item.myTrack?.target_intake) set.add(item.myTrack.target_intake);
        if (item.partnerTrack?.target_intake) set.add(item.partnerTrack.target_intake);
      }
    }
    return Array.from(set).sort();
  }, [groups]);

  const filteredGroups = useMemo(() => {
    return groups
      .filter((g) => {
        if (countryFilter && g.plan.country_id !== countryFilter) return false;
        if (cityFilter && g.plan.city_id !== cityFilter) return false;
        return true;
      })
      .map((g) => {
        const items = g.items.filter((item) => {
          if (statusFilter) {
            const matchesStatus =
              item.myTrack?.status === statusFilter ||
              item.partnerTrack?.status === statusFilter;
            if (!matchesStatus) return false;
          }
          if (intakeFilter) {
            const matchesIntake =
              item.myTrack?.target_intake === intakeFilter ||
              item.partnerTrack?.target_intake === intakeFilter;
            if (!matchesIntake) return false;
          }
          return true;
        });
        return { ...g, items };
      })
      .filter((g) => g.items.length > 0 || (!statusFilter && !intakeFilter));
  }, [groups, countryFilter, cityFilter, statusFilter, intakeFilter]);

  const upcomingAlerts = useMemo(() => {
    const rows: Array<{
      id: string;
      universityId: string;
      universityName: string;
      ownerLabel: string;
      ownerSlot: 1 | 2;
      status: ApplicationStatus;
      deadline: string | null;
    }> = [];
    for (const g of groups) {
      for (const item of g.items) {
        if (item.myTrack) {
          rows.push({
            id: item.myTrack.id,
            universityId: item.university.id,
            universityName: item.university.name,
            ownerLabel: myDisplayName,
            ownerSlot: mySlot,
            status: item.myTrack.status,
            deadline: item.myTrack.deadline,
          });
        }
        if (item.partnerTrack) {
          rows.push({
            id: item.partnerTrack.id,
            universityId: item.university.id,
            universityName: item.university.name,
            ownerLabel: partnerDisplayName,
            ownerSlot: partnerSlot,
            status: item.partnerTrack.status,
            deadline: item.partnerTrack.deadline,
          });
        }
      }
    }
    return getUpcomingDeadlineAlerts(rows, 30);
  }, [groups, myDisplayName, partnerDisplayName, mySlot, partnerSlot]);

  const hasActiveFilters = Boolean(
    countryFilter || cityFilter || statusFilter || intakeFilter
  );

  function resetFilters() {
    setCountryFilter("");
    setCityFilter("");
    setStatusFilter("");
    setIntakeFilter("");
  }

  return (
    <div className="space-y-7">
      {/* Header + Inline Partner Legend & Summary Strip */}
      <header className="space-y-4">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1.5">
            <h1 className="font-serif-display text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-[32px]">
              Shared City Plans
            </h1>
            <p className="max-w-[65ch] text-sm text-[#A3A3A8]">
              City-grouped university playlists syncing independent tracks in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <Link
              href="/compare"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181B] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#232327]"
            >
              <Scale className="h-3.5 w-3.5 text-[#7C90B8]" />
              Compare Matrix
            </Link>
            <Link
              href="/discover"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.4]" />
              Shortlist University
            </Link>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-[#18181B] px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="rounded-full bg-[#232327] px-3 py-1 font-medium text-[#F5F2EB]">
              {summary.citiesPlanned} {summary.citiesPlanned === 1 ? "City" : "Cities"}
            </span>
            <span className="rounded-full bg-[#141417] px-3 py-1 text-[#A3A3A8]">
              <strong className="font-semibold text-[#F5F2EB]">
                {summary.totalShortlisted}
              </strong>{" "}
              Shortlisted
            </span>
            <span className="rounded-full bg-[#141417] px-3 py-1 text-[#A3A3A8]">
              <strong className="font-semibold text-[#F5F2EB]">
                {summary.sharedSchools}
              </strong>{" "}
              Both Active
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#A3A3A8]">
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${slotDotClass(mySlot)}`} />
              <span className="font-medium text-[#F5F2EB]">{myDisplayName}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${slotDotClass(partnerSlot)}`} />
              <span className="font-medium text-[#F5F2EB]">{partnerDisplayName}</span>
            </span>
          </div>
        </div>
      </header>

      {/* Netflix-Style Horizontal Snap Shelf: City Lineup */}
      {groups.length > 0 && (
        <section aria-label="Pinned city plans" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-[#F5F2EB]">
              City Lineup
            </h2>
            <span className="text-xs text-[#7A7A82]">Tap a city to jump to its playlist</span>
          </div>

          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {groups.map((g) => {
              const totals = computeCityMonthlyTotals(g.cityGuide);
              const coverSrc =
                g.cityImageUrl ?? g.items.find((i) => i.university.image_url)?.university.image_url;
              return (
                <a
                  key={`shelf-city-${g.plan.id}`}
                  href={`#city-plan-${g.plan.id}`}
                  className="group relative flex aspect-[16/10] w-[248px] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B] p-3.5 transition hover:border-white/[0.16] sm:w-[276px]"
                >
                  <CoverArt
                    imageUrl={coverSrc}
                    title={g.cityName}
                    subtitle={g.countryName}
                    kind="city"
                    monogramSize="md"
                    className="absolute inset-0 h-full w-full transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-[#111113]/95 via-[#111113]/45 to-black/20"
                  />

                  <div className="relative z-30 flex items-center justify-between gap-2">
                    {g.plan.priority_rank != null ? (
                      <span className="rounded-full border border-[#D47E52]/40 bg-[#111113]/75 px-2.5 py-0.5 text-[11px] font-semibold text-[#F3CBB5] backdrop-blur-md tabular-nums">
                        #{g.plan.priority_rank}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="rounded-full bg-[#111113]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#F5F2EB] backdrop-blur-md tabular-nums">
                      {g.items.length} {g.items.length === 1 ? "school" : "schools"}
                    </span>
                  </div>

                  <div className="relative z-30 space-y-0.5">
                    <p className="font-serif-display truncate text-xl font-medium tracking-[-0.015em] text-[#F5F2EB]">
                      {g.cityName}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#A3A3A8]">
                      <span className="truncate">{g.countryName}</span>
                      {totals.sharedTotal != null && (
                        <span className="shrink-0 text-[#F5F2EB]/90 tabular-nums">
                          <FxAmount
                            amount={totals.sharedTotal}
                            currency={totals.currency}
                            referenceCurrency={referenceCurrency}
                            fxRates={fxRates}
                            suffix="/mo"
                            maximumFractionDigits={0}
                          />
                        </span>
                      )}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Urgent Shared Deadlines Strip */}
      {upcomingAlerts.length > 0 && (
        <section
          aria-label="Upcoming shared deadlines"
          className="space-y-2.5 rounded-2xl border border-[#F59E0B]/25 bg-[#18181B] p-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F5F2EB]">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
            <span>
              Upcoming Active Deadlines ({upcomingAlerts.length})
            </span>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            {upcomingAlerts.map((alert) => (
              <Link
                key={alert.id}
                href={`/universities/${alert.universityId}`}
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/[0.08] bg-[#141417] px-3 py-1.5 text-xs text-[#F5F2EB] transition hover:bg-[#232327]"
              >
                <span className={`h-2 w-2 rounded-full ${slotDotClass(alert.ownerSlot)}`} />
                <span className="font-medium">{alert.universityName}</span>
                <span className="text-[#A3A3A8]">({alert.ownerLabel})</span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                    alert.urgency.tone === "overdue" || alert.urgency.tone === "critical"
                      ? "border-[#F87171]/35 bg-[#F87171]/16 text-[#FECACA]"
                      : "border-[#F59E0B]/35 bg-[#F59E0B]/16 text-[#FDE68A]"
                  }`}
                >
                  {alert.urgency.label}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Mobile-First Swipe Filter Pills + Select Controls */}
      {groups.length > 0 && (
        <div className="space-y-3">
          {countryOptions.length > 1 && (
            <div
              role="tablist"
              aria-label="Filter by country"
              className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:px-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={countryFilter === ""}
                onClick={() => {
                  setCountryFilter("");
                  setCityFilter("");
                }}
                className={`min-h-[38px] shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition ${
                  countryFilter === ""
                    ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                    : "border-white/[0.06] bg-[#18181B] font-medium text-[#A3A3A8] hover:bg-[#232327] hover:text-[#F5F2EB]"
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
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setCountryFilter(id);
                      setCityFilter("");
                    }}
                    className={`min-h-[38px] shrink-0 rounded-full border px-3.5 py-1.5 text-xs transition ${
                      active
                        ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                        : "border-white/[0.06] bg-[#18181B] font-medium text-[#A3A3A8] hover:bg-[#232327] hover:text-[#F5F2EB]"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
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
              aria-label="Filter by status"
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
              aria-label="Filter by intake"
              className={SELECT_CLASS}
            >
              <option value="">All intakes</option>
              {intakeOptions.map((intake) => (
                <option key={intake} value={intake}>
                  {intake}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#D47E52]" />
                Reset
              </button>
            )}
          </div>
        </div>
      )}

      {/* Playlist City Plan Cards */}
      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#18181B] px-6 py-14 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#232327] text-[#D47E52]">
            <MapPinned className="h-5 w-5" />
          </div>
          <p className="text-base font-semibold text-[#F5F2EB]">
            {groups.length === 0
              ? "No Shared City Plans yet"
              : "No City Plans match your current filters"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[#A3A3A8]">
            Shortlist a university from Discover and LockIn automatically attaches it to its
            shared City Plan for joint relocation planning.
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-5 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#232327] px-5 py-2 text-xs font-medium text-[#F5F2EB] hover:bg-[#2C2C32]"
            >
              Reset filters
            </button>
          ) : (
            <div className="mt-5">
              <Link
                href="/discover"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#D47E52] px-5 py-2.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.4]" />
                Browse Discover
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredGroups.map((group) => (
            <CityPlanCard
              key={group.plan.id}
              group={group}
              profiles={profiles}
              currentUserId={currentUserId}
              fxRates={fxRates}
              countryNamesById={countryNamesById}
              myDisplayName={myDisplayName}
              partnerDisplayName={partnerDisplayName}
              mySlot={mySlot}
              partnerSlot={partnerSlot}
            />
          ))}

          <FxAttributionFooter
            referenceCurrency={referenceCurrency}
            fxRates={fxRates}
            className="px-1 pt-2"
          />
        </div>
      )}
    </div>
  );
}
