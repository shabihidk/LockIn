import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/settings/ProfileForm";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [{ data: profiles }, { data: countries }] = await Promise.all([
    auth.supabase.from("user_profiles").select("*"),
    auth.supabase.from("countries").select("id, name").order("name", { ascending: true }),
  ]);

  const myProfile = profiles?.find((p) => p.user_id === auth.user.id) ?? null;
  const partnerProfile = profiles?.find((p) => p.user_id !== auth.user.id) ?? null;
  const defaultName = auth.user.email?.split("@")[0] ?? "Member";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Profile &amp; Settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your profile is stored dynamically in Postgres and never hardcoded. Partner can view your academic &amp; budget targets, but only you can edit them.
        </p>
      </div>

      {(!countries || countries.length === 0) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          No countries seeded yet. Run <code className="font-mono text-xs">npm run seed:universities</code> after downloading snapshots to populate the country &amp; university directory.
        </div>
      )}

      <ProfileForm
        initialProfile={myProfile}
        defaultDisplayName={defaultName}
        countries={countries ?? []}
      />

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Partner Profile (Read-Only)</h2>
          {partnerProfile && (
            <span className="text-xs text-slate-400">
              Profile v{partnerProfile.profile_version}
            </span>
          )}
        </div>
        {!partnerProfile ? (
          <p className="text-sm text-slate-500">
            Your partner has not saved their profile yet.
          </p>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-slate-500">Name</dt>
              <dd className="font-medium text-slate-900">{partnerProfile.display_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Passport / Residence</dt>
              <dd className="text-slate-800">
                <EmptyNull value={partnerProfile.passport_country_id} /> /{" "}
                <EmptyNull value={partnerProfile.residence_country_id} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Target Degree &amp; Fields</dt>
              <dd className="text-slate-800">
                <EmptyNull value={partnerProfile.target_degree_level} />{" "}
                {partnerProfile.target_fields.length > 0
                  ? `(${partnerProfile.target_fields.join(", ")})`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">GPA</dt>
              <dd className="text-slate-800">
                <EmptyNull
                  value={
                    partnerProfile.gpa != null
                      ? `${partnerProfile.gpa}${partnerProfile.gpa_scale_max != null ? ` / ${partnerProfile.gpa_scale_max}` : ""}`
                      : null
                  }
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">English Score</dt>
              <dd className="text-slate-800">
                <EmptyNull
                  value={
                    partnerProfile.english_test_type
                      ? `${partnerProfile.english_test_type}: ${partnerProfile.english_overall_score ?? "—"}`
                      : null
                  }
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Max Tuition / Reference Currency</dt>
              <dd className="text-slate-800">
                <EmptyNull
                  value={
                    partnerProfile.max_annual_tuition != null
                      ? `${partnerProfile.max_annual_tuition} ${partnerProfile.budget_currency ?? partnerProfile.reference_currency}`
                      : null
                  }
                />
              </dd>
            </div>
          </dl>
        )}
      </section>
    </div>
  );
}
