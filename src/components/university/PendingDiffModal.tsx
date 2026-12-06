"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Loader2,
  X,
} from "lucide-react";
import { resolvePendingUpdate } from "@/actions/verification";
import { Modal } from "@/components/ui/Modal";
import type { EditableAiTable } from "@/lib/ai/verified-merge";
import type { Json } from "@/lib/db/types";

interface PendingProvenanceEntry {
  basis: "official_rule" | "estimate";
  source_urls: string[];
  source_date: string | null;
}

interface PendingConflictEntry {
  current: Record<string, unknown>;
  proposed: Record<string, unknown>;
  proposed_provenance?: Record<string, PendingProvenanceEntry>;
}

export interface ParsedPendingUpdate {
  fetched_at: string | null;
  source_urls: string[];
  fields: Record<string, PendingConflictEntry>;
}

const FIELD_GROUP_LABELS: Record<string, string> = {
  admissions_url: "Admissions URL",
  portal_type: "Portal Type",
  centralized_portal_name: "Centralized Portal Name",
  intakes: "Application Intakes & Deadlines",
  application_fee: "Application Fee",
  best_matching_programs: "Best Matching Programs",
  tuition_category: "Tuition Category",
  tuition: "Annual Tuition",
  gpa_requirement: "GPA Requirement",
  english_requirement: "English Requirement",
  nationality_requirement: "Nationality / Residency Rules",
  credential_evaluation: "Credential Evaluation",
  eligibility_tag: "Eligibility Tag",
  eligibility_rationale: "Eligibility Rationale",
  degree_level: "Degree Level",
  field_of_study: "Field of Study",
  language_of_instruction: "Language of Instruction",
  duration_months: "Duration (Months)",
  program_url: "Program URL",
  local_currency: "Local Currency",
  psw_permit_name: "Post-Study Work Permit Name",
  psw_duration_months: "Post-Study Work Duration (Months)",
  psw_eligibility: "PSW Eligibility",
  psw_job_search_rules: "PSW Job-Search & Sponsorship Rules",
  work_hours_term_weekly: "Work Hours (Term / Week)",
  work_hours_break_weekly: "Work Hours (Break / Week)",
  work_rights_notes: "Work Rights Notes",
  student_wage_hourly_min: "Minimum Student Wage / Hr",
  student_wage_hourly_typical: "Typical Student Wage / Hr",
  pr_min_years: "PR Minimum Years",
  pr_requirements: "PR Requirements",
  citizenship_min_years: "Citizenship Minimum Years",
  citizenship_requirements: "Citizenship Requirements",
  dual_citizenship_allowed: "Dual Citizenship Allowed",
  healthcare_summary: "Healthcare Summary",
  dependent_visa_rules: "Dependent Visa Rules",
  city_costs: "Monthly City Living Costs",
  local_language_for_jobs: "Local Language for Jobs",
  graduate_job_market: "Graduate Job Market",
  safety_summary: "Safety Summary",
  climate_summary: "Climate Summary",
  student_visa_name: "Student Visa Name",
  visa_rules_summary: "Visa Rules Summary",
  financial_proof: "Financial Proof Requirement",
  financial_proof_period: "Financial Proof Period",
  financial_proof_method: "Financial Proof Method",
  visa_fee: "Visa Application Fee",
  processing_days: "Processing Time (Days)",
  required_documents: "Required Documents",
  scholarship_eligibility: "Scholarship Eligibility",
};

