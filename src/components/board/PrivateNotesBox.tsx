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
    <div className="flex flex-col justify-between space-y-3 rounded-xl border border-[#D47E52]/20 bg-[#141417] p-3.5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F5F2EB]">
            <Lock className="h-3.5 w-3.5 text-[#D47E52]" />
            Private Notes
          </span>
          <span className="text-[11px] text-[#7A7A82]">
            Owner-only · Excluded from Realtime
          </span>
        </div>

        <textarea
          rows={4}
          maxLength={20000}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setStatus(null);
          }}
          placeholder="Personal reflections, referee follow-ups, essay angles..."
          className="w-full rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-2 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-xs"
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-[#34D399]">
          {error ? <span className="text-[#F87171]">{error}</span> : status}
        </span>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2C2C32] disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5 text-[#D47E52]" />
          {saving ? "Saving..." : "Save Private Note"}
        </button>
      </div>
    </div>
  );
}
