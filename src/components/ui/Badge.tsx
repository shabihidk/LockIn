import type { ApplicationStatus, RecordSource } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";

const STATUS_STYLES: Record<ApplicationStatus, string> = {
  not_applying: "bg-slate-100 text-slate-500 border-slate-200",
  not_started: "bg-slate-100 text-slate-700 border-slate-200",
  researching: "bg-sky-50 text-sky-700 border-sky-200",
  in_progress: "bg-amber-50 text-amber-800 border-amber-200",
  submitted: "bg-indigo-50 text-indigo-700 border-indigo-200",
  offer_received: "bg-emerald-50 text-emerald-700 border-emerald-200",
  waitlisted: "bg-orange-50 text-orange-700 border-orange-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
};

const SOURCE_LABELS: Record<RecordSource, string> = {
  seed_ror: "ROR",
  seed_hipo: "Hipo",
  seed_ror_hipo: "ROR + Hipo",
  ai_city_scan: "AI Scan",
  ai_lookup: "AI Lookup",
  manual: "Manual",
};

export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}

export function SourceBadge({ source }: { source: RecordSource }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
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
    neutral: "border-slate-200 bg-slate-50 text-slate-700",
    warn: "border-amber-200 bg-amber-50 text-amber-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-700",
    info: "border-indigo-200 bg-indigo-50 text-indigo-700",
  }[tone];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles}`}>
      {children}
    </span>
  );
}
