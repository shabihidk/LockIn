"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ExternalLink,
  FileText,
  Lock,
  Share2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import {
  createDocumentRecord,
  deleteDocument,
  getDocumentSignedUrl,
  toggleDocumentShare,
} from "@/actions/documents";
import { createClient } from "@/lib/supabase/client";
import type { Database, DocumentCategory } from "@/lib/db/types";
import { MAX_DOCUMENT_BYTES } from "@/lib/validation/common";

type DocumentRow = Database["public"]["Tables"]["user_documents"]["Row"];

const CATEGORY_OPTIONS: Array<{ value: DocumentCategory; label: string }> = [
  { value: "cv_resume", label: "CV / Resume" },
  { value: "transcript", label: "Transcript" },
  { value: "sop", label: "SOP / Motivation Letter" },
  { value: "lor", label: "LOR" },
  { value: "english_test", label: "English Test" },
  { value: "passport_id", label: "Passport / ID" },
  { value: "other", label: "Other" },
];

const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  cv_resume: "CV / Resume",
  transcript: "Transcript",
  sop: "SOP / Motivation Letter",
  lor: "LOR",
  english_test: "English Test",
  passport_id: "Passport / ID",
  other: "Other",
};

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
]);

function inferMimeType(file: File): string {
  if (ALLOWED_MIMES.has(file.type)) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return file.type;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

export function DocumentsVault({
  userId,
  myDocuments,
  partnerDocuments,
  partnerDisplayName,
  partnerSlot,
}: {
  userId: string;
  myDocuments: DocumentRow[];
  partnerDocuments: DocumentRow[];
  partnerDisplayName: string;
  partnerSlot?: 1 | 2;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const partnerDotClass = partnerSlot === 1 ? "bg-[#D47E52]" : "bg-[#7C90B8]";

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [category, setCategory] = useState<DocumentCategory>("cv_resume");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [shareWithPartner, setShareWithPartner] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const mime = inferMimeType(file);
    if (!ALLOWED_MIMES.has(mime)) {
      setError("Unsupported file type. Upload PDF, DOC, DOCX, PNG, or JPEG.");
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setError("File exceeds the 10 MB maximum size limit.");
      return;
    }
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;

    const mime = inferMimeType(selectedFile);
    if (!ALLOWED_MIMES.has(mime)) {
      setError("Unsupported file format.");
      return;
    }
    if (selectedFile.size > MAX_DOCUMENT_BYTES) {
      setError("File exceeds the 10 MB limit.");
      return;
    }

    setUploading(true);
    setError(null);

    const supabase = createClient();
    const safeName = sanitizeFileName(selectedFile.name);
    const filePath = `${userId}/${crypto.randomUUID()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from("user-documents")
      .upload(filePath, selectedFile, {
        contentType: mime,
        upsert: false,
      });

    if (uploadError) {
      setUploading(false);
      setError(uploadError.message);
      return;
    }

    const res = await createDocumentRecord({
      category,
      title: (title.trim() || selectedFile.name).slice(0, 160),
      fileName: selectedFile.name.slice(0, 255),
      filePath,
      mimeType: mime,
      fileSizeBytes: selectedFile.size,
      isSharedWithPartner: shareWithPartner,
      notes: notes.trim() || null,
    });

    if (!res.ok) {
      await supabase.storage.from("user-documents").remove([filePath]);
      setUploading(false);
      setError(res.message);
      return;
    }

    setUploading(false);
    setSelectedFile(null);
    setTitle("");
    setNotes("");
    setShareWithPartner(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    router.refresh();
  }

  async function handlePreview(documentId: string) {
    setBusyId(documentId);
    setError(null);
    const res = await getDocumentSignedUrl({ documentId });
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function handleToggleShare(doc: DocumentRow) {
    setBusyId(doc.id);
    setError(null);
    const res = await toggleDocumentShare({
      documentId: doc.id,
      isSharedWithPartner: !doc.is_shared_with_partner,
    });
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.refresh();
  }

  async function handleDelete(doc: DocumentRow) {
    setBusyId(doc.id);
    setError(null);
    const res = await deleteDocument({ documentId: doc.id });
    setBusyId(null);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F87171]/30 bg-[#F87171]/10 px-4 py-3 text-sm text-[#FECACA]"
        >
          {error}
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleUpload}
        className="space-y-5 rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-[#F5F2EB]">Upload to Private Vault</h2>
            <p className="text-xs text-[#A3A3A8]">
              Stored in an encrypted private bucket (10 MB max · PDF, DOC, DOCX, PNG, JPEG). Served only via 120s signed URLs.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-white/[0.08] bg-[#141417] px-3 py-1 text-[11px] text-[#A3A3A8]">
            <Lock className="h-3 w-3 text-[#34D399]" />
            Private by default
          </span>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            pickFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition ${
            dragActive
              ? "border-[#D47E52] bg-[#D47E52]/10"
              : "border-white/[0.12] bg-[#141417] hover:border-[#D47E52]/50 hover:bg-[#16161A]"
          }`}
        >
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-[#232327] text-[#D47E52]">
            <UploadCloud className="h-5 w-5" />
          </div>
          {selectedFile ? (
            <div>
              <p className="text-sm font-medium text-[#F5F2EB]">{selectedFile.name}</p>
              <p className="mt-0.5 text-xs tabular-nums text-[#A3A3A8]">
                {formatBytes(selectedFile.size)} · Click or drop another file to replace
              </p>
            </div>
          ) : (
            <div>
              <p className="text-sm font-medium text-[#F5F2EB]">
                Drop a document here, or <span className="text-[#D47E52] underline">browse</span>
              </p>
              <p className="mt-1 text-xs text-[#7A7A82]">
                PDF, Word (.doc/.docx), PNG, or JPEG up to 10 MB
              </p>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg"
            onChange={(e) => pickFile(e.target.files?.[0])}
            className="hidden"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Category *</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DocumentCategory)}
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">Document Title *</label>
            <input
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Academic CV — Fall 2027"
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Notes (optional)
          </label>
          <input
            type="text"
            maxLength={5000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Version tag, target program, expiry date..."
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-white/[0.06] pt-4 sm:flex-row sm:items-center">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[#F5F2EB]">
            <input
              type="checkbox"
              checked={shareWithPartner}
              onChange={(e) => setShareWithPartner(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#141417] accent-[#D47E52]"
            />
            <span>Share with partner</span>
            <span className="text-xs text-[#7A7A82]">
              (keep OFF for passports &amp; sensitive IDs)
            </span>
          </label>

          <button
            type="submit"
            disabled={uploading || !selectedFile || !title.trim()}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#D47E52] px-5 py-2 text-sm font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-40"
          >
            <UploadCloud className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload Document"}
          </button>
        </div>
      </form>

      {/* My Documents */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F5F2EB]">
            My Documents <span className="tabular-nums text-[#7A7A82]">({myDocuments.length})</span>
          </h2>
        </div>

        {myDocuments.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.1] bg-[#141417] p-8 text-center">
            <FileText className="mx-auto mb-2 h-6 w-6 text-[#7A7A82]" />
            <p className="text-sm text-[#F5F2EB]">No documents uploaded yet.</p>
            <p className="mt-0.5 text-xs text-[#7A7A82]">
              Keep your CVs, transcripts, SOPs, and test reports organized in one place.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {myDocuments.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-white/[0.08] bg-[#232327] px-2.5 py-0.5 text-[11px] font-medium text-[#A3A3A8]">
                      {CATEGORY_LABELS[doc.category]}
                    </span>
                    <span className="truncate text-sm font-medium text-[#F5F2EB]">{doc.title}</span>
                    {doc.is_shared_with_partner ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/30 bg-[#34D399]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#6EE7B7]">
                        <Share2 className="h-2.5 w-2.5" />
                        Shared
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#232327] px-2.5 py-0.5 text-[11px] text-[#A3A3A8]">
                        <Lock className="h-2.5 w-2.5" />
                        Private
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs tabular-nums text-[#7A7A82]">
                    {doc.file_name} · {formatBytes(doc.file_size_bytes)} · Uploaded{" "}
                    {new Date(doc.created_at).toLocaleDateString()}
                    {doc.notes ? ` · ${doc.notes}` : ""}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === doc.id}
                    onClick={() => void handlePreview(doc.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31] disabled:opacity-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview / Download
                  </button>

                  <button
                    type="button"
                    disabled={busyId === doc.id}
                    onClick={() => void handleToggleShare(doc)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#141417] px-3.5 py-1.5 text-xs font-medium text-[#A3A3A8] transition hover:border-white/[0.16] hover:text-[#F5F2EB] disabled:opacity-50"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    {doc.is_shared_with_partner ? "Make Private" : "Share"}
                  </button>

                  <button
                    type="button"
                    disabled={busyId === doc.id}
                    onClick={() => void handleDelete(doc)}
                    aria-label={`Delete ${doc.title}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full border border-[#F87171]/25 bg-[#F87171]/10 px-2.5 py-1.5 text-xs font-medium text-[#FECACA] transition hover:bg-[#F87171]/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Partner's Shared Documents */}
      <section className="rounded-2xl border border-white/[0.06] bg-[#18181B] p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F5F2EB]">
              <span className={`h-2 w-2 shrink-0 rounded-full ${partnerDotClass}`} />
              <span>
                {partnerDisplayName}&apos;s Shared Documents{" "}
                <span className="tabular-nums text-[#7A7A82]">({partnerDocuments.length})</span>
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[#7A7A82]">
              Read-only view of files your partner explicitly chose to share for review.
            </p>
          </div>
        </div>

        {partnerDocuments.length === 0 ? (
          <p className="text-xs text-[#7A7A82]">
            {partnerDisplayName} hasn&apos;t shared any documents yet.
          </p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {partnerDocuments.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col justify-between gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-white/[0.08] bg-[#232327] px-2.5 py-0.5 text-[11px] font-medium text-[#A3A3A8]">
                      {CATEGORY_LABELS[doc.category]}
                    </span>
                    <span className="truncate text-sm font-medium text-[#F5F2EB]">{doc.title}</span>
                  </div>
                  <p className="mt-1 truncate text-xs tabular-nums text-[#7A7A82]">
                    {doc.file_name} · {formatBytes(doc.file_size_bytes)} · Uploaded{" "}
                    {new Date(doc.created_at).toLocaleDateString()}
                    {doc.notes ? ` · ${doc.notes}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyId === doc.id}
                  onClick={() => void handlePreview(doc.id)}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-full border border-white/[0.08] bg-[#232327] px-3.5 py-1.5 text-xs font-medium text-[#F5F2EB] transition hover:bg-[#2B2B31] disabled:opacity-50 sm:self-auto"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Preview / Download
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
