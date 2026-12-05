"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Compass, Plus } from "lucide-react";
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
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Discover Universities
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Instant trigram search across 33,700+ global institutions, or add custom universities offline.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setManualOpen(true)}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.08] sm:self-auto"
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
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span className="tabular-nums">
          Showing {results.length} {results.length === 1 ? "institution" : "institutions"}
        </span>
      </div>

      {results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-[#111114] p-12 text-center">
          <Compass className="mx-auto mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-200">No universities matched locally.</p>
          <p className="mt-1 text-xs text-zinc-500">
            Try a broader keyword or add the university manually with zero external API calls.
          </p>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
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
