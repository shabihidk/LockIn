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

function getBarColor(pct: number, defaultClass: string): string {
  if (pct >= 90) return "bg-[#F87171]";
  if (pct >= 70) return "bg-[#F59E0B]";
  return defaultClass;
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
      <div className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-3 text-[11px]">
        <div className="flex items-center justify-between gap-2 text-[#A3A3A8]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F2EB]">
            <Cpu className="h-3.5 w-3.5 text-[#D47E52]" />
            AI Quota
          </span>
          <span className="font-mono text-[10px] text-[#7A7A82] tabular-nums">
            {quota.usage_month}
          </span>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#A3A3A8]">
            <span>Calls</span>
            <span className="font-mono text-[#F5F2EB] tabular-nums">
              {quota.calls_used}/{quota.calls_cap}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all ${getBarColor(
                callsPct,
                "bg-[#D47E52]"
              )}`}
              style={{ width: `${callsPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[#A3A3A8]">
            <span>Searches</span>
            <span className="font-mono text-[#F5F2EB] tabular-nums">
              {quota.grounded_queries_used}/{quota.grounded_queries_cap}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all ${getBarColor(
                queriesPct,
                "bg-[#7C90B8]"
              )}`}
              style={{ width: `${queriesPct}%` }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
            <Cpu className="h-4 w-4 text-[#D47E52]" />
            AI Monthly Quota
          </h2>
          <p className="mt-0.5 text-xs text-[#A3A3A8]">
            Shared 2-user Tavily + Gemini intelligence budget with 12-hour per-university cooldown.
          </p>
        </div>
        {quota && (
          <span className="rounded-full border border-white/[0.08] bg-[#141417] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[#A3A3A8]">
            {quota.usage_month}
          </span>
        )}
      </div>

      {!quota ? (
        <p className="text-xs text-[#7A7A82]">
          Quota status is currently unavailable. Manual tools and offline search continue to work normally.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#A3A3A8]">AI Calls</span>
              <span className="font-mono font-semibold text-[#F5F2EB] tabular-nums">
                {quota.calls_used} / {quota.calls_cap}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full rounded-full transition-all ${getBarColor(
                  getRatio(quota.calls_used, quota.calls_cap),
                  "bg-[#D47E52]"
                )}`}
                style={{
                  width: `${getRatio(quota.calls_used, quota.calls_cap)}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-[#141417] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#A3A3A8]">Web Search Queries</span>
              <span className="font-mono font-semibold text-[#F5F2EB] tabular-nums">
                {quota.grounded_queries_used} / {quota.grounded_queries_cap}
              </span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className={`h-full rounded-full transition-all ${getBarColor(
                  getRatio(
                    quota.grounded_queries_used,
                    quota.grounded_queries_cap
                  ),
                  "bg-[#7C90B8]"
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