export function parsePendingUpdate(raw: Json | null | undefined): ParsedPendingUpdate | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const rawFields = obj.fields;
  if (!rawFields || typeof rawFields !== "object" || Array.isArray(rawFields)) {
    return null;
  }

  const fields: Record<string, PendingConflictEntry> = {};
  for (const [key, value] of Object.entries(rawFields)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    let parsedProv: Record<string, PendingProvenanceEntry> | undefined;
    if (
      entry.proposed_provenance &&
      typeof entry.proposed_provenance === "object" &&
      !Array.isArray(entry.proposed_provenance)
    ) {
      parsedProv = {};
      for (const [col, pVal] of Object.entries(
        entry.proposed_provenance as Record<string, unknown>
      )) {
        if (!pVal || typeof pVal !== "object" || Array.isArray(pVal)) continue;
        const pObj = pVal as Record<string, unknown>;
        if (pObj.basis === "official_rule" || pObj.basis === "estimate") {
          parsedProv[col] = {
            basis: pObj.basis,
            source_urls: Array.isArray(pObj.source_urls)
              ? pObj.source_urls.filter((u): u is string => typeof u === "string")
              : [],
            source_date: typeof pObj.source_date === "string" ? pObj.source_date : null,
          };
        }
      }
      if (Object.keys(parsedProv).length === 0) parsedProv = undefined;
    }

    fields[key] = {
      current:
        entry.current && typeof entry.current === "object" && !Array.isArray(entry.current)
          ? (entry.current as Record<string, unknown>)
          : {},
      proposed:
        entry.proposed && typeof entry.proposed === "object" && !Array.isArray(entry.proposed)
          ? (entry.proposed as Record<string, unknown>)
          : {},
      ...(parsedProv ? { proposed_provenance: parsedProv } : {}),
    };
  }

  if (Object.keys(fields).length === 0) return null;

  const sourceUrls = Array.isArray(obj.source_urls)
    ? obj.source_urls.filter((u): u is string => typeof u === "string")
    : [];

  return {
    fetched_at: typeof obj.fetched_at === "string" ? obj.fetched_at : null,
    source_urls: sourceUrls,
    fields,
  };
}

function formatValueObject(groupKey: string, obj: Record<string, unknown>): string {
  if (groupKey === "application_fee") {
    const amount = obj.application_fee_amount;
    const currency = obj.application_fee_currency;
    if (amount === null || amount === undefined) return "Not found — add manually";
    return `${String(amount)}${currency ? ` ${String(currency)}` : ""}`;
  }

  if (groupKey === "tuition") {
    const amount = obj.tuition_annual_amount;
    const currency = obj.tuition_currency;
    if (amount === null || amount === undefined) return "Not found — add manually";
    return `${Number(amount).toLocaleString()}${currency ? ` ${String(currency)}` : ""}`;
  }

  if (groupKey === "financial_proof") {
    const amount = obj.financial_proof_amount;
    const currency = obj.financial_proof_currency;
    if (amount === null || amount === undefined) return "Not found — add manually";
    return `${Number(amount).toLocaleString()}${currency ? ` ${String(currency)}` : ""}`;
  }

  if (groupKey === "visa_fee") {
    const amount = obj.visa_fee_amount;
    const currency = obj.visa_fee_currency;
    if (amount === null || amount === undefined) return "Not found — add manually";
    return `${Number(amount).toLocaleString()}${currency ? ` ${String(currency)}` : ""}`;
  }

  if (groupKey === "processing_days") {
    const min = obj.processing_days_min;
    const max = obj.processing_days_max;
    if (min == null && max == null) return "Not found — add manually";
    if (min != null && max != null) return `${String(min)}–${String(max)} days`;
    return `${String(min ?? max)} days`;
  }

  if (groupKey === "city_costs") {
    const ccy = typeof obj.cost_currency === "string" ? obj.cost_currency : "";
    const rows: Array<[string, unknown]> = [
      ["Shared room", obj.rent_shared_room_monthly],
      ["Studio", obj.rent_studio_monthly],
      ["Groceries", obj.groceries_monthly],
      ["Transit pass", obj.transit_pass_monthly],
      ["Insurance", obj.insurance_monthly],
    ];
    const lines = rows.map(
      ([label, val]) =>
        `${label}: ${val == null ? "Not found — add manually" : `${Number(val).toLocaleString()} ${ccy}`.trim()}`
    );
    return lines.join("\n");
  }

  const entries = Object.entries(obj);
  if (entries.length === 0) return "Not found — add manually";

  if (entries.length === 1) {
    const val = entries[0][1];
    if (val === null || val === undefined || val === "") {
      return "Not found — add manually";
    }
    if (typeof val === "boolean") {
      return val ? "Yes" : "No";
    }
    if (Array.isArray(val)) {
      return val.length === 0 ? "None" : JSON.stringify(val, null, 2);
    }
    if (typeof val === "object") {
      return JSON.stringify(val, null, 2);
    }
    return String(val);
  }

  return JSON.stringify(obj, null, 2);
}

