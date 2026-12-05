"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { shortlistUniversity } from "@/actions/shortlist";
import { searchUniversities, type UniversitySearchResult } from "@/actions/universities";
import { ManualAddModal } from "./ManualAddModal";
import { SearchBar } from "./SearchBar";
import { SetCityDialog } from "./SetCityDialog";
import { UniversityCard } from "./UniversityCard";

export function DiscoverClient({
  initialUniversities,
  countries,
}: {
  initialUniversities: UniversitySearchResult[];
  countries: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [countryId, setCountryId] = useState("");
  const [results, setResults] = useState<UniversitySearchResult[]>(initialUniversities);
  const [searching, setSearching] = useState(false);
  const [shortlistingId, setShortlistingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [cityPrompt, setCityPrompt] = useState<{
    universityId: string;
    universityName: string;
    countryId: string;
  } | null>(null);

  async function runSearch(nextQuery = query, nextCountry = countryId) {
    setSearching(true);
    setError(null);
    const res = await searchUniversities({
      query: nextQuery.trim() || undefined,
      countryId: nextCountry || undefined,
      limit: 36,
    });
    setSearching(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setResults(res.data);
  }

  async function handleShortlist(u: UniversitySearchResult) {
    setShortlistingId(u.id);
    setError(null);
    const res = await shortlistUniversity({ universityId: u.id });
    setShortlistingId(null);

    if (!res.ok) {
      if (res.code === "CITY_REQUIRED") {
        setCityPrompt({
          universityId: u.id,
          universityName: u.name,
          countryId: (res.meta?.countryId as string) || u.country_id,
        });
        return;
      }
      setError(res.message);
      return;
    }

    await runSearch();
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Discover Universities</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tier 1 instant offline search across seeded universities &amp; Tier 4 manual entry.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-2xs transition hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
          Add Custom University
        </button>
      </div>

      <SearchBar
        query={query}
        onQueryChange={setQuery}
        countryId={countryId}
        onCountryChange={(val) => {
          setCountryId(val);
          void runSearch(query, val);
        }}
        countries={countries}
        loading={searching}
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
      />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-800">No universities matched locally.</p>
          <p className="mt-1 text-xs text-slate-500">
            Add any university manually right now, or run <code className="font-mono">npm run seed:universities</code> to populate the directory.
          </p>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            Add Custom University
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((u) => (
            <UniversityCard
              key={u.id}
              university={u}
              shortlisting={shortlistingId === u.id}
              onShortlist={handleShortlist}
            />
          ))}
        </div>
      )}

      <ManualAddModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        countries={countries}
        onCreated={(id) => {
          router.push(`/universities/${id}`);
          router.refresh();
        }}
      />

      {cityPrompt && (
        <SetCityDialog
          open={Boolean(cityPrompt)}
          onClose={() => setCityPrompt(null)}
          universityId={cityPrompt.universityId}
          universityName={cityPrompt.universityName}
          countryId={cityPrompt.countryId}
          mode="shortlist"
          onSuccess={() => {
            void runSearch();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
