import { redirect } from "next/navigation";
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

  const [{ data: profile }, quota] = await Promise.all([
    auth.supabase
      .from("user_profiles")
      .select("display_name")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    fetchQuotaSnapshot(auth.supabase),
  ]);

  const displayName =
    profile?.display_name ?? auth.user.email?.split("@")[0] ?? "Member";

  return (
    <RealtimeProvider>
      <div className="min-h-screen bg-[#09090B] text-zinc-100">
        <AppNav
          displayName={displayName}
          email={auth.user.email ?? ""}
          quota={quota}
        />
        <div className="overflow-x-hidden pb-24 md:pb-0 md:pl-60">
          <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
        </div>
      </div>
    </RealtimeProvider>
  );
}
