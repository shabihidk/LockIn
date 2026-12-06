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

  const [{ data: profiles }, { data: countries }, { data: docs }, quota, { data: allowedUsers }] =
    await Promise.all([
      auth.supabase.from("user_profiles").select("*"),
      auth.supabase.from("countries").select("id, name").order("name", { ascending: true }),
      auth.supabase
        .from("user_documents")
        .select("*")
        .order("created_at", { ascending: false }),
      fetchQuotaSnapshot(auth.supabase),
      auth.supabase.from("allowed_users").select("user_id, slot"),
    ]);

  const myProfile = profiles?.find((p) => p.user_id === auth.user.id) ?? null;
  const partnerProfile = profiles?.find((p) => p.user_id !== auth.user.id) ?? null;
  const defaultName = auth.user.email?.split("@")[0] ?? "Member";
  const partnerName = partnerProfile?.display_name ?? "Partner";

  const allowedSlotRow = (allowedUsers ?? []).find(
    (u) => u.user_id !== auth.user.id && (u.slot === 1 || u.slot === 2)
  );
  const partnerSlot: 1 | 2 | undefined =
    allowedSlotRow && (allowedSlotRow.slot === 1 || allowedSlotRow.slot === 2)
      ? allowedSlotRow.slot
      : undefined;
  const partnerDotClass =
    partnerSlot === 1 ? "bg-[#D47E52]" : partnerSlot === 2 ? "bg-[#7C90B8]" : "bg-[#7C90B8]";

  const myDocuments = (docs ?? []).filter((d) => d.user_id === auth.user.id);
  const partnerDocuments = (docs ?? []).filter(
    (d) => d.user_id !== auth.user.id && d.is_shared_with_partner
  );

  const profilePane = (
    <div className="space-y-6">
      <ProfileForm
        initialProfile={myProfile}
        defaultDisplayName={defaultName}
        countries={countries ?? []}
      />

      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${partnerDotClass}`} />
            <h2 className="text-sm font-semibold text-[#F5F2EB]">
              Partner Profile <span className="font-normal text-[#7A7A82]">(Read-Only)</span>
            </h2>
          </div>
          {partnerProfile && (
            <span className="rounded-full border border-white/[0.08] bg-[#141417] px-2.5 py-0.5 text-[11px] tabular-nums text-[#A3A3A8]">
              v{partnerProfile.profile_version}
            </span>
          )}
        </div>
        {!partnerProfile ? (
          <p className="text-xs text-[#7A7A82]">
            Your partner has not saved their profile yet.
          </p>
        ) : (
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-[#7A7A82]">Name</dt>
              <dd className="mt-0.5 font-medium text-[#F5F2EB]">
                {partnerProfile.display_name}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#7A7A82]">Passport / Residence</dt>
              <dd className="mt-0.5 text-[#A3A3A8]">
                <EmptyNull value={partnerProfile.passport_country_id} /> /{" "}
                <EmptyNull value={partnerProfile.residence_country_id} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#7A7A82]">Target Degree &amp; Fields</dt>
              <dd className="mt-0.5 text-[#A3A3A8]">
                <EmptyNull value={partnerProfile.target_degree_level} />{" "}
                {partnerProfile.target_fields.length > 0
                  ? `(${partnerProfile.target_fields.join(", ")})`
                  : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#7A7A82]">GPA</dt>
              <dd className="mt-0.5 tabular-nums text-[#A3A3A8]">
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
              <dt className="text-xs text-[#7A7A82]">English Score</dt>
              <dd className="mt-0.5 tabular-nums text-[#A3A3A8]">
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
              <dt className="text-xs text-[#7A7A82]">Max Tuition</dt>
              <dd className="mt-0.5 tabular-nums text-[#A3A3A8]">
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
      partnerSlot={partnerSlot}
    />
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif-display text-3xl font-medium tracking-[-0.02em] text-[#F5F2EB] sm:text-4xl">
          Settings &amp; Vault
        </h1>
        <p className="mt-1.5 text-sm text-[#A3A3A8]">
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
