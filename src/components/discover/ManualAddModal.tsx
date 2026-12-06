"use client";

import { useEffect, useState } from "react";
import { createManualUniversity, searchCities } from "@/actions/universities";
import { Modal } from "@/components/ui/Modal";
import type { Database } from "@/lib/db/types";

type CityRow = Database["public"]["Tables"]["cities"]["Row"];

const INPUT_CLASS =
  "min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm";

export function ManualAddModal({
  open,
  onClose,
  countries,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  countries: Array<{ id: string; name: string }>;
  onCreated: (universityId: string) => void;
}) {
  const [name, setName] = useState("");
  const [countryId, setCountryId] = useState(countries[0]?.id ?? "");
  const [cities, setCities] = useState<CityRow[]>([]);
  const [cityId, setCityId] = useState("");
  const [newCityName, setNewCityName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !countryId) return;
    let cancelled = false;
    void searchCities(countryId, "").then((res) => {
      if (!cancelled && res.ok) setCities(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [open, countryId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await createManualUniversity({
      name: name.trim(),
      countryId,
      cityId: newCityName.trim() ? null : cityId || null,
      newCityName: newCityName.trim() || null,
      websiteUrl: websiteUrl.trim() || null,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }

    setName("");
    setCityId("");
    setNewCityName("");
    setWebsiteUrl("");
    onCreated(res.data.id);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Custom University"
      subtitle="Tier 4 manual escape hatch — works completely offline."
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
            University Name *
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={250}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Constructor University"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Country *</label>
          <select
            required
            value={countryId}
            onChange={(e) => {
              setCountryId(e.target.value);
              setCityId("");
            }}
            className={INPUT_CLASS}
          >
            <option value="">Select country...</option>
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.id})
              </option>
            ))}
          </select>
        </div>

        {cities.length > 0 && (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Existing City</label>
            <select
              value={cityId}
              onChange={(e) => {
                setCityId(e.target.value);
                if (e.target.value) setNewCityName("");
              }}
              className={INPUT_CLASS}
            >
              <option value="">Or enter a new city below...</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            New City Name {!cityId ? "*" : "(optional override)"}
          </label>
          <input
            type="text"
            value={newCityName}
            onChange={(e) => setNewCityName(e.target.value)}
            placeholder="e.g. Bremen"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Official Website URL
          </label>
          <input
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://example.edu"
            className={INPUT_CLASS}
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
            disabled={submitting || !countryId || (!cityId && !newCityName.trim())}
            className="min-h-[42px] rounded-full bg-[#D47E52] px-5 py-2 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-40"
          >
            {submitting ? "Creating..." : "Create University"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
