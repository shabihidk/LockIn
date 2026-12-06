"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { shortlistUniversity } from "@/actions/shortlist";
import {
  resolveCityForScan,
  searchCities,
  searchUniversities,
  type ScannableCityOption,
  type UniversitySearchResult,
} from "@/actions/universities";
import { LookupDialog } from "./LookupDialog";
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
  const [cityId, setCityId] = useState("");
  const [cities, setCities] = useState<ScannableCityOption[]>([]);
  const [scanCandidates, setScanCandidates] = useState<ScannableCityOption[]>([]);
  const [selectedScanCityId, setSelectedScanCityId] = useState("");
  const [scanningCity, setScanningCity] = useState(false);
  const [scanBanner, setScanBanner] = useState<{
    tone: "success" | "warning" | "error";
    title: string;
    detail: string;
    canForce?: boolean;
  } | null>(null);
  const [results, setResults] = useState<UniversitySearchResult[]>(initialUniversities);
  const [searching, setSearching] = useState(false);
  const [shortlistingId, setShortlistingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [cityPrompt, setCityPrompt] = useState<{
    universityId: string;
    universityName: string;
    countryId: string;
  } | null>(null);

  async function loadCitiesForCountry(nextCountry: string) {
    if (!nextCountry) {
      setCities([]);
      return;
    }
    const res = await searchCities(nextCountry);
    if (res.ok) {
      setCities(
        res.data.map((c) => ({
          id: c.id,
          name: c.name,
          country_id: c.country_id,
          admin1_name: c.admin1_name,
        }))
      );
    }
  }

  async function runSearch(
    nextQuery = query,
    nextCountry = countryId,
    nextCity = cityId
  ) {
    setSearching(true);
    setError(null);
    const trimmedQuery = nextQuery.trim();
    const res = await searchUniversities({
      query: trimmedQuery || undefined,
      countryId: nextCountry || undefined,
      cityId: nextCity || undefined,
      limit: 36,
    });
    setSearching(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setResults(res.data);

    // Tier 2 City Scan auto-suggestion when active search/city returns < 5 results
    const hasSearchIntent = Boolean(nextCity || trimmedQuery.length >= 2);
    if (hasSearchIntent && res.data.length < 5) {
      if (nextCity) {
        const picked = cities.find((c) => c.id === nextCity);
        if (picked) {
          setScanCandidates([picked]);
          setSelectedScanCityId(picked.id);
        }
      } else if (trimmedQuery.length >= 2) {
        const cityRes = await resolveCityForScan({
          query: trimmedQuery,
          countryId: nextCountry || undefined,
        });
        if (cityRes.ok && cityRes.data.length > 0) {
          setScanCandidates(cityRes.data);
          setSelectedScanCityId(cityRes.data[0].id);
        } else {
          setScanCandidates([]);
          setSelectedScanCityId("");
        }
      }
    } else {
      setScanCandidates([]);
      setSelectedScanCityId("");
    }
  }

  async function handleCityScan(force = false) {
    const targetCity =
      scanCandidates.find((c) => c.id === selectedScanCityId) ?? scanCandidates[0];
    if (!targetCity) return;

    setScanningCity(true);
    setScanBanner(null);

    try {
      const response = await fetch("/api/ai/city-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cityId: targetCity.id, force }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
        retryAfterSeconds?: number;
        insertedCount?: number;
        skippedDuplicates?: number;
        partial?: boolean;
        quota?: { calls_used: number; calls_cap: number } | null;
      };

      if (!response.ok || !payload.ok) {
        if (payload.code === "COOLDOWN_ACTIVE") {
          setScanBanner({
            tone: "warning",
            title: `12-hour scan cooldown active for ${targetCity.name}`,
            detail:
              payload.message ??
              "This city was already scanned recently. You can force a fresh web scan if needed.",
            canForce: true,
          });
          return;
        }
        if (payload.code === "AI_QUOTA_EXCEEDED") {
          setScanBanner({
            tone: "error",
            title: "Monthly AI quota exhausted",
            detail:
              payload.message ??
              "Local search and manual university creation remain available offline.",
          });
          return;
        }
        setScanBanner({
          tone: "error",
          title: `City web scan failed for ${targetCity.name}`,
          detail: payload.message ?? "Could not complete Tier 2 city scan.",
        });
        return;
      }

      const added = payload.insertedCount ?? 0;
      const skipped = payload.skippedDuplicates ?? 0;
      const quotaNote = payload.quota
        ? ` Quota: ${payload.quota.calls_used}/${payload.quota.calls_cap}.`
        : "";

      setScanBanner({
        tone: added > 0 ? "success" : "warning",
        title:
          added > 0
            ? `Added ${added} new ${added === 1 ? "institution" : "institutions"} in ${targetCity.name}`
            : `No additional institutions added for ${targetCity.name}`,
        detail: `${skipped} duplicate(s) already in directory were skipped.${quotaNote}`,
      });

      await runSearch(query, countryId, cityId);
      router.refresh();
    } catch {
      setScanBanner({
        tone: "error",
        title: "Network error during city scan",
        detail: "Could not reach /api/ai/city-scan.",
      });
    } finally {
      setScanningCity(false);
    }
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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-serif-display text-3xl font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-4xl">
            Discover Universities
          </h1>
          <p className="mt-1.5 text-sm text-[#A3A3A8]">
            Instant trigram search across 33,700+ global institutions, or add custom universities offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setLookupOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
          >
            <Sparkles className="h-4 w-4" />
            Lookup Any University (AI)
          </button>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:border-white/[0.16] hover:bg-[#2B2B31]"
          >
            <Plus className="h-4 w-4" />
            Add Custom University
          </button>
        </div>
      </div>

      <SearchBar
        query={query}
        onQueryChange={setQuery}
        countryId={countryId}
        onCountryChange={(val) => {
          setCountryId(val);
          setCityId("");
          setScanBanner(null);
          void loadCitiesForCountry(val);
          void runSearch(query, val, "");
        }}
        cityId={cityId}
        onCityChange={(val) => {
          setCityId(val);
          setScanBanner(null);
          void runSearch(query, countryId, val);
        }}
        countries={countries}
        cities={cities}
        loading={searching}
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
      />

      {scanCandidates.length > 0 && results.length < 5 && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#7C90B8]/30 bg-gradient-to-r from-[#7C90B8]/12 via-[#18181B] to-[#D47E52]/10 px-4 py-4 text-xs text-[#F5F2EB] sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 font-medium">
              <Sparkles className="h-4 w-4 shrink-0 text-[#D47E52]" />
              <span>
                Only {results.length} {results.length === 1 ? "institution" : "institutions"} found locally
                {(() => {
                  const target =
                    scanCandidates.find((c) => c.id === selectedScanCityId) ??
                    scanCandidates[0];
                  return target ? ` in ${target.name}` : "";
                })()}
                .
              </span>
            </div>
            <p className="text-[11px] text-[#A3A3A8]">
              Run a Tier 2 live web scan to discover additional universities, applied-sciences institutes, and branch campuses without duplicating existing rows.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {scanCandidates.length > 1 && (
              <select
                value={selectedScanCityId}
                onChange={(e) => setSelectedScanCityId(e.target.value)}
                aria-label="Select city for web scan"
                className="min-h-[40px] rounded-full border border-white/[0.1] bg-[#141417] px-3.5 py-1.5 text-base text-[#F5F2EB] outline-hidden focus:border-[#D47E52]/65 sm:text-xs"
              >
                {scanCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.country_id})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={scanningCity}
              onClick={() => void handleCityScan(false)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-60"
            >
              {scanningCity ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>
                {scanningCity
                  ? "Scanning Web..."
                  : `Scan Web for More Universities in ${
                      (
                        scanCandidates.find((c) => c.id === selectedScanCityId) ??
                        scanCandidates[0]
                      )?.name ?? "City"
                    }`}
              </span>
            </button>
          </div>
        </div>
      )}

      {scanBanner && (
        <div
          role={scanBanner.tone === "error" ? "alert" : "status"}
          className={`flex flex-col justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs sm:flex-row sm:items-center ${
            scanBanner.tone === "success"
              ? "border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]"
              : scanBanner.tone === "warning"
                ? "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FDE68A]"
                : "border-[#F87171]/30 bg-[#F87171]/10 text-[#FECACA]"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {scanBanner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">{scanBanner.title}</p>
              <p className="mt-0.5 opacity-90">{scanBanner.detail}</p>
            </div>
          </div>
          {scanBanner.canForce && (
            <button
              type="button"
              disabled={scanningCity}
              onClick={() => void handleCityScan(true)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/20 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] transition hover:bg-[#F59E0B]/30 sm:self-auto"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Force Scan Anyway
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F87171]/30 bg-[#F87171]/10 px-4 py-3 text-sm text-[#FECACA]"
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-[#7A7A82]">
        <span className="tabular-nums">
          Showing {results.length} {results.length === 1 ? "institution" : "institutions"}
        </span>
      </div>

      {results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/[0.12] bg-[#18181B] p-12 text-center">
          <Compass className="mx-auto mb-3 h-7 w-7 text-[#7A7A82]" />
          <p className="text-sm font-medium text-[#F5F2EB]">No universities matched locally.</p>
          <p className="mt-1 text-xs text-[#A3A3A8]">
            Try a broader keyword or add the university manually with zero external API calls.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setLookupOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Lookup with AI
            </button>
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-4 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Custom University
            </button>
          </div>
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

      <LookupDialog
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        countries={countries}
        onFound={(id) => {
          router.push(`/universities/${id}`);
          router.refresh();
        }}
        onSwitchToManual={() => setManualOpen(true)}
      />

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
