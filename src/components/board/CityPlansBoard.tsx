"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ApplicationStatus } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";
import { CityPlanCard, type CityPlanGroup } from "./CityPlanCard";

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
          <h1 className="text-2xl font-semibold text-slate-900">Shared City Plans</h1>
          <p className="mt-1 text-sm text-slate-500">
            Country → City Plan → Shortlisted Universities, showing independent tracks for{" "}
            {myDisplayName} &amp; {partnerDisplayName}.
          </p>
        </div>

        <Link
          href="/discover"
          className="self-start rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 sm:self-auto"
        >
          + Shortlist University
        </Link>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:grid-cols-4">
        <select
          value={countryFilter}
          onChange={(e) => {
            setCountryFilter(e.target.value);
            setCityFilter("");
          }}
          aria-label="Filter by country"
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No City Plans match your filters yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Shortlist a university from Discover and its City Plan will be created automatically.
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
