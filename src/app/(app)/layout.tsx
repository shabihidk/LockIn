import { redirect } from "next/navigation";
import { SplashIntro } from "@/components/brand/SplashIntro";
import { AppNav } from "@/components/nav/AppNav";
import { RealtimeProvider } from "@/components/ui/RealtimeProvider";
import { fetchQuotaSnapshot } from "@/lib/ai/runner";
import { requireAllowedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    redirect(auth.code === "FORBIDDEN" ? "/login?error=unauthorized" : "/login");
  }

  const [{ data: profile }, { data: slotRow }, quota] = await Promise.all([
    auth.supabase
      .from("user_profiles")
      .select("display_name")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    auth.supabase
      .from("allowed_users")
      .select("slot")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    fetchQuotaSnapshot(auth.supabase),
  ]);

  const displayName =
    profile?.display_name ?? auth.user.email?.split("@")[0] ?? "Member";
  const userSlot: 1 | 2 = slotRow?.slot === 2 ? 2 : 1;

  return (
    <RealtimeProvider>
      <SplashIntro />
      <div className="min-h-screen bg-[#111113] text-[#F5F2EB]">
        <AppNav
          displayName={displayName}
          email={auth.user.email ?? ""}
          userSlot={userSlot}
          quota={quota}
        />
        <div className="overflow-x-hidden pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-12 md:pl-60">
          <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-7">
            {children}
          </main>
        </div>
      </div>
    </RealtimeProvider>
  );
}
