import type { ApplicationStatus, RecordSource } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";

const STATUS_STYLES: Record<ApplicationStatus, { pill: string; dot: string }> = {
  not_applying: {
    pill: "border-white/10 bg-zinc-900/90 text-zinc-500",
    dot: "bg-zinc-600",
  },
  not_started: {
    pill: "border-white/10 bg-zinc-800/80 text-zinc-300",
    dot: "bg-zinc-400",
  },
  researching: {
    pill: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  in_progress: {
    pill: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  submitted: {
    pill: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
    dot: "bg-indigo-400",
  },
  offer_received: {
    pill: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  waitlisted: {
    pill: "border-orange-500/25 bg-orange-500/10 text-orange-300",
    dot: "bg-orange-400",
  },
  rejected: {
    pill: "border-rose-500/25 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
};

const SOURCE_LABELS: Record<RecordSource, string> = {
  seed_ror: "ROR",
  seed_hipo: "Hipo",
  seed_ror_hipo: "ROR · Hipo",
  ai_city_scan: "AI Scan",
  ai_lookup: "AI Lookup",
  manual: "Custom",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}

export function SourceBadge({ source }: { source: RecordSource }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] font-medium text-zinc-400">
      {SOURCE_LABELS[source]}
    </span>
  );
}

export function ToneBadge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "warn" | "success" | "info";
}) {
  const styles = {
    neutral: "border-white/10 bg-white/[0.04] text-zinc-300",
    warn: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    success: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    info: "border-indigo-500/25 bg-indigo-500/10 text-indigo-300",
  }[tone];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles}`}
    >
      {children}
    </span>
  );
}
