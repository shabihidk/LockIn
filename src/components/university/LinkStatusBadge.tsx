"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { revalidateUrl } from "@/actions/universities";
import type { LinkStatus } from "@/lib/db/types";
import { buildAdmissionsFallbackUrl } from "@/lib/url/fallback";

const STATUS_STYLE: Record<
  LinkStatus | "unchecked",
  { badge: string; dot: string; label: string }
> = {
  verified: {
    badge: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
    label: "Verified Link",
  },
  needs_manual_link: {
    badge: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
    label: "Needs Manual Link",
  },
  unreachable: {
    badge: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
    label: "Unreachable",
  },
  unchecked: {
    badge: "border-white/10 bg-white/[0.04] text-zinc-400",
    dot: "bg-zinc-500",
    label: "Unchecked",
  },
};

export function LinkStatusBadge({
  table,
  recordId,
  column,
  url,
  status,
  universityName,
  cityName,
  compact = false,
  onRevalidated,
}: {
  table: "universities" | "university_programs" | "user_applications";
  recordId: string;
  column: "admissions_url" | "program_url" | "portal_url";
  url: string | null | undefined;
  status: LinkStatus | null | undefined;
  universityName: string;
  cityName?: string | null;
  compact?: boolean;
  onRevalidated?: (nextStatus: LinkStatus, finalUrl: string | null) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const effectiveStatus: LinkStatus | "unchecked" = status ?? "unchecked";
  const style = STATUS_STYLE[effectiveStatus] ?? STATUS_STYLE.unchecked;
  const fallbackUrl = buildAdmissionsFallbackUrl(universityName, cityName);
  const showFallback =
    !url ||
    effectiveStatus === "needs_manual_link" ||
    effectiveStatus === "unreachable";

  function handleRecheck() {
    setError(null);
    startTransition(async () => {
      const res = await revalidateUrl({ table, recordId, column });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onRevalidated?.(res.data.status, res.data.finalUrl);
      router.refresh();
    });
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
        } ${style.badge}`}
      >
        {effectiveStatus === "verified" ? (
          <CheckCircle2 className="h-3 w-3 shrink-0" />
        ) : effectiveStatus === "needs_manual_link" ? (
          <AlertTriangle className="h-3 w-3 shrink-0" />
        ) : effectiveStatus === "unreachable" ? (
          <XCircle className="h-3 w-3 shrink-0" />
        ) : (
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
        )}
        <span>{style.label}</span>
      </span>

      {url && (
        <button
          type="button"
          onClick={handleRecheck}
          disabled={isPending}
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-300 transition hover:border-white/20 hover:bg-white/[0.07] disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <RefreshCw className="h-3 w-3" />
          )}
          <span>Re-check Link</span>
        </button>
      )}

      {showFallback && (
        <a
          href={fallbackUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300 transition hover:bg-indigo-500/20"
        >
          <Search className="h-3 w-3" />
          <span>Google Admissions Search</span>
          <ExternalLink className="h-2.5 w-2.5" />
        </a>
      )}

      {error && (
        <span className="text-[11px] text-rose-400" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
