import { redirect } from "next/navigation";
import {
  ComparisonMatrixTable,
  type CompareMatrixEntry,
} from "@/components/compare/ComparisonMatrixTable";
import type { Database } from "@/lib/db/types";
import { buildFxRateMap } from "@/lib/fx/convert";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function ComparePage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [
    { data: plans },
    { data: shortlistItems },
    { data: profiles },
    { data: applications },
    { data: fxRows },
    { data: allowedUsers },
  ] = await Promise.all([
    auth.supabase
      .from("city_plans")
      .select("*")
      .order("priority_rank", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("shortlist_items")
      .select("*")
      .order("priority_rank", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("user_profiles")
      .select("*")
      .order("display_name", { ascending: true }),
    auth.supabase.from("user_applications").select("*"),
    auth.supabase
      .from("fx_rates")
      .select("currency, rate_per_usd, as_of, source"),
    auth.supabase.from("allowed_users").select("user_id, slot"),
  ]);

  const profileRows = profiles ?? [];
  const callerProfile = profileRows.find((p) => p.user_id === auth.user.id);
  const referenceCurrency = callerProfile?.reference_currency ?? "USD";
  const fxRates = buildFxRateMap(fxRows ?? []);
  const slotByUserId: Record<string, 1 | 2> = {};
  for (const row of allowedUsers ?? []) {
    if (row.slot === 1 || row.slot === 2) {
      slotByUserId[row.user_id] = row.slot;
    }
  }

  if (!plans || plans.length === 0 || !shortlistItems || shortlistItems.length === 0) {
    return (
      <ComparisonMatrixTable
        entries={[]}
        profiles={profileRows}
        currentUserId={auth.user.id}
        referenceCurrency={referenceCurrency}
        fxRates={fxRates}
        slotByUserId={slotByUserId}
      />
    );
  }

  const countryIds = Array.from(new Set(plans.map((p) => p.country_id)));
  const cityIds = Array.from(new Set(plans.map((p) => p.city_id)));
  const uniIds = Array.from(new Set(shortlistItems.map((s) => s.university_id)));

  const [
    { data: countries },
    { data: cities },
    { data: universities },
    { data: programs },
    { data: assessments },
    { data: countryGuides },
    { data: cityGuides },
    { data: visaAssessments },
  ] = await Promise.all([
    auth.supabase.from("countries").select("id, name").in("id", countryIds),
    auth.supabase.from("cities").select("id, name, image_url").in("id", cityIds),
    auth.supabase.from("universities").select("*").in("id", uniIds),
    auth.supabase.from("university_programs").select("id, name").in("university_id", uniIds),
    auth.supabase
      .from("university_profile_assessments")
      .select("*")
      .in("university_id", uniIds),
    auth.supabase
      .from("country_relocation_guides")
      .select("*")
      .in("country_id", countryIds),
    auth.supabase
      .from("city_relocation_guides")
      .select("*")
      .in("city_id", cityIds),
    auth.supabase
      .from("country_visa_assessments")
      .select("*")
      .in("country_id", countryIds),
  ]);

  const planById = new Map(plans.map((p) => [p.id, p]));
  const countryById = new Map((countries ?? []).map((c) => [c.id, c.name]));
  const cityById = new Map(
    (cities ?? []).map((c) => [c.id, { name: c.name, image_url: c.image_url }])
  );
  const uniById = new Map((universities ?? []).map((u) => [u.id, u]));
  const programNamesById = Object.fromEntries(
    (programs ?? []).map((p) => [p.id, p.name])
  );
  const countryGuideById = new Map(
    (countryGuides ?? []).map((g) => [g.country_id, g])
  );
  const cityGuideById = new Map((cityGuides ?? []).map((g) => [g.city_id, g]));

  const tracksByShortlist = new Map<
    string,
    Record<string, Database["public"]["Tables"]["user_applications"]["Row"]>
  >();
  for (const app of applications ?? []) {
    const map = tracksByShortlist.get(app.shortlist_item_id) ?? {};
    map[app.user_id] = app;
    tracksByShortlist.set(app.shortlist_item_id, map);
  }

  const assessmentsByUni = new Map<
    string,
    Record<
      string,
      Database["public"]["Tables"]["university_profile_assessments"]["Row"]
    >
  >();
  for (const a of assessments ?? []) {
    const map = assessmentsByUni.get(a.university_id) ?? {};
    map[a.user_id] = a;
    assessmentsByUni.set(a.university_id, map);
  }

  const visasByCountry = new Map<
    string,
    Record<
      string,
      Database["public"]["Tables"]["country_visa_assessments"]["Row"]
    >
  >();
  for (const v of visaAssessments ?? []) {
    const map = visasByCountry.get(v.country_id) ?? {};
    map[v.user_id] = v;
    visasByCountry.set(v.country_id, map);
  }

  const entries: CompareMatrixEntry[] = [];
  for (const sl of shortlistItems) {
    const plan = planById.get(sl.city_plan_id);
    const uni = uniById.get(sl.university_id);
    if (!plan || !uni) continue;

    const cityInfo = cityById.get(plan.city_id);

    entries.push({
      shortlistItem: sl,
      cityPlan: plan,
      university: uni,
      countryName: countryById.get(plan.country_id) ?? plan.country_id,
      cityName: cityInfo?.name ?? "Unknown City",
      cityImageUrl: cityInfo?.image_url ?? null,
      tracksByUserId: tracksByShortlist.get(sl.id) ?? {},
      programNamesById,
      assessmentsByUserId: assessmentsByUni.get(uni.id) ?? {},
      countryGuide: countryGuideById.get(plan.country_id) ?? null,
      cityGuide: cityGuideById.get(plan.city_id) ?? null,
      visasByUserId: visasByCountry.get(plan.country_id) ?? {},
    });
  }

  return (
    <ComparisonMatrixTable
      entries={entries}
      profiles={profileRows}
      currentUserId={auth.user.id}
      referenceCurrency={referenceCurrency}
      fxRates={fxRates}
      slotByUserId={slotByUserId}
    />
  );
}
