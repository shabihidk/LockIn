export function EmptyNull({
  value,
  fallback = "Not found — add manually",
  className = "",
}: {
  value: string | number | null | undefined;
  fallback?: string;
  className?: string;
}) {
  if (value === null || value === undefined || value === "") {
    return (
      <span className={`italic text-slate-400 ${className}`}>{fallback}</span>
    );
  }
  return <span className={className}>{String(value)}</span>;
}
