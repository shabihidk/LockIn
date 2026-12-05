import { redirect } from "next/navigation";
import {
  CityPlansBoard,
} from "@/components/board/CityPlansBoard";
import type {
  CityPlanGroup,
  CityPlanShortlistEntry,
} from "@/components/board/CityPlanCard";
import type { Database } from "@/lib/db/types";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function CityPlansPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [
    { data: plans },
    { data: shortlistItems },
    { data: profiles },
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
    auth.supabase.from("user_profiles").select("user_id, display_name"),
    auth.supabase.from("user_applications").select("*"),
    auth.supabase
      .from("application_checklists")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
  ]);

  const myProfile = profiles?.find((p) => p.user_id === auth.user.id);
  const partnerProfile = profiles?.find((p) => p.user_id !== auth.user.id);
  const myDisplayName = myProfile?.display_name ?? auth.user.email?.split("@")[0] ?? "You";
  const partnerDisplayName = partnerProfile?.display_name ?? "Partner";

  if (!plans || plans.length === 0) {
    return (
      <CityPlansBoard
        groups={[]}
        myDisplayName={myDisplayName}
        partnerDisplayName={partnerDisplayName}
      />
    );
  }

  const countryIds = Array.from(new Set(plans.map((p) => p.country_id)));
  const cityIds = Array.from(new Set(plans.map((p) => p.city_id)));
  const uniIds = Array.from(new Set((shortlistItems ?? []).map((s) => s.university_id)));

  const [{ data: countries }, { data: cities }, { data: universities }, { data: programs }] =
    await Promise.all([
      auth.supabase.from("countries").select("id, name").in("id", countryIds),
      auth.supabase.from("cities").select("id, name").in("id", cityIds),
      uniIds.length > 0
        ? auth.supabase.from("universities").select("*").in("id", uniIds)
        : Promise.resolve({ data: [] as Database["public"]["Tables"]["universities"]["Row"][] }),
      uniIds.length > 0
        ? auth.supabase
            .from("university_programs")
            .select("*")
            .in("university_id", uniIds)
            .order("name", { ascending: true })
        : Promise.resolve({
            data: [] as Database["public"]["Tables"]["university_programs"]["Row"][],
          }),
    ]);

  const countryById = new Map((countries ?? []).map((c) => [c.id, c.name]));
  const cityById = new Map((cities ?? []).map((c) => [c.id, c.name]));
  const uniById = new Map((universities ?? []).map((u) => [u.id, u]));

  const programsByUni = new Map<string, Database["public"]["Tables"]["university_programs"]["Row"][]>();
  for (const p of programs ?? []) {
    const list = programsByUni.get(p.university_id) ?? [];
    list.push(p);
    programsByUni.set(p.university_id, list);
  }

  const checklistsByApp: Record<string, Database["public"]["Tables"]["application_checklists"]["Row"][]> = {};
  for (const c of checklists ?? []) {
    if (!checklistsByApp[c.application_id]) checklistsByApp[c.application_id] = [];
    checklistsByApp[c.application_id].push(c);
  }

  const appsByShortlist = new Map<string, Database["public"]["Tables"]["user_applications"]["Row"][]>();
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
    const entryChecklists: Record<string, Database["public"]["Tables"]["application_checklists"]["Row"][]> = {};
    if (myTrack) entryChecklists[myTrack.id] = checklistsByApp[myTrack.id] ?? [];
    if (partnerTrack) entryChecklists[partnerTrack.id] = checklistsByApp[partnerTrack.id] ?? [];

    const list = itemsByPlan.get(sl.city_plan_id) ?? [];
    list.push({
      shortlistItem: sl,
      university: uni,
      programs: programsByUni.get(uni.id) ?? [],
      myTrack,
      partnerTrack,
      checklistsByAppId: entryChecklists,
    });
    itemsByPlan.set(sl.city_plan_id, list);
  }

  const groups: CityPlanGroup[] = plans
    .map((plan) => ({
      plan,
      countryName: countryById.get(plan.country_id) ?? plan.country_id,
      cityName: cityById.get(plan.city_id) ?? "Unknown City",
      items: itemsByPlan.get(plan.id) ?? [],
    }))
    .sort((a, b) => a.countryName.localeCompare(b.countryName) || a.cityName.localeCompare(b.cityName));

  return (
    <CityPlansBoard
      groups={groups}
      myDisplayName={myDisplayName}
      partnerDisplayName={partnerDisplayName}
    />
  );
}
