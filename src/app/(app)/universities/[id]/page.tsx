import { notFound, redirect } from "next/navigation";
import { UniversityDetailClient } from "@/components/university/UniversityDetailClient";
import { buildFxRateMap } from "@/lib/fx/convert";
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
    { data: countryGuide },
    { data: cityGuide },
    { data: visaAssessments },
    { data: fxRows },
    { data: allCountries },
    { data: allowedUsers },
  ] = await Promise.all([
    auth.supabase
      .from("countries")
      .select("name")
      .eq("id", university.country_id)
      .maybeSingle(),
    university.city_id
      ? auth.supabase
          .from("cities")
          .select("name, image_url, image_fetched_at")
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
    auth.supabase
      .from("country_relocation_guides")
      .select("*")
      .eq("country_id", university.country_id)
      .maybeSingle(),
    university.city_id
      ? auth.supabase
          .from("city_relocation_guides")
          .select("*")
          .eq("city_id", university.city_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    auth.supabase
      .from("country_visa_assessments")
      .select("*")
      .eq("country_id", university.country_id),
    auth.supabase.from("fx_rates").select("currency, rate_per_usd, as_of, source"),
    auth.supabase.from("countries").select("id, name"),
    auth.supabase.from("allowed_users").select("user_id, slot"),
  ]);

  const fxRates = buildFxRateMap(fxRows ?? []);
  const countryNamesById = Object.fromEntries(
    (allCountries ?? []).map((c) => [c.id, c.name])
  );
  const slotByUserId: Record<string, 1 | 2> = {};
  for (const row of allowedUsers ?? []) {
    if (row.slot === 1 || row.slot === 2) {
      slotByUserId[row.user_id] = row.slot;
    }
  }

  return (
    <UniversityDetailClient
      university={university}
      countryName={country?.name ?? null}
      cityName={city?.name ?? null}
      cityImageUrl={city?.image_url ?? null}
      cityImageFetchedAt={city?.image_fetched_at ?? null}
      programs={programs ?? []}
      shortlistItemId={shortlist?.id ?? null}
      profiles={profiles ?? []}
      assessments={assessments ?? []}
      countryGuide={countryGuide ?? null}
      cityGuide={cityGuide ?? null}
      visaAssessments={visaAssessments ?? []}
      fxRates={fxRates}
      countryNamesById={countryNamesById}
      currentUserId={auth.user.id}
      slotByUserId={slotByUserId}
    />
  );
}
