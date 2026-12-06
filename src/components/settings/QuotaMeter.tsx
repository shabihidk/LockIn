"use client";

import { Cpu } from "lucide-react";

export interface QuotaMeterData {
  usage_month: string;
  calls_used: number;
  calls_cap: number;
  grounded_queries_used: number;
  grounded_queries_cap: number;
}

function getRatio(used: number, cap: number): number {
  if (cap <= 0) return 0;
  return Math.min(100, Math.round((used / cap) * 100));
}

function getBarColor(pct: number): string {
  if (pct >= 90) return "bg-rose-400";
  if (pct >= 70) return "bg-amber-400";
  return "bg-indigo-400";
}

export function QuotaMeter({
  quota,
  variant = "card",
}: {
  quota: QuotaMeterData | null;
  variant?: "sidebar" | "card";
}) {
  if (variant === "sidebar") {
    if (!quota) return null;
    const callsPct = getRatio(quota.calls_used, quota.calls_cap);
    const queriesPct = getRatio(
      quota.grounded_queries_used,
      quota.grounded_queries_cap
    );

    return (
      <div className="space-y-2 rounded-xl border border-white/10 bg-[#111114] p-3 text-[11px]">
        <div className="flex items-center justify-between gap-2 text-zinc-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-300">
            <Cpu className="h-3.5 w-3.5 text-indigo-400" />
            AI Quota
          </span>
          <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
            {quota.usage_month}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-zinc-400">
            <span>Calls</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {quota.calls_used}/{quota.calls_cap}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all ${getBarColor(callsPct)}`}
              style={{ width: `${callsPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-zinc-400">
            <span>Searches</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {quota.grounded_queries_used}/{quota.grounded_queries_cap}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full transition-all ${getBarColor(queriesPct)}`}
              style={{ width: `${queriesPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-[#111114] p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
            <Cpu className="h-4 w-4 text-indigo-400" />
            AI Grounding Monthly Quota
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Shared 2-user Gemini Search Grounding budget with automatic 12-hour per-university cooldown.
          </p>
        </div>
        {quota && (
          <span className="rounded-full border border-white/10 bg-zinc-950 px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
            {quota.usage_month}
          </span>
        )}
      </div>

      {!quota ? (
        <p className="text-xs text-zinc-500">
          Quota status is currently unavailable. Manual tools and offline search continue to work normally.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#09090B] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Grounded AI Calls</span>
              <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                {quota.calls_used} / {quota.calls_cap}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${getBarColor(
                  getRatio(quota.calls_used, quota.calls_cap)
                )}`}
                style={{
                  width: `${getRatio(quota.calls_used, quota.calls_cap)}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#09090B] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">Web Search Grounding Queries</span>
              <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                {quota.grounded_queries_used} / {quota.grounded_queries_cap}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all ${getBarColor(
                  getRatio(
                    quota.grounded_queries_used,
                    quota.grounded_queries_cap
                  )
                )}`}
                style={{
                  width: `${getRatio(
                    quota.grounded_queries_used,
                    quota.grounded_queries_cap
                  )}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
