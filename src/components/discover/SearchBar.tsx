"use client";

import { useMemo } from "react";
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
  const quickCities = useMemo(() => {
    const base = cities.slice(0, 16);
    if (cityId && !base.some((c) => c.id === cityId)) {
      const selected = cities.find((c) => c.id === cityId);
      if (selected) return [...base, selected];
    }
    return base;
  }, [cities, cityId]);

  return (
    <div className="space-y-3.5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-4 sm:p-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A7A82]" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search 33,700+ universities by name, acronym, city, or country..."
            className="min-h-[46px] w-full rounded-full border border-white/[0.08] bg-[#141417] py-2.5 pl-11 pr-4 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <select
          value={countryId}
          onChange={(e) => onCountryChange(e.target.value)}
          aria-label="Filter by country"
          className="min-h-[44px] rounded-full border border-white/[0.08] bg-[#141417] px-4 py-2 text-base text-[#F5F2EB] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:w-48 sm:text-sm"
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
            className="min-h-[44px] rounded-full border border-white/[0.08] bg-[#141417] px-4 py-2 text-base text-[#F5F2EB] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:w-44 sm:text-sm"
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
          className="min-h-[44px] shrink-0 rounded-full bg-[#D47E52] px-6 py-2.5 text-sm font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
        >
          {loading ? "Searching..." : "Search"}
        </button>
      </form>

      <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
        {QUICK_COUNTRY_CHIPS.map((chip) => {
          const active = countryId === chip.id;
          return (
            <button
              key={chip.id || "ALL"}
              type="button"
              onClick={() => onCountryChange(chip.id)}
              className={`min-h-[36px] shrink-0 rounded-full border px-3.5 py-1 text-xs transition ${
                active
                  ? "border-[#D47E52] bg-[#D47E52] font-semibold text-[#111113]"
                  : "border-white/[0.06] bg-[#232327] font-medium text-[#A3A3A8] hover:border-white/[0.14] hover:text-[#F5F2EB]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {countryId && quickCities.length > 0 && (
        <div className="-mx-4 flex items-center gap-1.5 overflow-x-auto border-t border-white/[0.06] px-4 pt-3 no-scrollbar sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => onCityChange("")}
            className={`min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs transition ${
              cityId === ""
                ? "border-[#7C90B8]/50 bg-[#7C90B8]/20 font-semibold text-[#DCE5F5]"
                : "border-white/[0.06] bg-[#232327] font-medium text-[#A3A3A8] hover:border-white/[0.14] hover:text-[#F5F2EB]"
            }`}
          >
            All cities
          </button>
          {quickCities.map((c) => {
            const active = cityId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onCityChange(c.id)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3 py-1 text-xs transition ${
                  active
                    ? "border-[#7C90B8]/50 bg-[#7C90B8]/20 font-semibold text-[#DCE5F5]"
                    : "border-white/[0.06] bg-[#232327] font-medium text-[#A3A3A8] hover:border-white/[0.14] hover:text-[#F5F2EB]"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
