import type { Json } from "@/lib/db/types";

export interface FieldGroupSpec {
  key: string;
  columns: readonly string[];
}

export const UNIVERSITY_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  { key: "admissions_url", columns: ["admissions_url"] },
  { key: "portal_type", columns: ["portal_type"] },
  { key: "centralized_portal_name", columns: ["centralized_portal_name"] },
  { key: "intakes", columns: ["intakes"] },
  { key: "application_fee", columns: ["application_fee_amount", "application_fee_currency"] },
] as const;

export const ASSESSMENT_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  { key: "best_matching_programs", columns: ["best_matching_programs"] },
  { key: "tuition_category", columns: ["tuition_category"] },
  { key: "tuition", columns: ["tuition_annual_amount", "tuition_currency"] },
  { key: "gpa_requirement", columns: ["gpa_requirement"] },
  { key: "english_requirement", columns: ["english_requirement"] },
  { key: "nationality_requirement", columns: ["nationality_requirement"] },
  { key: "credential_evaluation", columns: ["credential_evaluation"] },
  { key: "eligibility_tag", columns: ["eligibility_tag"] },
  { key: "eligibility_rationale", columns: ["eligibility_rationale"] },
] as const;

export const PROGRAM_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  { key: "degree_level", columns: ["degree_level"] },
  { key: "field_of_study", columns: ["field_of_study"] },
  { key: "language_of_instruction", columns: ["language_of_instruction"] },
  { key: "duration_months", columns: ["duration_months"] },
  { key: "program_url", columns: ["program_url"] },
] as const;

export const COUNTRY_GUIDE_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  { key: "local_currency", columns: ["local_currency"] },
  { key: "psw_permit_name", columns: ["psw_permit_name"] },
  { key: "psw_duration_months", columns: ["psw_duration_months"] },
  { key: "psw_eligibility", columns: ["psw_eligibility"] },
  { key: "psw_job_search_rules", columns: ["psw_job_search_rules"] },
  { key: "work_hours_term_weekly", columns: ["work_hours_term_weekly"] },
  { key: "work_hours_break_weekly", columns: ["work_hours_break_weekly"] },
  { key: "work_rights_notes", columns: ["work_rights_notes"] },
  { key: "student_wage_hourly_min", columns: ["student_wage_hourly_min"] },
  { key: "student_wage_hourly_typical", columns: ["student_wage_hourly_typical"] },
  { key: "pr_min_years", columns: ["pr_min_years"] },
  { key: "pr_requirements", columns: ["pr_requirements"] },
  { key: "citizenship_min_years", columns: ["citizenship_min_years"] },
  { key: "citizenship_requirements", columns: ["citizenship_requirements"] },
  { key: "dual_citizenship_allowed", columns: ["dual_citizenship_allowed"] },
  { key: "healthcare_summary", columns: ["healthcare_summary"] },
  { key: "dependent_visa_rules", columns: ["dependent_visa_rules"] },
] as const;

export const CITY_GUIDE_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  {
    key: "city_costs",
    columns: [
      "cost_currency",
      "rent_shared_room_monthly",
      "rent_studio_monthly",
      "groceries_monthly",
      "transit_pass_monthly",
      "insurance_monthly",
    ],
  },
  { key: "local_language_for_jobs", columns: ["local_language_for_jobs"] },
  { key: "graduate_job_market", columns: ["graduate_job_market"] },
  { key: "safety_summary", columns: ["safety_summary"] },
  { key: "climate_summary", columns: ["climate_summary"] },
] as const;

export const VISA_ASSESSMENT_FIELD_GROUPS: readonly FieldGroupSpec[] = [
  { key: "student_visa_name", columns: ["student_visa_name"] },
  { key: "visa_rules_summary", columns: ["visa_rules_summary"] },
  {
    key: "financial_proof",
    columns: ["financial_proof_amount", "financial_proof_currency"],
  },
  { key: "financial_proof_period", columns: ["financial_proof_period"] },
  { key: "financial_proof_method", columns: ["financial_proof_method"] },
  { key: "visa_fee", columns: ["visa_fee_amount", "visa_fee_currency"] },
  {
    key: "processing_days",
    columns: ["processing_days_min", "processing_days_max"],
  },
  { key: "required_documents", columns: ["required_documents"] },
  { key: "scholarship_eligibility", columns: ["scholarship_eligibility"] },
] as const;

