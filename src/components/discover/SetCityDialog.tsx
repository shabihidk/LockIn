"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { searchCities, setUniversityCity } from "@/actions/universities";
import { setCityAndShortlist } from "@/actions/shortlist";
import { Modal } from "@/components/ui/Modal";
import type { Database } from "@/lib/db/types";

type CityRow = Database["public"]["Tables"]["cities"]["Row"];

export function SetCityDialog({
  open,
  onClose,
  universityId,
  universityName,
  countryId,
  mode = "shortlist",
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  universityId: string;
  universityName: string;
  countryId: string;
  mode?: "shortlist" | "assign_only";
  onSuccess: () => void;
}) {
  const [cityQuery, setCityQuery] = useState("");
  const [cities, setCities] = useState<CityRow[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string>("");
  const [newCityName, setNewCityName] = useState("");
  const [loadingCities, setLoadingCities] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !countryId) return;
    let cancelled = false;
    setLoadingCities(true);
    setError(null);
    void searchCities(countryId, cityQuery).then((res) => {
      if (cancelled) return;
      setLoadingCities(false);
      if (res.ok) setCities(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [open, countryId, cityQuery]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      universityId,
      cityId: newCityName.trim() ? null : selectedCityId || null,
      newCityName: newCityName.trim() || null,
    };

    const res =
      mode === "shortlist"
        ? await setCityAndShortlist(payload)
        : await setUniversityCity(payload);

    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    setSelectedCityId("");
    setNewCityName("");
    onSuccess();
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign University City"
      subtitle={
        mode === "shortlist"
          ? `${universityName} was imported without a city. Pick or add its city to group it into a shared City Plan.`
          : `Assign a city in ${countryId} for ${universityName}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Search existing cities in {countryId}
          </label>
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Type city name..."
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70"
          />
        </div>

        <div className="max-h-44 divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 bg-zinc-950/60">
          {loadingCities ? (
            <p className="p-3 text-xs text-zinc-500">Searching cities...</p>
          ) : cities.length === 0 ? (
            <p className="p-3 text-xs text-zinc-500">
              No matching city in {countryId}. Add a new city below.
            </p>
          ) : (
            cities.map((c) => (
              <label
                key={c.id}
                className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm text-zinc-200 transition hover:bg-white/[0.04] ${
                  selectedCityId === c.id && !newCityName.trim()
                    ? "bg-indigo-500/15 text-indigo-200"
                    : ""
                }`}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="cityId"
                    checked={selectedCityId === c.id && !newCityName.trim()}
                    onChange={() => {
                      setSelectedCityId(c.id);
                      setNewCityName("");
                    }}
                    className="accent-indigo-500"
                  />
                  <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                  <span>{c.name}</span>
                  {c.admin1_name && (
                    <span className="text-xs text-zinc-500">({c.admin1_name})</span>
                  )}
                </span>
              </label>
            ))
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Or add a new city manually (offline-safe)
          </label>
          <input
            type="text"
            value={newCityName}
            onChange={(e) => setNewCityName(e.target.value)}
            placeholder={`e.g. Munich (${countryId})`}
            className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (!selectedCityId && !newCityName.trim())}
            className="rounded-xl bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-950 hover:bg-white disabled:opacity-40"
          >
            {submitting
              ? "Saving..."
              : mode === "shortlist"
                ? "Save City & Shortlist"
                : "Save City"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
