import { redirect } from "next/navigation";
import { DocumentsVault } from "@/components/settings/DocumentsVault";
import { ProfileForm } from "@/components/settings/ProfileForm";
import { QuotaMeter } from "@/components/settings/QuotaMeter";
import { SettingsTabs } from "@/components/settings/SettingsTabs";
import { EmptyNull } from "@/components/ui/EmptyNull";
import { fetchQuotaSnapshot } from "@/lib/ai/runner";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const auth = await requireAllowedUser();
  if (!auth.ok) redirect("/login");

  const [{ data: profiles }, { data: countries }, { data: docs }, quota] =
    await Promise.all([
      auth.supabase.from("user_profiles").select("*"),
      auth.supabase.from("countries").select("id, name").order("name", { ascending: true }),
      auth.supabase
        .from("user_documents")
        .select("*")
        .order("created_at", { ascending: false }),
      fetchQuotaSnapshot(auth.supabase),
    ]);

  const myProfile = profiles?.find((p) => p.user_id === auth.user.id) ?? null;
  const partnerProfile = profiles?.find((p) => p.user_id !== auth.user.id) ?? null;
  const defaultName = auth.user.email?.split("@")[0] ?? "Member";
  const partnerName = partnerProfile?.display_name ?? "Partner";

  const myDocuments = (docs ?? []).filter((d) => d.user_id === auth.user.id);
  const partnerDocuments = (docs ?? []).filter(
    (d) => d.user_id !== auth.user.id && d.is_shared_with_partner
  );

  const profilePane = (
    <div className="space-y-8">
      <ProfileForm
        initialProfile={myProfile}
        defaultDisplayName={defaultName}
        countries={countries ?? []}
      />

      <section className="rounded-2xl border border-white/10 bg-[#111114] p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-100">
            Partner Profile <span className="font-normal text-zinc-500">(Read-Only)</span>
          </h2>
          {partnerProfile && (
            <span className="rounded-full border border-white/10 bg-zinc-950 px-2.5 py-0.5 text-[11px] tabular-nums text-zinc-400">
              v{partnerProfile.profile_version}
            </span>
          )}
        </div>
        {!partnerProfile ? (
          <p className="text-xs text-zinc-500">
            Your partner has not saved their profile yet.
          </p>
        ) : (
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-zinc-500">Name</dt>
              <dd className="mt-0.5 font-medium text-zinc-100">
                {partnerProfile.display_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Passport / Residence</dt>
              <dd className="mt-0.5 text-zinc-300">
                <EmptyNull value={partnerProfile.passport_country_id} /> /{" "}
                <EmptyNull value={partnerProfile.residence_country_id} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Target Degree &amp; Fields</dt>
              <dd className="mt-0.5 text-zinc-300">
                <EmptyNull value={partnerProfile.target_degree_level} />{" "}
                {partnerProfile.target_fields.length > 0
                  ? `(${partnerProfile.target_fields.join(", ")})`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">GPA</dt>
              <dd className="mt-0.5 tabular-nums text-zinc-300">
                <EmptyNull
                  value={
                    partnerProfile.gpa != null
                      ? `${partnerProfile.gpa}${
                          partnerProfile.gpa_scale_max != null
                            ? ` / ${partnerProfile.gpa_scale_max}`
                            : ""
                        }`
                      : null
                  }
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">English Score</dt>
              <dd className="mt-0.5 tabular-nums text-zinc-300">
                <EmptyNull
                  value={
                    partnerProfile.english_test_type
                      ? `${partnerProfile.english_test_type}: ${
                          partnerProfile.english_overall_score ?? "—"
                        }`
                      : null
                  }
                />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-500">Max Tuition</dt>
              <dd className="mt-0.5 tabular-nums text-zinc-300">
                <EmptyNull
                  value={
                    partnerProfile.max_annual_tuition != null
                      ? `${partnerProfile.max_annual_tuition.toLocaleString()} ${
                          partnerProfile.budget_currency ?? partnerProfile.reference_currency
                        }`
                      : null
                  }
                />
              </dd>
            </div>
          </dl>
        )}
      </section>

      <QuotaMeter quota={quota} variant="card" />
    </div>
  );

  const documentsPane = (
    <DocumentsVault
      userId={auth.user.id}
      myDocuments={myDocuments}
      partnerDocuments={partnerDocuments}
      partnerDisplayName={partnerName}
    />
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Settings &amp; Vault</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Dynamic academic profile and encrypted private document storage for CVs, transcripts, SOPs, and IDs.
        </p>
      </div>

      <SettingsTabs
        profileTab={profilePane}
        documentsTab={documentsPane}
        documentsCount={myDocuments.length}
      />
    </div>
  );
}