export function PendingDiffModal({
  open,
  onClose,
  title,
  table,
  recordId,
  pending,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  table: EditableAiTable;
  recordId: string;
  pending: ParsedPendingUpdate | null;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const entries = pending ? Object.entries(pending.fields) : [];

  function handleResolve(
    decision: "accept" | "dismiss",
    fieldGroupKeys?: string[]
  ) {
    setError(null);
    setActiveKey(fieldGroupKeys?.[0] ?? "ALL");
    startTransition(async () => {
      const res = await resolvePendingUpdate({
        table,
        recordId,
        decision,
        fieldGroupKeys,
      });
      setActiveKey(null);
      if (!res.ok) {
        setError(res.message);
        return;
      }
      router.refresh();
      if (res.data.remainingConflicts === 0) {
        onClose();
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Verified fields are never overwritten silently. Review proposed AI updates before applying."
      maxWidth="max-w-3xl"
    >
      {!pending || entries.length === 0 ? (
        <p className="text-sm text-zinc-400">
          No pending conflicts remain for this record.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {entries.length} verified field group
                {entries.length === 1 ? "" : "s"} staged for approval
                {pending.fetched_at
                  ? ` · fetched ${new Date(pending.fetched_at).toLocaleString()}`
                  : ""}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleResolve("dismiss")}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-black/50 disabled:opacity-50"
              >
                {isPending && activeKey === "ALL" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <X className="h-3 w-3" />
                )}
                <span>Dismiss All</span>
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleResolve("accept")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:opacity-50"
              >
                {isPending && activeKey === "ALL" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
                <span>Approve All</span>
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          <div className="space-y-3">
            {entries.map(([groupKey, diff]) => {
              const label = FIELD_GROUP_LABELS[groupKey] ?? groupKey;
              const currentText = formatValueObject(groupKey, diff.current);
              const proposedText = formatValueObject(groupKey, diff.proposed);
              const busy = isPending && (activeKey === groupKey || activeKey === "ALL");

              return (
                <div
                  key={groupKey}
                  className="rounded-xl border border-white/10 bg-[#09090B] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      {label}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleResolve("dismiss", [groupKey])}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <X className="h-3 w-3" />
                        )}
                        <span>Dismiss</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleResolve("accept", [groupKey])}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}
                        <span>Approve</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-white/10 bg-[#111114] p-3">
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Current (Verified)
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs text-zinc-300">
                        {currentText}
                      </pre>
                    </div>
                    <div className="rounded-lg border border-indigo-500/25 bg-indigo-500/[0.06] p-3">
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-indigo-300">
                        Proposed (AI Grounded)
                      </div>
                      <pre className="whitespace-pre-wrap break-words font-sans text-xs text-zinc-100">
                        {proposedText}
                      </pre>
                      {diff.proposed_provenance && (
                        <div className="mt-2.5 space-y-1 border-t border-indigo-500/20 pt-2 text-[11px] text-indigo-200/80">
                          {Object.entries(diff.proposed_provenance).map(([col, prov]) => (
                            <div key={col} className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded border border-indigo-400/30 bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-medium">
                                {prov.basis === "official_rule" ? "Official Rule" : "Estimate"}
                              </span>
                              <span className="text-zinc-400">{col}</span>
                              {prov.source_date && (
                                <span className="tabular-nums text-zinc-400">
                                  ({prov.source_date})
                                </span>
                              )}
                            </div>
                          ))}
                          <p className="text-[10px] text-zinc-400">
                            Approving updates value and provenance atomically.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {pending.source_urls.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-[#09090B] p-3.5">
              <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Sources Used for Proposed Update
              </div>
              <ul className="space-y-1">
                {pending.source_urls.map((url) => (
                  <li key={url}>
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 break-all text-xs text-indigo-300 hover:text-indigo-200 hover:underline"
                    >
                      <span>{url}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
