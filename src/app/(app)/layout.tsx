import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav/AppNav";
import { RealtimeProvider } from "@/components/ui/RealtimeProvider";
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

  const { data: profile } = await auth.supabase
    .from("user_profiles")
    .select("display_name")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  const displayName =
    profile?.display_name ?? auth.user.email?.split("@")[0] ?? "Member";

  return (
    <RealtimeProvider>
      <div className="min-h-screen bg-slate-50">
        <AppNav displayName={displayName} />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </RealtimeProvider>
  );
}
