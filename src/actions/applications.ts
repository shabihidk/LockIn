"use server";

import type { Database } from "@/lib/db/types";
import {
  AddChecklistItemSchema,
  DeleteChecklistItemSchema,
  DeleteMyApplicationSchema,
  SavePrivateNotesSchema,
  ToggleChecklistItemSchema,
  UpsertMyApplicationSchema,
  type ActionResult,
} from "@/lib/validation/common";
import { getAuthedContext, safeRevalidate } from "./_shared";

type ApplicationRow = Database["public"]["Tables"]["user_applications"]["Row"];
type ChecklistRow = Database["public"]["Tables"]["application_checklists"]["Row"];
type PrivateNotesRow = Database["public"]["Tables"]["application_private_notes"]["Row"];

export async function upsertMyApplication(
  rawInput: unknown
): Promise<ActionResult<ApplicationRow>> {
  const parsed = UpsertMyApplicationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid application data.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const v = parsed.data;
  const payload: Database["public"]["Tables"]["user_applications"]["Insert"] = {
    shortlist_item_id: v.shortlistItemId,
    user_id: ctx.user.id,
    status: v.status,
    program_id: v.programId ?? null,
    program_url: v.programUrl ?? null,
    portal_url: v.portalUrl ?? null,
    portal_type: v.portalType ?? null,
    portal_reference_id: v.portalReferenceId ?? null,
    target_intake: v.targetIntake ?? null,
    deadline: v.deadline ?? null,
    shared_notes: v.sharedNotes ?? null,
  };

  const { data, error } = await ctx.supabase
    .from("user_applications")
    .upsert(payload, { onConflict: "shortlist_item_id,user_id" })
    .select("*")
    .single();

  if (error || !data) {
    if (error?.code === "LI003" || error?.message.includes("PROGRAM_MISMATCH")) {
      return {
        ok: false,
        code: "PROGRAM_MISMATCH",
        message: "Selected degree program does not belong to this university.",
      };
    }
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not save application track.",
    };
  }

  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data };
}

export async function deleteMyApplication(
  rawInput: unknown
): Promise<ActionResult<{ applicationId: string }>> {
  const parsed = DeleteMyApplicationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid application ID.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { applicationId } = parsed.data;
  const { data: deleted, error } = await ctx.supabase
    .from("user_applications")
    .delete()
    .eq("id", applicationId)
    .eq("user_id", ctx.user.id)
    .select("id");

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!deleted || deleted.length === 0) {
    return { ok: false, code: "NOT_FOUND", message: "Application track not found." };
  }

  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data: { applicationId } };
}

export async function toggleChecklistItem(
  rawInput: unknown
): Promise<ActionResult<ChecklistRow>> {
  const parsed = ToggleChecklistItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid checklist toggle.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { itemId, isDone } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("application_checklists")
    .update({ is_done: isDone })
    .eq("id", itemId)
    .eq("user_id", ctx.user.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!data) {
    return { ok: false, code: "NOT_FOUND", message: "Checklist item not found." };
  }

  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data };
}

export async function addChecklistItem(
  rawInput: unknown
): Promise<ActionResult<ChecklistRow>> {
  const parsed = AddChecklistItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid checklist item.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { applicationId, itemKey, label, dueDate } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("application_checklists")
    .insert({
      application_id: applicationId,
      user_id: ctx.user.id,
      item_key: itemKey,
      label,
      due_date: dueDate ?? null,
      sort_order: 50,
    })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not add checklist item.",
    };
  }

  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data };
}

export async function deleteChecklistItem(
  rawInput: unknown
): Promise<ActionResult<{ itemId: string }>> {
  const parsed = DeleteChecklistItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid checklist item ID.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { itemId } = parsed.data;
  const { data: deleted, error } = await ctx.supabase
    .from("application_checklists")
    .delete()
    .eq("id", itemId)
    .eq("user_id", ctx.user.id)
    .select("id");

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!deleted || deleted.length === 0) {
    return { ok: false, code: "NOT_FOUND", message: "Checklist item not found." };
  }

  safeRevalidate("/my-applications");
  safeRevalidate("/city-plans");
  return { ok: true, data: { itemId } };
}

export async function savePrivateNotes(
  rawInput: unknown
): Promise<ActionResult<PrivateNotesRow>> {
  const parsed = SavePrivateNotesSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid private notes.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { applicationId, body } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("application_private_notes")
    .upsert(
      {
        application_id: applicationId,
        user_id: ctx.user.id,
        body,
      },
      { onConflict: "application_id" }
    )
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not save private notes.",
    };
  }

  safeRevalidate("/my-applications");
  return { ok: true, data };
}
