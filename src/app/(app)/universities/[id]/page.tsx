import { notFound, redirect } from "next/navigation";
import { UniversityDetailClient } from "@/components/university/UniversityDetailClient";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function UniversityDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const { id } = await params;

  const { data: university, error } = await auth.supabase
    .from("universities")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !university) {
    notFound();
  }

  const [
    { data: country },
    { data: city },
    { data: programs },
    { data: shortlist },
    { data: profiles },
    { data: assessments },
  ] = await Promise.all([
    auth.supabase
      .from("countries")
      .select("name")
      .eq("id", university.country_id)
      .maybeSingle(),
    university.city_id
      ? auth.supabase
          .from("cities")
          .select("name")
          .eq("id", university.city_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    auth.supabase
      .from("university_programs")
      .select("*")
      .eq("university_id", university.id)
      .order("name", { ascending: true }),
    auth.supabase
      .from("shortlist_items")
      .select("id")
      .eq("university_id", university.id)
      .maybeSingle(),
    auth.supabase
      .from("user_profiles")
      .select("*")
      .order("display_name", { ascending: true }),
    auth.supabase
      .from("university_profile_assessments")
      .select("*")
      .eq("university_id", university.id),
  ]);

  return (
    <UniversityDetailClient
      university={university}
      countryName={country?.name ?? null}
      cityName={city?.name ?? null}
      programs={programs ?? []}
      shortlistItemId={shortlist?.id ?? null}
      profiles={profiles ?? []}
      assessments={assessments ?? []}
      currentUserId={auth.user.id}
    />
  );
}
