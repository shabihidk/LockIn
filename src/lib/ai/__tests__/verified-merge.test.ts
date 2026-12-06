import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_FIELD_GROUPS,
  applyPendingResolution,
  mergeAiUpdate,
} from "../verified-merge";

const U1 = "11111111-1111-4111-8111-111111111111";

describe("mergeAiUpdate & verified-field protection", () => {
  it("stages conflicting verified atomic field group (tuition amount + currency) without overwriting", () => {
    const existingRow = {
      tuition_annual_amount: 12000,
      tuition_currency: "EUR",
      gpa_requirement: "Old GPA rule",
      verified_fields: {
        tuition_annual_amount: { by: U1, at: "2026-12-01T00:00:00Z" },
        tuition_currency: { by: U1, at: "2026-12-01T00:00:00Z" },
      },
      pending_ai_update: null,
    };

    const merged = mergeAiUpdate({
      existingRow,
      incoming: {
        tuition_annual_amount: 14500,
        tuition_currency: "EUR",
        gpa_requirement: "Updated GPA rule",
      },
      fieldGroups: ASSESSMENT_FIELD_GROUPS,
      sourceUrls: ["https://example.edu/fees"],
      fetchedAt: "2026-12-05T12:00:00Z",
    });

    // Verified tuition group MUST NOT be in directUpdates
    expect(merged.directUpdates.tuition_annual_amount).toBeUndefined();
    expect(merged.directUpdates.tuition_currency).toBeUndefined();
    // Unverified gpa_requirement updates directly
    expect(merged.directUpdates.gpa_requirement).toBe("Updated GPA rule");
    // Tuition conflict staged cleanly
    expect(merged.stagedConflictKeys).toEqual(["tuition"]);
    expect(merged.pendingAiUpdate?.fields.tuition).toEqual({
      current: { tuition_annual_amount: 12000, tuition_currency: "EUR" },
      proposed: { tuition_annual_amount: 14500, tuition_currency: "EUR" },
    });
  });

  it("never wipes existing non-null fields when AI returns null", () => {
    const existingRow = {
      tuition_annual_amount: 8000,
      tuition_currency: "GBP",
      english_requirement: "IELTS 7.0",
      verified_fields: {},
      pending_ai_update: null,
    };

    const merged = mergeAiUpdate({
      existingRow,
      incoming: {
        tuition_annual_amount: null,
        tuition_currency: null,
        english_requirement: null,
      },
      fieldGroups: ASSESSMENT_FIELD_GROUPS,
      sourceUrls: ["https://example.ac.uk/admissions"],
      fetchedAt: "2026-12-05T12:00:00Z",
    });

    expect(merged.directUpdates).toEqual({});
    expect(merged.pendingAiUpdate).toBeNull();
  });

  it("accepting a staged conflict updates columns and retains lock; dismissing clears conflict", () => {
    const rowWithConflict = {
      tuition_annual_amount: 12000,
      tuition_currency: "EUR",
      verified_fields: {
        tuition_annual_amount: { by: U1, at: "2026-12-01T00:00:00Z" },
        tuition_currency: { by: U1, at: "2026-12-01T00:00:00Z" },
      },
      pending_ai_update: {
        fetched_at: "2026-12-05T12:00:00Z",
        source_urls: ["https://example.edu/fees"],
        fields: {
          tuition: {
            current: { tuition_annual_amount: 12000, tuition_currency: "EUR" },
            proposed: { tuition_annual_amount: 14500, tuition_currency: "EUR" },
          },
        },
      },
    };

    const accepted = applyPendingResolution({
      existingRow: rowWithConflict,
      fieldGroups: ASSESSMENT_FIELD_GROUPS,
      decision: "accept",
      fieldGroupKeys: ["tuition"],
      userId: U1,
      nowIso: "2026-12-05T13:00:00Z",
    });
    expect(accepted.updates).toEqual({
      tuition_annual_amount: 14500,
      tuition_currency: "EUR",
    });
    expect(accepted.verifiedFields.tuition_annual_amount).toEqual({
      by: U1,
      at: "2026-12-05T13:00:00Z",
    });
    expect(accepted.pendingAiUpdate).toBeNull();

    const dismissed = applyPendingResolution({
      existingRow: rowWithConflict,
      fieldGroups: ASSESSMENT_FIELD_GROUPS,
      decision: "dismiss",
      fieldGroupKeys: ["tuition"],
      userId: U1,
      nowIso: "2026-12-05T13:00:00Z",
    });
    expect(dismissed.updates).toEqual({});
    expect(dismissed.pendingAiUpdate).toBeNull();
  });

  it("preserves field_provenance on verified relocation fields and updates both atomically on accept", () => {
    const relocGroups = [{ key: "psw_duration_months", columns: ["psw_duration_months"] }];
    const existingReloc = {
      psw_duration_months: 18,
      field_provenance: {
        psw_duration_months: { basis: "official_rule", source_date: "2026-01-01" },
      },
      verified_fields: { psw_duration_months: { by: U1, at: "2026-06-01T00:00:00Z" } },
      pending_ai_update: null,
    };

    const merged = mergeAiUpdate({
      existingRow: existingReloc,
      incoming: { psw_duration_months: 24 },
      incomingProvenance: {
        psw_duration_months: { basis: "official_rule", source_date: "2026-11-01" },
      },
      fieldGroups: relocGroups,
      sourceUrls: ["https://gov.example/psw"],
      fetchedAt: "2026-12-05T12:00:00Z",
    });

    expect(merged.nextFieldProvenance?.psw_duration_months).toEqual({
      basis: "official_rule",
      source_date: "2026-01-01",
    });

    const accepted = applyPendingResolution({
      existingRow: { ...existingReloc, pending_ai_update: merged.pendingAiUpdate },
      fieldGroups: relocGroups,
      decision: "accept",
      userId: U1,
      nowIso: "2026-12-05T13:00:00Z",
    });

    expect(accepted.updates.psw_duration_months).toBe(24);
    expect(accepted.fieldProvenance?.psw_duration_months).toEqual({
      basis: "official_rule",
      source_date: "2026-11-01",
    });
  });
});
