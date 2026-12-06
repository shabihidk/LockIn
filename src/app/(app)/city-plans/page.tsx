import { redirect } from "next/navigation";
import { CityPlansBoard } from "@/components/board/CityPlansBoard";
import type {
  CityPlanGroup,
  CityPlanShortlistEntry,
} from "@/components/board/CityPlanCard";
import type { Database } from "@/lib/db/types";
import { buildFxRateMap } from "@/lib/fx/convert";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function CityPlansPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [
    { data: plans },
    { data: shortlistItems },
    { data: profiles },
    { data: allowedUsers },
    { data: applications },
    { data: checklists },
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
    auth.supabase.from("allowed_users").select("user_id, slot"),
    auth.supabase.from("user_applications").select("*"),
    auth.supabase
      .from("application_checklists")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const profileRows = profiles ?? [];
  const myProfile = profileRows.find((p) => p.user_id === auth.user.id);
  const partnerProfile = profileRows.find((p) => p.user_id !== auth.user.id);
  const myDisplayName = myProfile?.display_name ?? auth.user.email?.split("@")[0] ?? "You";
  const partnerDisplayName = partnerProfile?.display_name ?? "Partner";

  const slotByUserId = new Map((allowedUsers ?? []).map((u) => [u.user_id, u.slot]));
  const mySlot: 1 | 2 = slotByUserId.get(auth.user.id) === 2 ? 2 : 1;
  const partnerSlot: 1 | 2 = mySlot === 1 ? 2 : 1;

  if (!plans || plans.length === 0) {
    return (
      <CityPlansBoard
        groups={[]}
        profiles={profileRows}
        currentUserId={auth.user.id}
        fxRates={{}}
        countryNamesById={{}}
        myDisplayName={myDisplayName}
        partnerDisplayName={partnerDisplayName}
        mySlot={mySlot}
        partnerSlot={partnerSlot}
      />
    );
  }

  const countryIds = Array.from(new Set(plans.map((p) => p.country_id)));
  const cityIds = Array.from(new Set(plans.map((p) => p.city_id)));
  const uniIds = Array.from(new Set((shortlistItems ?? []).map((s) => s.university_id)));

  const [
    { data: allCountries },
    { data: cities },
    { data: universities },
    { data: programs },
    { data: assessments },
    { data: countryGuides },
    { data: cityGuides },
    { data: visaAssessments },
    { data: fxRows },
  ] = await Promise.all([
    auth.supabase.from("countries").select("id, name"),
    auth.supabase.from("cities").select("id, name, image_url").in("id", cityIds),
    uniIds.length > 0
      ? auth.supabase.from("universities").select("*").in("id", uniIds)
      : Promise.resolve({
          data: [] as Database["public"]["Tables"]["universities"]["Row"][],
        }),
    uniIds.length > 0
      ? auth.supabase
          .from("university_programs")
          .select("*")
          .in("university_id", uniIds)
          .order("name", { ascending: true })
      : Promise.resolve({
          data: [] as Database["public"]["Tables"]["university_programs"]["Row"][],
        }),
    uniIds.length > 0
      ? auth.supabase
          .from("university_profile_assessments")
          .select("university_id, user_id, tuition_annual_amount, tuition_currency")
          .in("university_id", uniIds)
      : Promise.resolve({
          data: [] as Array<{
            university_id: string;
            user_id: string;
            tuition_annual_amount: number | null;
            tuition_currency: string | null;
          }>,
        }),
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
    auth.supabase.from("fx_rates").select("currency, rate_per_usd, as_of, source"),
  ]);

  const countryById = new Map((allCountries ?? []).map((c) => [c.id, c.name]));
  const countryNamesById = Object.fromEntries(
    (allCountries ?? []).map((c) => [c.id, c.name])
  );
  const cityById = new Map((cities ?? []).map((c) => [c.id, c]));
  const uniById = new Map((universities ?? []).map((u) => [u.id, u]));
  const countryGuideById = new Map((countryGuides ?? []).map((g) => [g.country_id, g]));
  const cityGuideById = new Map((cityGuides ?? []).map((g) => [g.city_id, g]));
  const fxRates = buildFxRateMap(fxRows ?? []);

  const tuitionByUniUser = new Map<
    string,
    { amount: number | null; currency: string | null }
  >();
  for (const a of assessments ?? []) {
    tuitionByUniUser.set(`${a.university_id}:${a.user_id}`, {
      amount: a.tuition_annual_amount,
      currency: a.tuition_currency,
    });
  }

  const visasByCountry = new Map<
    string,
    Database["public"]["Tables"]["country_visa_assessments"]["Row"][]
  >();
  for (const v of visaAssessments ?? []) {
    const list = visasByCountry.get(v.country_id) ?? [];
    list.push(v);
    visasByCountry.set(v.country_id, list);
  }

  const programsByUni = new Map<
    string,
    Database["public"]["Tables"]["university_programs"]["Row"][]
  >();
  for (const p of programs ?? []) {
    const list = programsByUni.get(p.university_id) ?? [];
    list.push(p);
    programsByUni.set(p.university_id, list);
  }

  const checklistsByApp: Record<
    string,
    Database["public"]["Tables"]["application_checklists"]["Row"][]
  > = {};
  for (const c of checklists ?? []) {
    if (!checklistsByApp[c.application_id]) checklistsByApp[c.application_id] = [];
    checklistsByApp[c.application_id].push(c);
  }

  const appsByShortlist = new Map<
    string,
    Database["public"]["Tables"]["user_applications"]["Row"][]
  >();
  for (const app of applications ?? []) {
    const list = appsByShortlist.get(app.shortlist_item_id) ?? [];
    list.push(app);
    appsByShortlist.set(app.shortlist_item_id, list);
  }

  const itemsByPlan = new Map<string, CityPlanShortlistEntry[]>();
  for (const sl of shortlistItems ?? []) {
    const uni = uniById.get(sl.university_id);
    if (!uni) continue;
    const tracks = appsByShortlist.get(sl.id) ?? [];
    const myTrack = tracks.find((t) => t.user_id === auth.user.id) ?? null;
    const partnerTrack = tracks.find((t) => t.user_id !== auth.user.id) ?? null;
    const entryChecklists: Record<
      string,
      Database["public"]["Tables"]["application_checklists"]["Row"][]
    > = {};
    if (myTrack) entryChecklists[myTrack.id] = checklistsByApp[myTrack.id] ?? [];
    if (partnerTrack) {
      entryChecklists[partnerTrack.id] = checklistsByApp[partnerTrack.id] ?? [];
    }

    const myTuition = tuitionByUniUser.get(`${uni.id}:${auth.user.id}`) ?? null;
    const partnerTuition = partnerProfile
      ? (tuitionByUniUser.get(`${uni.id}:${partnerProfile.user_id}`) ?? null)
      : null;

    const list = itemsByPlan.get(sl.city_plan_id) ?? [];
    list.push({
      shortlistItem: sl,
      university: uni,
      programs: programsByUni.get(uni.id) ?? [],
      myTrack,
      partnerTrack,
      myTuition,
      partnerTuition,
      checklistsByAppId: entryChecklists,
    });
    itemsByPlan.set(sl.city_plan_id, list);
  }

  const groups: CityPlanGroup[] = plans
    .map((plan) => {
      const cityRow = cityById.get(plan.city_id);
      return {
        plan,
        countryName: countryById.get(plan.country_id) ?? plan.country_id,
        cityName: cityRow?.name ?? "Unknown City",
        cityImageUrl: cityRow?.image_url ?? null,
        countryGuide: countryGuideById.get(plan.country_id) ?? null,
        cityGuide: cityGuideById.get(plan.city_id) ?? null,
        visaAssessments: visasByCountry.get(plan.country_id) ?? [],
        items: itemsByPlan.get(plan.id) ?? [],
      };
    })
    .sort((a, b) => {
      const rankA = a.plan.priority_rank ?? Number.MAX_SAFE_INTEGER;
      const rankB = b.plan.priority_rank ?? Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return (
        a.countryName.localeCompare(b.countryName) ||
        a.cityName.localeCompare(b.cityName)
      );
    });

  return (
    <CityPlansBoard
      groups={groups}
      profiles={profileRows}
      currentUserId={auth.user.id}
      fxRates={fxRates}
      countryNamesById={countryNamesById}
      myDisplayName={myDisplayName}
      partnerDisplayName={partnerDisplayName}
      mySlot={mySlot}
      partnerSlot={partnerSlot}
    />
  );
}
