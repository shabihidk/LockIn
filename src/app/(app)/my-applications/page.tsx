import { redirect } from "next/navigation";
import {
  MyApplicationsList,
  type EnrichedActiveApplication,
} from "@/components/board/MyApplicationsList";
import type { Database } from "@/lib/db/types";
import { filterActiveApplications } from "@/lib/domain/applications";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function MyApplicationsPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [{ data: activeViewRows }, { count: notApplyingCount }] = await Promise.all([
    auth.supabase
      .from("my_active_applications")
      .select("*")
      .order("deadline", { ascending: true, nullsFirst: false }),
    auth.supabase
      .from("user_applications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.user.id)
      .eq("status", "not_applying"),
  ]);

  const activeTracks = filterActiveApplications(activeViewRows ?? []);
  if (activeTracks.length === 0) {
    return (
      <MyApplicationsList
        items={[]}
        notApplyingCount={notApplyingCount ?? 0}
      />
    );
  }

  const appIds = activeTracks.map((t) => t.id);
  const uniIds = Array.from(new Set(activeTracks.map((t) => t.university_id)));
  const countryIds = Array.from(new Set(activeTracks.map((t) => t.country_id)));
  const cityIds = Array.from(new Set(activeTracks.map((t) => t.city_id)));

  const [
    { data: checklists },
    { data: privateNotes },
    { data: programs },
    { data: universities },
    { data: countries },
    { data: cities },
  ] = await Promise.all([
    auth.supabase
      .from("application_checklists")
      .select("*")
      .in("application_id", appIds)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    auth.supabase
      .from("application_private_notes")
      .select("*")
      .in("application_id", appIds),
    auth.supabase
      .from("university_programs")
      .select("*")
      .in("university_id", uniIds)
      .order("name", { ascending: true }),
    auth.supabase
      .from("universities")
      .select("id, image_url")
      .in("id", uniIds),
    auth.supabase.from("countries").select("id, name").in("id", countryIds),
    auth.supabase.from("cities").select("id, name, image_url").in("id", cityIds),
  ]);

  const uniImageById = new Map((universities ?? []).map((u) => [u.id, u.image_url]));
  const countryById = new Map((countries ?? []).map((c) => [c.id, c.name]));
  const cityById = new Map((cities ?? []).map((c) => [c.id, c]));
  const programsByUni = new Map<
    string,
    Database["public"]["Tables"]["university_programs"]["Row"][]
  >();
  for (const p of programs ?? []) {
    const list = programsByUni.get(p.university_id) ?? [];
    list.push(p);
    programsByUni.set(p.university_id, list);
  }
  const checklistsByApp = new Map<
    string,
    Database["public"]["Tables"]["application_checklists"]["Row"][]
  >();
  for (const item of checklists ?? []) {
    const list = checklistsByApp.get(item.application_id) ?? [];
    list.push(item);
    checklistsByApp.set(item.application_id, list);
  }
  const noteByApp = new Map((privateNotes ?? []).map((n) => [n.application_id, n.body]));

  const enriched: EnrichedActiveApplication[] = activeTracks.map((track) => {
    const uniPrograms = programsByUni.get(track.university_id) ?? [];
    const selectedProgram = uniPrograms.find((p) => p.id === track.program_id);
    const cityRow = cityById.get(track.city_id);
    return {
      track,
      universityImageUrl: uniImageById.get(track.university_id) ?? null,
      cityImageUrl: cityRow?.image_url ?? null,
      countryName: countryById.get(track.country_id) ?? null,
      cityName: cityRow?.name ?? null,
      selectedProgramName: selectedProgram?.name ?? null,
      programs: uniPrograms,
      checklists: checklistsByApp.get(track.id) ?? [],
      privateNoteBody: noteByApp.get(track.id) ?? "",
    };
  });

  return (
    <MyApplicationsList
      items={enriched}
      notApplyingCount={notApplyingCount ?? 0}
    />
  );
}
