"use client";

import { useState } from "react";
import { Lock, Save } from "lucide-react";
import { savePrivateNotes } from "@/actions/applications";

export function PrivateNotesBox({
  applicationId,
  initialBody,
}: {
  applicationId: string;
  initialBody: string;
}) {
  const [body, setBody] = useState(initialBody);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setStatus(null);
    const res = await savePrivateNotes({ applicationId, body });
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStatus("Saved privately");
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-500/20 bg-amber-500/[0.03] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200/90">
          <Lock className="h-3.5 w-3.5 text-amber-400" />
          Private Notes
        </span>
        <span className="text-[11px] text-zinc-500">
          Owner-only · Excluded from Realtime
        </span>
      </div>

      <textarea
        rows={3}
        maxLength={20000}
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          setStatus(null);
        }}
        placeholder="Personal reflections, referee follow-ups, essay angles..."
        className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 outline-hidden focus:border-amber-400/50"
      />

      <div className="flex items-center justify-between">
        <span className="text-[11px] text-emerald-400">
          {error ? <span className="text-rose-400">{error}</span> : status}
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.1] disabled:opacity-50"
        >
          <Save className="h-3 w-3" />
          {saving ? "Saving..." : "Save Private Note"}
        </button>
      </div>
    </div>
  );
}
