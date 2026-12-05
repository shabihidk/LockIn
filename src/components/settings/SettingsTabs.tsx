"use client";

import { useState } from "react";
import { FileText, UserCircle2 } from "lucide-react";

export function SettingsTabs({
  profileTab,
  documentsTab,
  documentsCount,
}: {
  profileTab: React.ReactNode;
  documentsTab: React.ReactNode;
  documentsCount: number;
}) {
  const [tab, setTab] = useState<"profile" | "documents">("profile");

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-xl border border-white/10 bg-[#111114] p-1">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition ${
            tab === "profile"
              ? "bg-white/[0.1] text-zinc-100 shadow-2xs"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <UserCircle2 className="h-4 w-4" />
          Profile
        </button>

        <button
          type="button"
          onClick={() => setTab("documents")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition ${
            tab === "documents"
              ? "bg-white/[0.1] text-zinc-100 shadow-2xs"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <FileText className="h-4 w-4" />
          Documents
          <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-300">
            {documentsCount}
          </span>
        </button>
      </div>

      {tab === "profile" ? profileTab : documentsTab}
    </div>
  );
}
