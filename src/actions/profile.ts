"use server";

import type { Database } from "@/lib/db/types";
import { UpdateProfileSchema, type ActionResult } from "@/lib/validation/common";
import { getAuthedContext, safeRevalidate } from "./_shared";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

export async function updateProfile(
  rawInput: unknown
): Promise<ActionResult<UserProfileRow>> {
  const parsed = UpdateProfileSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid profile data.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const v = parsed.data;
  const payload: Database["public"]["Tables"]["user_profiles"]["Insert"] = {
    user_id: ctx.user.id,
    display_name: v.displayName,
    passport_country_id: v.passportCountryId ?? null,
    residence_country_id: v.residenceCountryId ?? null,
    current_degree_level: v.currentDegreeLevel ?? null,
    current_degree_name: v.currentDegreeName ?? null,
    current_institution: v.currentInstitution ?? null,
    gpa: v.gpa ?? null,
    gpa_scale_min: v.gpaScaleMin ?? null,
    gpa_scale_max: v.gpaScaleMax ?? null,
    gpa_higher_is_better: v.gpaHigherIsBetter ?? true,
    gpa_scale_label: v.gpaScaleLabel ?? null,
    target_degree_level: v.targetDegreeLevel ?? null,
    target_fields: v.targetFields ?? [],
    english_test_type: v.englishTestType ?? null,
    english_overall_score: v.englishOverallScore ?? null,
    english_subscores: v.englishSubscores ?? null,
    english_test_date: v.englishTestDate ?? null,
    english_valid_until: v.englishValidUntil ?? null,
    max_annual_tuition: v.maxAnnualTuition ?? null,
    living_budget_monthly: v.livingBudgetMonthly ?? null,
    budget_currency: v.budgetCurrency ?? null,
    reference_currency: v.referenceCurrency ?? "USD",
  };

  const { data, error } = await ctx.supabase
    .from("user_profiles")
    .upsert(payload, { onConflict: "user_id" })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Failed to save profile.",
    };
  }

  safeRevalidate("/settings");
  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data };
}