export type EditableAiTable =
  | "universities"
  | "university_programs"
  | "university_profile_assessments"
  | "country_relocation_guides"
  | "city_relocation_guides"
  | "country_visa_assessments";

export const FIELD_GROUPS_BY_TABLE: Record<
  EditableAiTable,
  readonly FieldGroupSpec[]
> = {
  universities: UNIVERSITY_FIELD_GROUPS,
  university_programs: PROGRAM_FIELD_GROUPS,
  university_profile_assessments: ASSESSMENT_FIELD_GROUPS,
  country_relocation_guides: COUNTRY_GUIDE_FIELD_GROUPS,
  city_relocation_guides: CITY_GUIDE_FIELD_GROUPS,
  country_visa_assessments: VISA_ASSESSMENT_FIELD_GROUPS,
};

export interface VerifiedStamp {
  by: string;
  at: string;
}

export interface PendingFieldConflict {
  current: Record<string, unknown>;
  proposed: Record<string, unknown>;
  proposed_provenance?: Record<string, unknown>;
}

export interface PendingAiUpdate {
  fetched_at: string;
  source_urls: string[];
  fields: Record<string, PendingFieldConflict>;
}

function stableNormalize(val: unknown): unknown {
  if (val === undefined) return null;
  if (val === null || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(stableNormalize);
  const obj = val as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = stableNormalize(obj[key]);
  }
  return sorted;
}

export function deepNormalizedEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(stableNormalize(a)) === JSON.stringify(stableNormalize(b));
}

function pickGroup(
  source: Record<string, unknown>,
  group: FieldGroupSpec
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const col of group.columns) {
    out[col] = source[col];
  }
  return out;
}

function isUndefinedGroup(val: Record<string, unknown>, group: FieldGroupSpec): boolean {
  return group.columns.every((col) => val[col] === undefined);
}

function isNullGroup(val: Record<string, unknown>, group: FieldGroupSpec): boolean {
  return group.columns.every((col) => val[col] === null || val[col] === undefined);
}

function isGroupLocked(
  group: FieldGroupSpec,
  verifiedFields: Record<string, unknown>
): boolean {
  return group.columns.some((col) => Boolean(verifiedFields[col]));
}

export interface MergeAiUpdateParams {
  existingRow: Record<string, unknown>;
  incoming: Record<string, unknown>;
  fieldGroups: readonly FieldGroupSpec[];
  sourceUrls: string[];
  fetchedAt: string;
  incomingProvenance?: Record<string, unknown>;
}

export interface MergeAiUpdateResult {
  directUpdates: Record<string, unknown>;
  pendingAiUpdate: PendingAiUpdate | null;
  nextFieldProvenance?: Record<string, unknown>;
  stagedConflictKeys: string[];
}

