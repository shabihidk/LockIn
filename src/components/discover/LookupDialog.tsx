"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Search, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

const INPUT_CLASS =
  "w-full rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-indigo-500/70";

export function LookupDialog({
  open,
  onClose,
  countries,
  onFound,
  onSwitchToManual,
}: {
  open: boolean;
  onClose: () => void;
  countries: Array<{ id: string; name: string }>;
  onFound: (universityId: string) => void;
  onSwitchToManual: () => void;
}) {
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [countryId, setCountryId] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotFound(false);

    const trimmedQuery = query.trim();
    const trimmedCity = city.trim();
    const trimmedWebsite = websiteUrl.trim();

    if (!trimmedQuery && !trimmedWebsite) {
      setError("Enter a university name or an official website URL.");
      return;
    }

    const body: Record<string, string> = {};
    if (trimmedQuery) body.query = trimmedQuery;
    if (trimmedCity) body.city = trimmedCity;
    if (countryId) body.countryId = countryId;
    if (trimmedWebsite) body.websiteUrl = trimmedWebsite;

    setLoading(true);
    try {
      const response = await fetch("/api/ai/university/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        code?: string;
        message?: string;
        found?: boolean;
        universityId?: string | null;
      };

      if (!response.ok || !payload.ok) {
        setError(
          payload.message ??
            "Could not complete live university lookup right now. You can add it manually offline."
        );
        return;
      }

      if (!payload.found || !payload.universityId) {
        setNotFound(true);
        return;
      }

      onClose();
      onFound(payload.universityId);
    } catch {
      setError(
        "Network error while contacting AI lookup. Manual offline creation remains available."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title="Find Any University (Tier 3 AI Lookup)"
      subtitle="Search by official name or URL when an institution isn't in the local seed catalog."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            University Name
          </label>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. Constructor University Bremen"
            className={INPUT_CLASS}
            disabled={loading}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              City (optional)
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Bremen"
              className={INPUT_CLASS}
              disabled={loading}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Country (optional)
            </label>
            <select
              value={countryId}
              onChange={(e) => setCountryId(e.target.value)}
              className={INPUT_CLASS}
              disabled={loading}
            >
              <option value="">Auto-detect</option>
              {countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Official Website URL (optional)
          </label>
          <input
            type="url"
            value={websiteUrl}
            onChange={(e) => setWebsiteUrl(e.target.value)}
            placeholder="https://constructor.university"
            className={INPUT_CLASS}
            disabled={loading}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-xs text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {notFound && (
          <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <p>
              No matching university could be verified from grounded search sources.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onSwitchToManual();
              }}
              className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Add Manually Offline Instead
            </button>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-medium text-white transition hover:bg-indigo-400 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Verifying via Search...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                <Search className="h-3.5 w-3.5" />
                <span>Find &amp; Open</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
