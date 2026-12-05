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
      title="Set university city"
      subtitle={
        mode === "shortlist"
          ? `${universityName} has no city recorded yet (Hipo-only entry). Pick or add its city to group it into a shared City Plan.`
          : `Assign a city in ${countryId} for ${universityName}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Search existing cities in {countryId}
          </label>
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Type city name..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
          {loadingCities ? (
            <p className="p-3 text-xs text-slate-500">Searching cities...</p>
          ) : cities.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">
              No matching city found in {countryId}. Enter a new city below.
            </p>
          ) : (
            cities.map((c) => (
              <label
                key={c.id}
                className={`flex cursor-pointer items-center justify-between px-3 py-2 text-sm hover:bg-slate-50 ${
                  selectedCityId === c.id && !newCityName.trim() ? "bg-slate-100 font-medium" : ""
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
                  />
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{c.name}</span>
                  {c.admin1_name && (
                    <span className="text-xs text-slate-400">({c.admin1_name})</span>
                  )}
                </span>
              </label>
            ))
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Or add a new city manually (offline-safe)
          </label>
          <input
            type="text"
            value={newCityName}
            onChange={(e) => setNewCityName(e.target.value)}
            placeholder={`e.g. Munich (${countryId})`}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (!selectedCityId && !newCityName.trim())}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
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
