"use client";

import Link from "next/link";
import { Check, ExternalLink, MapPin, Plus } from "lucide-react";
import type { UniversitySearchResult } from "@/actions/universities";
import { SourceBadge, ToneBadge } from "@/components/ui/Badge";
import { CoverArt } from "@/components/ui/CoverArt";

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
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/[0.06] bg-[#18181B] transition hover:border-white/[0.14] hover:bg-[#1D1D21]">
      <div>
        <div className="relative">
          <Link href={`/universities/${university.id}`} className="block">
            <CoverArt
              imageUrl={university.image_url}
              title={university.name}
              subtitle={university.city_name ?? university.country_name}
              kind="university"
              monogramSize="md"
              className="h-28 w-full shrink-0"
            />
          </Link>
          <div className="absolute right-2.5 top-2.5 z-30">
            <SourceBadge source={university.source} />
          </div>
        </div>

        <div className="p-4">
          <Link
            href={`/universities/${university.id}`}
            className="line-clamp-2 text-[15px] font-semibold leading-snug text-[#F5F2EB] transition group-hover:text-[#F3CBB5]"
          >
            {university.name}
          </Link>

          {university.aliases.length > 0 && (
            <p className="mt-1.5 line-clamp-1 text-xs text-[#7A7A82]">
              {university.aliases.slice(0, 4).join(" · ")}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#A3A3A8]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7A7A82]" />
              {university.city_name ? (
                <span>
                  {university.city_name},{" "}
                  <span className="text-[#7A7A82]">
                    {university.country_name ?? university.country_id}
                  </span>
                </span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span>{university.country_name ?? university.country_id}</span>
                  <ToneBadge tone="warn">City required</ToneBadge>
                </span>
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] py-3.5">
        <div className="flex items-center gap-3">
          <Link
            href={`/universities/${university.id}`}
            className="text-xs font-medium text-[#A3A3A8] transition hover:text-[#F5F2EB]"
          >
            Open profile
          </Link>
          {university.website_url && (
            <a
              href={university.website_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#7A7A82] transition hover:text-[#C9D5EC]"
            >
              Website <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {isShortlisted ? (
          <Link
            href="/city-plans"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#34D399]/30 bg-[#34D399]/12 px-3.5 py-1.5 text-xs font-medium text-[#6EE7B7] transition hover:bg-[#34D399]/20"
          >
            <Check className="h-3.5 w-3.5" />
            Shortlisted
          </Link>
        ) : (
          <button
            type="button"
            disabled={shortlisting}
            onClick={() => onShortlist(university)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#D47E52] px-4 py-1.5 text-xs font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {shortlisting ? "Adding..." : "Shortlist"}
          </button>
        )}
      </div>
    </article>
  );
}
