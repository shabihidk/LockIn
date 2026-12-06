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
      <div className="inline-flex rounded-full border border-white/[0.06] bg-[#141417] p-1">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-1.5 text-xs transition ${
            tab === "profile"
              ? "bg-[#D47E52] font-semibold text-[#111113]"
              : "font-medium text-[#A3A3A8] hover:text-[#F5F2EB]"
          }`}
        >
          <UserCircle2 className="h-4 w-4" />
          Profile
        </button>

        <button
          type="button"
          onClick={() => setTab("documents")}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-1.5 text-xs transition ${
            tab === "documents"
              ? "bg-[#D47E52] font-semibold text-[#111113]"
              : "font-medium text-[#A3A3A8] hover:text-[#F5F2EB]"
          }`}
        >
          <FileText className="h-4 w-4" />
          Documents
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums ${
              tab === "documents"
                ? "bg-[#111113]/15 text-[#111113]"
                : "bg-[#232327] text-[#A3A3A8]"
            }`}
          >
            {documentsCount}
          </span>
        </button>
      </div>

      {tab === "profile" ? profileTab : documentsTab}
    </div>
  );
}
