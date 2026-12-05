"use client";

import Link from "next/link";
import { Check, ExternalLink, MapPin, Plus } from "lucide-react";
import type { UniversitySearchResult } from "@/actions/universities";
import { SourceBadge, ToneBadge } from "@/components/ui/Badge";

export function UniversityCard({
  university,
  shortlisting,
  onShortlist,
}: {
  university: UniversitySearchResult;
  shortlisting: boolean;
  onShortlist: (u: UniversitySearchResult) => void;
}) {
  const isShortlisted = Boolean(university.shortlist_item_id);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300">
      <div>
        <div className="mb-2 flex items-start justify-between gap-3">
          <Link
            href={`/universities/${university.id}`}
            className="text-base font-semibold text-slate-900 hover:underline"
          >
            {university.name}
          </Link>
          <SourceBadge source={university.source} />
        </div>

        {university.aliases.length > 0 && (
          <p className="mb-2 line-clamp-1 text-xs text-slate-500">
            Also known as: {university.aliases.slice(0, 4).join(", ")}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            {university.city_name ? (
              `${university.city_name}, ${university.country_name ?? university.country_id}`
            ) : (
              <span>
                {university.country_name ?? university.country_id}{" "}
                <ToneBadge tone="warn">City not set</ToneBadge>
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3">
          <Link
            href={`/universities/${university.id}`}
            className="text-xs font-medium text-slate-700 hover:text-slate-900 hover:underline"
          >
            View profile
          </Link>
          {university.website_url && (
            <a
              href={university.website_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
            >
              Site <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {isShortlisted ? (
          <Link
            href="/city-plans"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700"
          >
            <Check className="h-3.5 w-3.5" />
            Shortlisted
          </Link>
        ) : (
          <button
            type="button"
            disabled={shortlisting}
            onClick={() => onShortlist(university)}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {shortlisting ? "Adding..." : "Add to Shortlist"}
          </button>
        )}
      </div>
    </article>
  );
}
