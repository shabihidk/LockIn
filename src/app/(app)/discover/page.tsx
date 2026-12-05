import { redirect } from "next/navigation";
import { searchUniversities } from "@/actions/universities";
import { DiscoverClient } from "@/components/discover/DiscoverClient";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function DiscoverPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [initialRes, countriesRes] = await Promise.all([
    searchUniversities({ limit: 36 }),
    auth.supabase.from("countries").select("id, name").order("name", { ascending: true }),
  ]);

  return (
    <DiscoverClient
      initialUniversities={initialRes.ok ? initialRes.data : []}
      countries={countriesRes.data ?? []}
    />
  );
}
