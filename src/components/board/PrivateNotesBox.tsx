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
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <Lock className="h-3.5 w-3.5 text-slate-500" />
          Private Notes
        </span>
        <span className="text-[11px] text-slate-400">
          Owner-only (RLS locked, not in Realtime)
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
        placeholder="Personal reflections, referee follow-ups, scholarship essays..."
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
      />

      <div className="flex items-center justify-between">
        <span className="text-[11px] text-emerald-700">
          {error ? <span className="text-rose-600">{error}</span> : status}
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          <Save className="h-3 w-3" />
          {saving ? "Saving..." : "Save Private Note"}
        </button>
      </div>
    </div>
  );
}
