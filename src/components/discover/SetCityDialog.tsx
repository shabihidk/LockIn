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
            className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#FECACA]"
          >
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Search existing cities in {countryId}
          </label>
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Type city name..."
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <div className="max-h-48 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-[#141417]">
          {loadingCities ? (
            <p className="p-3.5 text-xs text-[#7A7A82]">Searching cities...</p>
          ) : cities.length === 0 ? (
            <p className="p-3.5 text-xs text-[#7A7A82]">
              No matching city in {countryId}. Add a new city below.
            </p>
          ) : (
            cities.map((c) => {
              const selected = selectedCityId === c.id && !newCityName.trim();
              return (
                <label
                  key={c.id}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between px-3.5 py-2.5 text-sm transition ${
                    selected
                      ? "bg-[#D47E52]/14 text-[#F3CBB5]"
                      : "text-[#F5F2EB] hover:bg-white/[0.04]"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="cityId"
                      checked={selected}
                      onChange={() => {
                        setSelectedCityId(c.id);
                        setNewCityName("");
                      }}
                      className="accent-[#D47E52]"
                    />
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7A7A82]" />
                    <span>{c.name}</span>
                    {c.admin1_name && (
                      <span className="text-xs text-[#7A7A82]">({c.admin1_name})</span>
                    )}
                  </span>
                </label>
              );
            })
          )}
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Or add a new city manually (offline-safe)
          </label>
          <input
            type="text"
            value={newCityName}
            onChange={(e) => setNewCityName(e.target.value)}
            placeholder={`e.g. Munich (${countryId})`}
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-full border border-white/[0.08] bg-[#232327] px-5 py-2 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || (!selectedCityId && !newCityName.trim())}
            className="min-h-[42px] rounded-full bg-[#D47E52] px-5 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-40"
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
