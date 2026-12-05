"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Building2, MapPinned, Users } from "lucide-react";
import type { ApplicationStatus } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";
import { CityPlanCard, type CityPlanGroup } from "./CityPlanCard";

const SELECT_CLASS =
  "rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 outline-hidden focus:border-indigo-500/70";

export function CityPlansBoard({
  groups,
  myDisplayName,
  partnerDisplayName,
}: {
  groups: CityPlanGroup[];
  myDisplayName: string;
  partnerDisplayName: string;
}) {
  const [countryFilter, setCountryFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [intakeFilter, setIntakeFilter] = useState("");

  const kpis = useMemo(() => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Shared City Plans
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Collaborative location board syncing {myDisplayName} &amp; {partnerDisplayName} in real time.
          </p>
        </div>

        <Link
          href="/discover"
          className="self-start rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 transition hover:bg-white sm:self-auto"
        >
          + Shortlist University
        </Link>
      </div>

      {/* 3 KPI Summary Cards */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Cities Planned</span>
            <MapPinned className="h-3.5 w-3.5 text-indigo-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.citiesPlanned}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Shortlisted</span>
            <Building2 className="h-3.5 w-3.5 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.totalShortlisted}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Shared Schools (Both Active)</span>
            <Users className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-zinc-100">
            {kpis.sharedSchools}
          </p>
        </div>
      </div>

      <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#111114] p-3.5 sm:grid-cols-4">
        <select
          value={countryFilter}
          onChange={(e) => {
            setCountryFilter(e.target.value);
            setCityFilter("");
          }}
          aria-label="Filter by country"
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
      </div>

      {filteredGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#111114] p-12 text-center">
          <MapPinned className="mx-auto mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">
            No City Plans match your current filters.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Shortlist a university from Discover and its City Plan is created automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredGroups.map((group) => (
            <CityPlanCard
              key={group.plan.id}
              group={group}
              myDisplayName={myDisplayName}
              partnerDisplayName={partnerDisplayName}
            />
          ))}
        </div>
      )}
    </div>
  );
}
