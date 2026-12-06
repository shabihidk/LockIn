"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckSquare,
  Compass,
  LogOut,
  MapPinned,
  Scale,
  Settings,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { QuotaMeter, type QuotaMeterData } from "@/components/settings/QuotaMeter";
import { useRealtimeStatus } from "@/components/ui/RealtimeProvider";

const NAV_ITEMS = [
  { href: "/my-applications", label: "My Applications", mobileLabel: "Apps", icon: CheckSquare },
  { href: "/city-plans", label: "Shared City Plans", mobileLabel: "Plans", icon: MapPinned },
  { href: "/compare", label: "Compare", mobileLabel: "Compare", icon: Scale },
  { href: "/discover", label: "Discover", mobileLabel: "Discover", icon: Compass },
  { href: "/settings", label: "Settings & Vault", mobileLabel: "Settings", icon: Settings },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "LI";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function AppNav({
  displayName,
  email,
  quota,
}: {
  displayName: string;
  email: string;
  quota?: QuotaMeterData | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const realtime = useRealtimeStatus();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const realtimePill = {
    live: { dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]", text: "Realtime Connected" },
    connecting: { dot: "bg-amber-400", text: "Connecting..." },
    offline: { dot: "bg-zinc-500", text: "Offline Mode" },
  }[realtime];

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside
        aria-label="Workspace navigation"
        className="hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-60 md:flex-col md:border-r md:border-white/10 md:bg-[#09090B]"
      >
        <div className="flex items-center gap-3 px-5 py-5">
          <Link href="/my-applications" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-xs font-bold tracking-tight text-indigo-300">
              LI
            </span>
            <div>
              <span className="block text-sm font-semibold tracking-tight text-zinc-100">
                LockIn
              </span>
              <span className="block text-[11px] text-zinc-500">University &amp; Relocation</span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`) ||
              (item.href === "/discover" && pathname.startsWith("/universities/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`group relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  active
                    ? "border border-white/10 bg-white/[0.06] text-zinc-100 shadow-2xs"
                    : "border border-transparent text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-r bg-indigo-400" />
                )}
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-indigo-400" : "text-zinc-500 group-hover:text-zinc-300"
                  }`}
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-white/10 p-4">
          <QuotaMeter quota={quota ?? null} variant="sidebar" />
          <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3 py-1.5 text-[11px] text-zinc-400">
            <span className={`h-2 w-2 shrink-0 rounded-full ${realtimePill.dot}`} />
            <span className="truncate">{realtimePill.text}</span>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#111114] p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-zinc-950 text-xs font-semibold text-zinc-200">
                {getInitials(displayName)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-zinc-100">{displayName}</p>
                <p className="truncate text-[11px] text-zinc-500">{email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-[#09090B]/90 px-4 py-3 backdrop-blur-md md:hidden">
        <Link href="/my-applications" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-xs font-bold text-indigo-300">
            LI
          </span>
          <span className="text-sm font-semibold text-zinc-100">LockIn</span>
        </Link>

        <div className="flex items-center gap-2.5">
          <span
            className={`h-2 w-2 rounded-full ${realtimePill.dot}`}
            title={realtimePill.text}
          />
          <span className="text-xs font-medium text-zinc-300">{displayName}</span>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="rounded-lg border border-white/10 p-1.5 text-zinc-400 hover:text-zinc-200"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#09090B]/95 px-1 py-1.5 backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            pathname.startsWith(`${item.href}/`) ||
            (item.href === "/discover" && pathname.startsWith("/universities/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-medium ${
                active ? "text-indigo-300" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
