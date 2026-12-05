import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { requireAllowedUser } from "@/lib/supabase/server";
import { normalizeText, type ActionResult } from "@/lib/validation/common";

export function safeRevalidate(path: string) {
  try {
    revalidatePath(path);
  } catch {
    // No-op when invoked outside Next.js request context (e.g. unit tests)
  }
}

export async function getAuthedContext() {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    return {
      ok: false as const,
      error: {
        ok: false as const,
        code: auth.code,
        message:
          auth.code === "UNAUTHENTICATED"
            ? "Please sign in to continue."
            : "Your account is not on the 2-user allowlist.",
      },
    };
  }
  return { ok: true as const, supabase: auth.supabase, user: auth.user };
}

export async function resolveOrCreateCity(
  supabase: SupabaseClient<Database>,
  userId: string,
  countryId: string,
  cityId?: string | null,
  newCityName?: string | null
): Promise<ActionResult<string>> {
  if (cityId) {
    const { data, error } = await supabase
      .from("cities")
      .select("id, country_id")
      .eq("id", cityId)
      .maybeSingle();

    if (error || !data) {
      return { ok: false, code: "NOT_FOUND", message: "Selected city was not found." };
    }
    if (data.country_id !== countryId) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "Selected city does not belong to the university's country.",
      };
    }
    return { ok: true, data: data.id };
  }

  const trimmed = newCityName?.trim();
  const nameNorm = normalizeText(trimmed);
  if (!trimmed || !nameNorm) {
    return { ok: false, code: "VALIDATION_ERROR", message: "City name is required." };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("cities")
    .select("id")
    .eq("country_id", countryId)
    .eq("name_norm", nameNorm)
    .limit(2);

  if (!lookupError && existing && existing.length === 1) {
    return { ok: true, data: existing[0].id };
  }

  const { data: inserted, error: insertError } = await supabase
    .from("cities")
    .insert({
      country_id: countryId,
      name: trimmed,
      source: "manual",
      created_by: userId,
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    if (insertError?.code === "23505") {
      const { data: retry } = await supabase
        .from("cities")
        .select("id")
        .eq("country_id", countryId)
        .eq("name_norm", nameNorm)
        .limit(1)
        .maybeSingle();
      if (retry) return { ok: true, data: retry.id };
    }
    return {
      ok: false,
      code: "INTERNAL",
      message: insertError?.message ?? "Could not create city.",
    };
  }

  return { ok: true, data: inserted.id };
}