export function mergeAiUpdate(params: MergeAiUpdateParams): MergeAiUpdateResult {
  const {
    existingRow,
    incoming,
    fieldGroups,
    sourceUrls,
    fetchedAt,
    incomingProvenance,
  } = params;

  const verifiedFields = ((existingRow.verified_fields as Record<string, unknown> | null) ?? {});
  const existingPending = existingRow.pending_ai_update as PendingAiUpdate | null | undefined;
  const nextPendingFields: Record<string, PendingFieldConflict> = {
    ...(existingPending?.fields ?? {}),
  };

  const hasProvenance =
    incomingProvenance !== undefined || existingRow.field_provenance !== undefined;
  const nextFieldProvenance: Record<string, unknown> | undefined = hasProvenance
    ? { ...((existingRow.field_provenance as Record<string, unknown> | null) ?? {}) }
    : undefined;

  const directUpdates: Record<string, unknown> = {};
  const stagedConflictKeys: string[] = [];

  for (const group of fieldGroups) {
    const incomingVal = pickGroup(incoming, group);
    if (isUndefinedGroup(incomingVal, group)) continue;

    // Fill missing columns in a partial incoming group with null so pairs remain consistent
    const normalizedIncoming: Record<string, unknown> = {};
    for (const col of group.columns) {
      normalizedIncoming[col] = incomingVal[col] ?? null;
    }

    const existingVal = pickGroup(existingRow, group);

    // Zero-wipe invariant: AI returning null NEVER erases an existing non-null value
    if (isNullGroup(normalizedIncoming, group) && !isNullGroup(existingVal, group)) {
      continue;
    }

    const groupProv: Record<string, unknown> = {};
    if (incomingProvenance) {
      for (const col of group.columns) {
        if (incomingProvenance[col] !== undefined) {
          groupProv[col] = incomingProvenance[col];
        }
      }
    }
    const hasGroupProv = Object.keys(groupProv).length > 0;
    const locked = isGroupLocked(group, verifiedFields);

    // No semantic change -> clear any obsolete conflict; update provenance only if unverified
    if (deepNormalizedEqual(existingVal, normalizedIncoming)) {
      delete nextPendingFields[group.key];
      if (!locked && hasGroupProv && nextFieldProvenance) {
        Object.assign(nextFieldProvenance, groupProv);
      }
      continue;
    }

    if (locked) {
      nextPendingFields[group.key] = {
        current: existingVal,
        proposed: normalizedIncoming,
        ...(hasGroupProv ? { proposed_provenance: groupProv } : {}),
      };
      stagedConflictKeys.push(group.key);
    } else {
      Object.assign(directUpdates, normalizedIncoming);
      if (hasGroupProv && nextFieldProvenance) {
        Object.assign(nextFieldProvenance, groupProv);
      }
      delete nextPendingFields[group.key];
    }
  }

  const pendingAiUpdate: PendingAiUpdate | null =
    Object.keys(nextPendingFields).length > 0
      ? {
          fetched_at: fetchedAt,
          source_urls: sourceUrls,
          fields: nextPendingFields,
        }
      : null;

  return {
    directUpdates,
    pendingAiUpdate,
    ...(nextFieldProvenance ? { nextFieldProvenance } : {}),
    stagedConflictKeys,
  };
}

export function applyPendingResolution(params: {
  existingRow: Record<string, unknown>;
  fieldGroups: readonly FieldGroupSpec[];
  decision: "accept" | "dismiss";
  fieldGroupKeys?: string[];
  userId: string;
  nowIso: string;
}): {
  updates: Record<string, unknown>;
  verifiedFields: Record<string, Json>;
  pendingAiUpdate: PendingAiUpdate | null;
  fieldProvenance?: Record<string, unknown>;
} {
  const { existingRow, fieldGroups, decision, fieldGroupKeys, userId, nowIso } = params;
  const verifiedFields: Record<string, Json> = {
    ...((existingRow.verified_fields as Record<string, Json> | null) ?? {}),
  };
  const existingPending = existingRow.pending_ai_update as PendingAiUpdate | null | undefined;
  const remainingFields: Record<string, PendingFieldConflict> = {
    ...(existingPending?.fields ?? {}),
  };

  const fieldProvenance =
    existingRow.field_provenance !== undefined
      ? { ...((existingRow.field_provenance as Record<string, unknown> | null) ?? {}) }
      : undefined;

  const targetKeys = fieldGroupKeys ?? Object.keys(remainingFields);
  const updates: Record<string, unknown> = {};

  for (const key of targetKeys) {
    const conflict = remainingFields[key];
    if (!conflict) continue;

    if (decision === "accept") {
      const group = fieldGroups.find((g) => g.key === key);
      const cols = group ? group.columns : Object.keys(conflict.proposed);
      for (const col of cols) {
        if (col in conflict.proposed) {
          updates[col] = conflict.proposed[col] ?? null;
          verifiedFields[col] = { by: userId, at: nowIso };
        }
      }
      if (fieldProvenance && conflict.proposed_provenance) {
        Object.assign(fieldProvenance, conflict.proposed_provenance);
      }
    }

    delete remainingFields[key];
  }

  const pendingAiUpdate: PendingAiUpdate | null =
    Object.keys(remainingFields).length > 0 && existingPending
      ? {
          fetched_at: existingPending.fetched_at,
          source_urls: existingPending.source_urls,
          fields: remainingFields,
        }
      : null;

  return {
    updates,
    verifiedFields,
    pendingAiUpdate,
    ...(fieldProvenance ? { fieldProvenance } : {}),
  };
}
