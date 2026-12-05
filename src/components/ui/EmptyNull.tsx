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
          className={`inline-flex items-center gap-1.5 rounded-md border border-dashed border-white/15 bg-white/[0.02] px-2 py-0.5 text-xs text-zinc-400 transition hover:border-indigo-400/50 hover:bg-indigo-500/10 hover:text-indigo-300 ${className}`}
        >
          <Plus className="h-3 w-3" />
          <span>{fallback}</span>
        </button>
      );
    }

    return (
      <span className={`inline-flex items-center gap-1 text-zinc-500 ${className}`}>
        <MinusCircle className="h-3 w-3 shrink-0 text-zinc-600" />
        <span className="italic">{fallback}</span>
      </span>
    );
  }
  return <span className={className}>{String(value)}</span>;
}
