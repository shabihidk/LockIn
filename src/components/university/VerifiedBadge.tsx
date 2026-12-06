"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, LockOpen } from "lucide-react";
import { toggleVerifiedField } from "@/actions/verification";
import type { Json } from "@/lib/db/types";

export function VerifiedBadge({
  table,
  recordId,
  fieldGroupKey,
  verified,
  label,
  compact = false,
  onChanged,
}: {
  table:
    | "universities"
    | "university_programs"
    | "university_profile_assessments";
  recordId: string;
  fieldGroupKey: string;
  verified: boolean;
  label?: string;
  compact?: boolean;
  onChanged?: (
    nextVerified: boolean,
    verifiedFields?: Record<string, Json>
  ) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleToggle() {
    setError(null);
    const nextLocked = !verified;
    startTransition(async () => {
      const res = await toggleVerifiedField({
        table,
        recordId,
        fieldGroupKey,
        locked: nextLocked,
      });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onChanged?.(nextLocked, res.data.verifiedFields);
      router.refresh();
    });
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleToggle}
        disabled={isPending}
        title={
          verified
            ? "Verified lock enabled: future AI refreshes will stage changes for review instead of overwriting."
            : "Click to lock this field against silent AI overwrites."
        }
        className={`inline-flex items-center gap-1 rounded-full border transition disabled:opacity-60 ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
        } font-medium ${
          verified
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
            : "border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:bg-white/[0.06] hover:text-zinc-200"
        }`}
      >
        {isPending ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : verified ? (
          <Lock className="h-3 w-3" />
        ) : (
          <LockOpen className="h-3 w-3" />
        )}
        <span>{label ?? (verified ? "Verified" : "Lock")}</span>
      </button>
      {error && (
        <span className="text-[11px] text-rose-400" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
