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
import { LockInLogo } from "@/components/brand/LockInLogo";
import { QuotaMeter, type QuotaMeterData } from "@/components/settings/QuotaMeter";
import { useRealtimeStatus } from "@/components/ui/RealtimeProvider";
import { createClient } from "@/lib/supabase/client";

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

function getSectionLabel(pathname: string): string {
  if (pathname.startsWith("/my-applications")) return "My Applications";
  if (pathname.startsWith("/city-plans")) return "Shared City Plans";
  if (pathname.startsWith("/compare")) return "Comparison Matrix";
  if (pathname.startsWith("/universities/")) return "Discover · University Profile";
  if (pathname.startsWith("/discover")) return "Discover Universities";
  if (pathname.startsWith("/settings")) return "Settings & Documents Vault";
  return "Workspace";
}

export function AppNav({
  displayName,
  email,
  userSlot = 1,
  quota,
}: {
  displayName: string;
  email: string;
  userSlot?: 1 | 2;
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
    live: {
      dot: "bg-[#34D399]",
      text: "Realtime synced",
    },
    connecting: {
      dot: "bg-[#F59E0B]",
      text: "Connecting...",
    },
    offline: {
      dot: "bg-[#7A7A82]",
      text: "Offline cache",
    },
  }[realtime];

  const identityTint =
    userSlot === 2
      ? "border-[#7C90B8]/35 bg-[#7C90B8]/16 text-[#DCE5F5]"
      : "border-[#D47E52]/35 bg-[#D47E52]/16 text-[#F3CBB5]";

  const sectionLabel = getSectionLabel(pathname);

  return (
    <>
      {/* Desktop Fixed Left Navigation Rail */}
      <aside
        aria-label="Workspace navigation"
        className="hidden md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex md:w-60 md:flex-col md:border-r md:border-white/[0.06] md:bg-[#141417]"
      >
        <div className="border-b border-white/[0.06] p-4">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.06] bg-[#18181B] p-2.5">
            <Link
              href="/settings"
              className="flex min-w-0 items-center gap-2.5 rounded-xl pr-1 transition hover:opacity-90"
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tracking-tight ${identityTint}`}
              >
                {getInitials(displayName)}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-[#F5F2EB]">
                  {displayName}
                </span>
                <span className="block truncate text-[11px] text-[#7A7A82]">
                  {email}
                </span>
              </span>
            </Link>

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#A3A3A8] transition hover:bg-[#232327] hover:text-[#F5F2EB]"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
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
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-[42px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] transition ${
                  active
                    ? "bg-[#232327] font-semibold text-[#F5F2EB]"
                    : "font-medium text-[#A3A3A8] hover:bg-[#18181B] hover:text-[#F5F2EB]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition ${
                    active
                      ? "text-[#D47E52]"
                      : "text-[#7A7A82] group-hover:text-[#F5F2EB]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-white/[0.06] p-3.5">
          <div className="flex items-center justify-between gap-2 rounded-full border border-white/[0.06] bg-[#18181B] px-3.5 py-1.5 text-[11px] text-[#A3A3A8]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className={`h-2 w-2 shrink-0 rounded-full ${realtimePill.dot}`} />
              <span className="truncate">{realtimePill.text}</span>
            </span>
          </div>

          <QuotaMeter quota={quota ?? null} variant="sidebar" />
        </div>
      </aside>

      {/* Desktop Sticky Top Header Bar (LockInLogo prominent top-right) */}
      <header className="sticky top-0 z-30 hidden h-16 items-center border-b border-white/[0.06] bg-[#111113]/88 backdrop-blur-md md:flex md:pl-60">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-8">
          <div className="flex min-w-0 items-center gap-2.5 text-xs text-[#A3A3A8]">
            <span className={`h-2 w-2 shrink-0 rounded-full ${realtimePill.dot}`} />
            <span className="truncate font-medium text-[#F5F2EB]">{sectionLabel}</span>
          </div>

          <Link
            href="/my-applications"
            aria-label="LockIn home"
            className="inline-flex shrink-0 items-center rounded-full px-2 py-1 transition hover:opacity-90"
          >
            <LockInLogo variant="horizontal" size="sm" theme="dark" />
          </Link>
        </div>
      </header>

      {/* Mobile Sticky Top Header Bar (LockInLogo prominent top-center) */}
      <header className="sticky top-0 z-40 grid h-14 grid-cols-3 items-center border-b border-white/[0.06] bg-[#111113]/92 px-3 backdrop-blur-md md:hidden">
        <div className="flex items-center justify-start">
          <Link
            href="/settings"
            aria-label={`${displayName} profile and settings`}
            className="relative flex h-11 w-11 items-center justify-center rounded-full"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-semibold ${identityTint}`}
            >
              {getInitials(displayName)}
            </span>
            <span
              title={realtimePill.text}
              className={`absolute right-1.5 bottom-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#111113] ${realtimePill.dot}`}
            />
          </Link>
        </div>

        <div className="flex items-center justify-center">
          <Link
            href="/my-applications"
            aria-label="LockIn home"
            className="inline-flex items-center py-1"
          >
            <LockInLogo variant="horizontal" size={24} theme="dark" />
          </Link>
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#A3A3A8] transition hover:bg-[#232327] hover:text-[#F5F2EB]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Sticky 5-Tab Bottom Bar (>=44px tap targets) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/[0.06] bg-[#111113]/95 px-1 pt-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] backdrop-blur-lg md:hidden"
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
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-1.5 text-[11px] transition ${
                active
                  ? "font-semibold text-[#F5F2EB]"
                  : "font-medium text-[#7A7A82] hover:text-[#A3A3A8]"
              }`}
            >
              <Icon
                className={`h-[18px] w-[18px] ${
                  active ? "text-[#D47E52]" : "text-[#7A7A82]"
                }`}
              />
              <span className="max-w-full truncate">{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
