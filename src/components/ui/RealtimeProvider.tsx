"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type RealtimeState = "connecting" | "live" | "offline";

const RealtimeContext = createContext<RealtimeState>("connecting");

export function useRealtimeStatus(): RealtimeState {
  return useContext(RealtimeContext);
}

/**
 * Subscribes ONLY to collaborative tables (city_plans, shortlist_items,
 * user_applications, application_checklists). Never subscribes to application_private_notes.
 */
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [status, setStatus] = useState<RealtimeState>("connecting");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = createClient();

    const triggerRefresh = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        router.refresh();
      }, 200);
    };

    const channel = supabase
      .channel("lockin-shared-board")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "city_plans" },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shortlist_items" },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_applications" },
        triggerRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "application_checklists" },
        triggerRefresh
      )
      .subscribe((state) => {
        if (state === "SUBSCRIBED") setStatus("live");
        else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
          setStatus("offline");
        }
      });

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  return (
    <RealtimeContext.Provider value={status}>{children}</RealtimeContext.Provider>
  );
}
