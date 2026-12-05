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
    <article className="group flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111114] p-5 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset] transition hover:border-white/20">
      <div>
        <div className="mb-2 flex items-start justify-between gap-3">
          <Link
            href={`/universities/${university.id}`}
            className="text-sm font-semibold leading-snug text-zinc-100 transition group-hover:text-indigo-300"
          >
            {university.name}
          </Link>
          <SourceBadge source={university.source} />
        </div>

        {university.aliases.length > 0 && (
          <p className="mb-2.5 line-clamp-1 text-xs text-zinc-500">
            {university.aliases.slice(0, 4).join(" · ")}
          </p>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
            {university.city_name ? (
              <span>
                {university.city_name},{" "}
                <span className="text-zinc-500">
                  {university.country_name ?? university.country_id}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                {university.country_name ?? university.country_id}
                <ToneBadge tone="warn">City required</ToneBadge>
              </span>
            )}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5">
        <div className="flex items-center gap-3">
          <Link
            href={`/universities/${university.id}`}
            className="text-xs font-medium text-zinc-300 transition hover:text-white"
          >
            Open profile
          </Link>
          {university.website_url && (
            <a
              href={university.website_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-zinc-500 transition hover:text-zinc-300"
            >
              Website <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {isShortlisted ? (
          <Link
            href="/city-plans"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <Check className="h-3.5 w-3.5" />
            Shortlisted
          </Link>
        ) : (
          <button
            type="button"
            disabled={shortlisting}
            onClick={() => onShortlist(university)}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {shortlisting ? "Adding..." : "Shortlist"}
          </button>
        )}
      </div>
    </article>
  );
}
