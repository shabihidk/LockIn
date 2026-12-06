"use client";

import { Search } from "lucide-react";

type CountryOption = { id: string; name: string };
type CityOption = { id: string; name: string };

const QUICK_COUNTRY_CHIPS = [
  { id: "", label: "All" },
  { id: "DE", label: "Germany" },
  { id: "GB", label: "UK" },
  { id: "US", label: "USA" },
  { id: "CA", label: "Canada" },
  { id: "NL", label: "Netherlands" },
  { id: "AU", label: "Australia" },
  { id: "CH", label: "Switzerland" },
  { id: "SE", label: "Sweden" },
];

export function SearchBar({
  query,
  onQueryChange,
  countryId,
  onCountryChange,
  cityId,
  onCityChange,
  countries,
  cities,
  loading,
  onSubmit,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  countryId: string;
  onCountryChange: (val: string) => void;
  cityId: string;
  onCityChange: (val: string) => void;
  countries: CountryOption[];
  cities: CityOption[];
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search 33,700+ universities by name, acronym, city, or country..."
            className="w-full rounded-xl border border-white/10 bg-zinc-950 py-2.5 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden transition focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <select
          value={countryId}
          onChange={(e) => onCountryChange(e.target.value)}
          aria-label="Filter by country"
          className="rounded-xl border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-200 outline-hidden focus:border-indigo-500/70 sm:w-48"
        >
          <option value="">All countries ({countries.length})</option>
          {countries.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.id})
            </option>
          ))}
        </select>

        {countryId && (
          <select
            value={cityId}
            onChange={(e) => onCityChange(e.target.value)}
            aria-label="Filter by city"
            className="rounded-xl border border-white/10 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-200 outline-hidden focus:border-indigo-500/70 sm:w-44"
          >
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-zinc-100 px-5 py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
        >
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_COUNTRY_CHIPS.map((chip) => {
          const active = countryId === chip.id;
          return (
            <button
              key={chip.id || "ALL"}
              type="button"
              onClick={() => onCountryChange(chip.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                active
                  ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                  : "border-white/10 bg-zinc-950/60 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
