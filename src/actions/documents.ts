"use server";

import type { Database } from "@/lib/db/types";
import {
  CreateDocumentRecordSchema,
  DeleteDocumentSchema,
  GetDocumentSignedUrlSchema,
  ToggleDocumentShareSchema,
  type ActionResult,
} from "@/lib/validation/common";
import { getAuthedContext, safeRevalidate } from "./_shared";

type DocumentRow = Database["public"]["Tables"]["user_documents"]["Row"];

const BUCKET = "user-documents";
const SIGNED_URL_EXPIRY_SECONDS = 120;

export async function createDocumentRecord(
  rawInput: unknown
): Promise<ActionResult<DocumentRow>> {
  const parsed = CreateDocumentRecordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid document metadata.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const v = parsed.data;
  if (!v.filePath.startsWith(`${ctx.user.id}/`)) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Document path must belong to your private storage folder.",
    };
  }

  const { data, error } = await ctx.supabase
    .from("user_documents")
    .insert({
      user_id: ctx.user.id,
      category: v.category,
      title: v.title,
      file_name: v.fileName,
      file_path: v.filePath,
      mime_type: v.mimeType,
      file_size_bytes: v.fileSizeBytes,
      is_shared_with_partner: v.isSharedWithPartner ?? false,
      notes: v.notes ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    return {
      ok: false,
      code: "INTERNAL",
      message: error?.message ?? "Could not save document metadata.",
    };
  }

  safeRevalidate("/settings");
  return { ok: true, data };
}

export async function toggleDocumentShare(
  rawInput: unknown
): Promise<ActionResult<DocumentRow>> {
  const parsed = ToggleDocumentShareSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid share request.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { documentId, isSharedWithPartner } = parsed.data;
  const { data, error } = await ctx.supabase
    .from("user_documents")
    .update({ is_shared_with_partner: isSharedWithPartner })
    .eq("id", documentId)
    .eq("user_id", ctx.user.id)
    .select("*")
    .maybeSingle();

  if (error) {
    return { ok: false, code: "INTERNAL", message: error.message };
  }
  if (!data) {
    return { ok: false, code: "NOT_FOUND", message: "Document not found." };
  }

  safeRevalidate("/settings");
  return { ok: true, data };
}

export async function deleteDocument(
  rawInput: unknown
): Promise<ActionResult<{ documentId: string }>> {
  const parsed = DeleteDocumentSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  const { documentId } = parsed.data;
  const { data: doc, error: fetchError } = await ctx.supabase
    .from("user_documents")
    .select("id, file_path")
    .eq("id", documentId)
    .eq("user_id", ctx.user.id)
    .maybeSingle();

  if (fetchError || !doc) {
    return { ok: false, code: "NOT_FOUND", message: "Document not found." };
  }

  await ctx.supabase.storage.from(BUCKET).remove([doc.file_path]);

  const { error: delError } = await ctx.supabase
    .from("user_documents")
    .delete()
    .eq("id", documentId)
    .eq("user_id", ctx.user.id);

  if (delError) {
    return { ok: false, code: "INTERNAL", message: delError.message };
  }

  safeRevalidate("/settings");
  return { ok: true, data: { documentId } };
}

export async function getDocumentSignedUrl(
  rawInput: unknown
): Promise<ActionResult<{ signedUrl: string; fileName: string }>> {
  const parsed = GetDocumentSignedUrlSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid document ID.",
    };
  }

  const ctx = await getAuthedContext();
  if (!ctx.ok) return ctx.error;

  // RLS on user_documents guarantees caller can only read own docs OR partner docs with is_shared_with_partner = true
  const { data: doc, error: docError } = await ctx.supabase
    .from("user_documents")
    .select("id, file_path, file_name")
    .eq("id", parsed.data.documentId)
    .maybeSingle();

  if (docError || !doc) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Document not found or not shared with you.",
    };
  }

  const { data: signed, error: signError } = await ctx.supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.file_path, SIGNED_URL_EXPIRY_SECONDS);

  if (signError || !signed?.signedUrl) {
    return {
      ok: false,
      code: "INTERNAL",
      message: signError?.message ?? "Could not generate signed download URL.",
    };
  }

  return {
    ok: true,
    data: {
      signedUrl: signed.signedUrl,
      fileName: doc.file_name,
    },
  };
}
