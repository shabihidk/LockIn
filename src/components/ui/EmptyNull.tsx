import { MinusCircle, Plus } from "lucide-react";

export function EmptyNull({
  value,
  fallback = "Not found — add manually",
  className = "",
  onAddClick,
}: {
  value: string | number | null | undefined;
  fallback?: string;
  className?: string;
  onAddClick?: () => void;
}) {
  if (value === null || value === undefined || value === "") {
    if (onAddClick) {
      return (
        <button
          type="button"
          onClick={onAddClick}
          className={`inline-flex items-center gap-1.5 rounded-full border border-dashed border-white/[0.14] bg-[#141417] px-2.5 py-0.5 text-xs text-[#A3A3A8] transition hover:border-[#D47E52]/50 hover:bg-[#D47E52]/12 hover:text-[#F5F2EB] ${className}`}
        >
          <Plus className="h-3 w-3 shrink-0 text-[#D47E52]" />
          <span>{fallback}</span>
        </button>
      );
    }

    return (
      <span className={`inline-flex items-center gap-1 text-[#7A7A82] ${className}`}>
        <MinusCircle className="h-3 w-3 shrink-0 text-[#7A7A82]/80" />
        <span className="italic">{fallback}</span>
      </span>
    );
  }
  return <span className={className}>{String(value)}</span>;
}
