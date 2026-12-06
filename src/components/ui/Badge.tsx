import type { ApplicationStatus, RecordSource } from "@/lib/db/types";
import { APPLICATION_STATUS_LABELS } from "@/lib/domain/applications";

const STATUS_STYLES: Record<ApplicationStatus, { pill: string; dot: string }> = {
  not_applying: {
    pill: "border-white/[0.06] bg-[#141417] text-[#7A7A82]",
    dot: "bg-[#52525B]",
  },
  not_started: {
    pill: "border-white/[0.08] bg-[#232327] text-[#A3A3A8]",
    dot: "bg-[#A3A3A8]",
  },
  researching: {
    pill: "border-[#7C90B8]/30 bg-[#7C90B8]/12 text-[#C9D5EC]",
    dot: "bg-[#7C90B8]",
  },
  in_progress: {
    pill: "border-[#D47E52]/32 bg-[#D47E52]/14 text-[#F3CBB5]",
    dot: "bg-[#D47E52]",
  },
  submitted: {
    pill: "border-[#7C90B8]/40 bg-[#7C90B8]/18 text-[#DCE5F5]",
    dot: "bg-[#9BB0D6]",
  },
  offer_received: {
    pill: "border-[#34D399]/32 bg-[#34D399]/12 text-[#6EE7B7]",
    dot: "bg-[#34D399]",
  },
  waitlisted: {
    pill: "border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FDE68A]",
    dot: "bg-[#F59E0B]",
  },
  rejected: {
    pill: "border-[#F87171]/30 bg-[#F87171]/12 text-[#FECACA]",
    dot: "bg-[#F87171]",
  },
};

const SOURCE_LABELS: Record<RecordSource, string> = {
  seed_ror: "ROR",
  seed_hipo: "Hipo",
  seed_ror_hipo: "ROR + Hipo",
  ai_city_scan: "AI Scan",
  ai_lookup: "AI Lookup",
  manual: "Custom",
};

export function StatusBadge({
  status,
  compact = false,
}: {
  status: ApplicationStatus;
  compact?: boolean;
}) {
  const style = STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      } ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${style.dot}`} />
      {APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}

export function SourceBadge({ source }: { source: RecordSource }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-white/[0.08] bg-[#232327]/70 px-2.5 py-0.5 text-[11px] font-medium text-[#A3A3A8]">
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
    neutral: "border-white/[0.08] bg-[#232327] text-[#F5F2EB]",
    warn: "border-[#F59E0B]/30 bg-[#F59E0B]/12 text-[#FDE68A]",
    success: "border-[#34D399]/30 bg-[#34D399]/12 text-[#6EE7B7]",
    info: "border-[#7C90B8]/32 bg-[#7C90B8]/14 text-[#C9D5EC]",
  }[tone];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles}`}
    >
      {children}
    </span>
  );
}
