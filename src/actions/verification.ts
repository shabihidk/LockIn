"use server";

import { z } from "zod";
import {
  ASSESSMENT_FIELD_GROUPS,
  PROGRAM_FIELD_GROUPS,
  UNIVERSITY_FIELD_GROUPS,
  applyPendingResolution,
  type FieldGroupSpec,
} from "@/lib/ai/verified-merge";
import type { Json } from "@/lib/db/types";
import { EditableTableSchema, type ActionResult } from "@/lib/validation/common";
import { getAuthedContext, safeRevalidate } from "./_shared";

const TABLE_ID_COLUMNS: Record<z.infer<typeof EditableTableSchema>, string> = {
  universities: "id",
  university_programs: "id",
  university_profile_assessments: "id",
  country_relocation_guides: "country_id",
  city_relocation_guides: "city_id",
  country_visa_assessments: "id",
};

const TABLE_FIELD_GROUPS: Partial<
  Record<z.infer<typeof EditableTableSchema>, readonly FieldGroupSpec[]>
> = {
  universities: UNIVERSITY_FIELD_GROUPS,
  university_profile_assessments: ASSESSMENT_FIELD_GROUPS,
  university_programs: PROGRAM_FIELD_GROUPS,
};

const ToggleVerifiedSchema = z
  .object({
    table: EditableTableSchema,
    recordId: z.string().min(1),
    fieldGroupKey: z.string().min(1).max(80),
    locked: z.boolean(),
  })
  .strict();

const ResolvePendingSchema = z
  .object({
    table: EditableTableSchema,
    recordId: z.string().min(1),
    decision: z.enum(["accept", "dismiss"]),
    fieldGroupKeys: z.array(z.string().min(1).max(80)).max(30).optional(),
  })
  .strict();

export async function toggleVerifiedField(
  rawInput: unknown
): Promise<ActionResult<{ verifiedFields: Record<string, Json> }>> {
  const parsed = ToggleVerifiedSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid verification input.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { table, recordId, fieldGroupKey, locked } = parsed.data;
  const idCol = TABLE_ID_COLUMNS[table];
  const groups = TABLE_FIELD_GROUPS[table] ?? [];
  const matchedGroup = groups.find((g) => g.key === fieldGroupKey);
  const columns = matchedGroup ? matchedGroup.columns : [fieldGroupKey];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableClient = ctx.supabase.from(table as any);
  const { data: existing, error: fetchError } = await tableClient
    .select("verified_fields")
    .eq(idCol, recordId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { ok: false, code: "NOT_FOUND", message: "Record not found." };
  }

  const row = existing as unknown as { verified_fields: Record<string, Json> | null };
  const nextVerified: Record<string, Json> = { ...(row.verified_fields ?? {}) };

  if (locked) {
    const stamp = { by: ctx.user.id, at: new Date().toISOString() };
    for (const col of columns) {
      nextVerified[col] = stamp;
    }
  } else {
    for (const col of columns) {
      delete nextVerified[col];
    }
  }

  const { error: updateError } = await tableClient
    .update({ verified_fields: nextVerified })
    .eq(idCol, recordId);

  if (updateError) {
    return { ok: false, code: "INTERNAL", message: updateError.message };
  }

  if (table === "universities") safeRevalidate(`/universities/${recordId}`);
  safeRevalidate("/city-plans");
  return { ok: true, data: { verifiedFields: nextVerified } };
}

export async function resolvePendingUpdate(
  rawInput: unknown
): Promise<ActionResult<{ remainingConflicts: number }>> {
  const parsed = ResolvePendingSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid conflict resolution input.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { table, recordId, decision, fieldGroupKeys } = parsed.data;
  const idCol = TABLE_ID_COLUMNS[table];
  const groups = TABLE_FIELD_GROUPS[table] ?? [];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableClient = ctx.supabase.from(table as any);
  const { data: existing, error: fetchError } = await tableClient
    .select("*")
    .eq(idCol, recordId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { ok: false, code: "NOT_FOUND", message: "Record not found." };
  }

  const resolved = applyPendingResolution({
    existingRow: existing as unknown as Record<string, unknown>,
    fieldGroups: groups,
    decision,
    fieldGroupKeys,
    userId: ctx.user.id,
    nowIso: new Date().toISOString(),
  });

  const updatePayload: Record<string, unknown> = {
    ...resolved.updates,
    verified_fields: resolved.verifiedFields,
    pending_ai_update: resolved.pendingAiUpdate,
  };
  if (resolved.fieldProvenance !== undefined) {
    updatePayload.field_provenance = resolved.fieldProvenance;
  }

  const { error: updateError } = await tableClient
    .update(updatePayload)
    .eq(idCol, recordId);

  if (updateError) {
    return { ok: false, code: "INTERNAL", message: updateError.message };
  }

  if (table === "universities") safeRevalidate(`/universities/${recordId}`);
  safeRevalidate("/city-plans");

  const remainingConflicts = Object.keys(resolved.pendingAiUpdate?.fields ?? {}).length;
  return { ok: true, data: { remainingConflicts } };
}
