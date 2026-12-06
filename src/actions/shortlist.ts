"use server";

import { after } from "next/server";
import type { Database } from "@/lib/db/types";
import { ensureCityCover, ensureUniversityCover } from "@/lib/media/fetch-cover";
import {
  RemoveShortlistItemSchema,
  SetCityAndShortlistSchema,
  ShortlistUniversitySchema,
  UpdateCityPlanSchema,
  UpdateShortlistItemSchema,
  type ActionResult,
} from "@/lib/validation/common";
import { getAuthedContext, resolveOrCreateCity, safeRevalidate } from "./_shared";

export interface ShortlistSuccess {
  shortlistItemId: string;
  cityPlanId: string;
  applicationId: string | null;
}

type CityPlanRow = Database["public"]["Tables"]["city_plans"]["Row"];
type ShortlistRow = Database["public"]["Tables"]["shortlist_items"]["Row"];

export async function shortlistUniversity(
  rawInput: unknown
): Promise<ActionResult<ShortlistSuccess>> {
  const parsed = ShortlistUniversitySchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid shortlist input.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { universityId, priorityRank = null, sharedNotes = null } = parsed.data;

  const { data, error } = await ctx.supabase.rpc("shortlist_university", {
    p_university_id: universityId,
    p_priority_rank: priorityRank,
    p_shared_notes: sharedNotes,
  });

  if (error) {
    if (error.code === "LI001" || error.message.includes("CITY_REQUIRED")) {
      const { data: uni } = await ctx.supabase
        .from("universities")
        .select("country_id")
        .eq("id", universityId)
        .maybeSingle();

      return {
        ok: false,
        code: "CITY_REQUIRED",
        message: "Set this university's city before adding it to a City Plan.",
        meta: {
          universityId,
          countryId: uni?.country_id ?? null,
        },
      };
    }

    if (error.code === "23505") {
      return {
        ok: false,
        code: "CONFLICT",
        message: "This university is already on your shared shortlist.",
      };
    }

    return {
      ok: false,
      code: "INTERNAL",
      message: error.message,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return {
      ok: false,
      code: "INTERNAL",
      message: "Shortlist RPC returned no result.",
    };
  }

  safeRevalidate("/discover");
  safeRevalidate(`/universities/${universityId}`);
  safeRevalidate("/city-plans");
  safeRevalidate("/my-applications");

  try {
    after(async () => {
      const { data: uniRow } = await ctx.supabase
        .from("universities")
        .select("city_id")
        .eq("id", universityId)
        .maybeSingle();

      await Promise.allSettled([
        ensureUniversityCover(ctx.supabase, universityId),
        uniRow?.city_id ? ensureCityCover(ctx.supabase, uniRow.city_id) : Promise.resolve(),
      ]);
    });
  } catch {
    // Ignore when called outside a Next.js request scope (e.g. unit tests)
  }

  return {
    ok: true,
    data: {
      shortlistItemId: row.shortlist_item_id,
      cityPlanId: row.city_plan_id,
      applicationId: row.application_id,
    },
  };
}

export async function setCityAndShortlist(
  rawInput: unknown
): Promise<ActionResult<ShortlistSuccess>> {
  const parsed = SetCityAndShortlistSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid city/shortlist input.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { universityId, cityId, newCityName, priorityRank, sharedNotes } = parsed.data;

  const { data: uni, error: uniError } = await ctx.supabase
    .from("universities")
    .select("id, country_id")
    .eq("id", universityId)
    .maybeSingle();

  if (uniError || !uni) {
    return { ok: false, code: "NOT_FOUND", message: "University not found." };
  }

  const resolvedCity = await resolveOrCreateCity(
    ctx.supabase,
    ctx.user.id,
    uni.country_id,
    cityId,
    newCityName
  );
  if (!resolvedCity.ok) return resolvedCity;

  const { error: updateError } = await ctx.supabase
    .from("universities")
    .update({ city_id: resolvedCity.data })
    .eq("id", universityId);

  if (updateError) {
    if (updateError.code === "23505") {
      return {
        ok: false,
        code: "CONFLICT",
        message: "Another university with this name already exists in that city.",
      };
    }
    return { ok: false, code: "INTERNAL", message: updateError.message };
  }

  return shortlistUniversity({
    universityId,
    priorityRank: priorityRank ?? null,
    sharedNotes: sharedNotes ?? null,
  });
}

export async function removeShortlistItem(
  rawInput: unknown
): Promise<ActionResult<{ shortlistItemId: string }>> {
  const parsed = RemoveShortlistItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid shortlist ID.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { shortlistItemId } = parsed.data;

  // Postgres RLS USING on DELETE silently deletes 0 rows instead of throwing.
  const { data: deleted, error: deleteError } = await ctx.supabase
    .from("shortlist_items")
    .delete()
    .eq("id", shortlistItemId)
    .select("id");

  if (deleteError) {
    return { ok: false, code: "INTERNAL", message: deleteError.message };
  }

  if (!deleted || deleted.length === 0) {
    const { data: stillExists } = await ctx.supabase
      .from("shortlist_items")
      .select("id")
      .eq("id", shortlistItemId)
      .maybeSingle();

    if (stillExists) {
      return {
        ok: false,
        code: "PARTNER_ACTIVE_TRACK",
        message:
          "Cannot remove this university while your partner has an active application track. Ask them to mark it 'Not Applying' first.",
      };
    }

    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Shortlist item not found.",
    };
  }

  safeRevalidate("/discover");
  safeRevalidate("/city-plans");
  safeRevalidate("/my-applications");
  return { ok: true, data: { shortlistItemId } };
}

export async function updateCityPlan(
  rawInput: unknown
): Promise<ActionResult<CityPlanRow>> {
  const parsed = UpdateCityPlanSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid City Plan update.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { id, priorityRank, sharedNotes, campusTransitNotes } = parsed.data;
  const updates: Database["public"]["Tables"]["city_plans"]["Update"] = {};
  if (priorityRank !== undefined) updates.priority_rank = priorityRank;
  if (sharedNotes !== undefined) updates.shared_notes = sharedNotes;
  if (campusTransitNotes !== undefined) updates.campus_transit_notes = campusTransitNotes;

  const { data, error } = await ctx.supabase
    .from("city_plans")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!data) {
    return { ok: false, code: "NOT_FOUND", message: "City Plan not found." };
  }

  safeRevalidate("/city-plans");
  return { ok: true, data };
}

export async function updateShortlistItem(
  rawInput: unknown
): Promise<ActionResult<ShortlistRow>> {
  const parsed = UpdateShortlistItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid shortlist item update.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { id, priorityRank, sharedNotes, campusDistanceNotes } = parsed.data;
  const updates: Database["public"]["Tables"]["shortlist_items"]["Update"] = {};
  if (priorityRank !== undefined) updates.priority_rank = priorityRank;
  if (sharedNotes !== undefined) updates.shared_notes = sharedNotes;
  if (campusDistanceNotes !== undefined) updates.campus_distance_notes = campusDistanceNotes;

  const { data, error } = await ctx.supabase
    .from("shortlist_items")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!data) {
    return { ok: false, code: "NOT_FOUND", message: "Shortlist item not found." };
  }

  safeRevalidate("/city-plans");
  return { ok: true, data };
}
