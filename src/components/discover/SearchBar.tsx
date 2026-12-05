"use client";

import { Search } from "lucide-react";

type CountryOption = { id: string; name: string };

export function SearchBar({
  query,
  onQueryChange,
  countryId,
  onCountryChange,
  countries,
  loading,
  onSubmit,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  countryId: string;
  onCountryChange: (val: string) => void;
  countries: CountryOption[];
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row"
    >
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Search universities, acronyms, cities, or countries..."
          className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 outline-hidden transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
        />
      </div>

      <select
        value={countryId}
        onChange={(e) => onCountryChange(e.target.value)}
        aria-label="Filter by country"
        className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 sm:w-56"
      >
        <option value="">All countries</option>
        {countries.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.id})
          </option>
        ))}
      </select>

      <button
        type="submit"
        disabled={loading}
        className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
      >
        {loading ? "Searching..." : "Search"}
      </button>
    </form>
  );
}
