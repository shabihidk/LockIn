import { describe, expect, it } from "vitest";
import { salvageCityScan, salvageRelocation } from "../partial-parse";
import {
  CityGuidePayloadSchema,
  VisaAssessmentPayloadSchema,
} from "../schemas/relocation";
import {
  CITY_GUIDE_FIELD_GROUPS,
  COUNTRY_GUIDE_FIELD_GROUPS,
  VISA_ASSESSMENT_FIELD_GROUPS,
  applyPendingResolution,
  mergeAiUpdate,
} from "../verified-merge";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const HALLUCINATED = "99999999-9999-4999-8999-999999999999";

describe("Contract D schemas & partial-parse salvage", () => {
  it("enforces all 4 Contract D .refine() constraints", () => {
    const baseCity = {
      cost_currency: null,
      rent_shared_room_monthly: 750,
      rent_studio_monthly: null,
      groceries_monthly: null,
      transit_pass_monthly: null,
      insurance_monthly: null,
      local_language_for_jobs: "English",
      graduate_job_market: "Strong",
      safety_summary: "Safe",
      climate_summary: "Temperate",
      field_provenance: {},
      source_urls: ["https://example.edu/living"],
    };
    expect(CityGuidePayloadSchema.safeParse(baseCity).success).toBe(false);

    const baseVisa = {
      user_id: U1,
      student_visa_name: "Type D",
      visa_rules_summary: "Apply at embassy",
      financial_proof_amount: 11904,
      financial_proof_currency: null,
      financial_proof_period: "per year",
      financial_proof_method: "Blocked account",
      visa_fee_amount: 75,
      visa_fee_currency: "EUR",
      processing_days_min: 30,
      processing_days_max: 90,
      required_documents: ["Passport"],
      scholarship_eligibility: "DAAD",
      field_provenance: {},
      source_urls: ["https://gov.example/visa"],
    };
    // Refine #2: financial_proof_amount without currency
    expect(VisaAssessmentPayloadSchema.safeParse(baseVisa).success).toBe(false);

    // Refine #3: visa_fee_amount without currency
    expect(
      VisaAssessmentPayloadSchema.safeParse({
        ...baseVisa,
        financial_proof_currency: "EUR",
        visa_fee_currency: null,
      }).success
    ).toBe(false);

    // Refine #4: processing_days_min > max
    expect(
      VisaAssessmentPayloadSchema.safeParse({
        ...baseVisa,
        financial_proof_currency: "EUR",
        processing_days_min: 120,
        processing_days_max: 30,
      }).success
    ).toBe(false);
  });

  it("drops city_costs atomically when cost_currency is missing while preserving city text fields", () => {
    const res = salvageRelocation(
      {
        city: {
          cost_currency: null,
          rent_shared_room_monthly: 700,
          rent_studio_monthly: 1200,
          groceries_monthly: 300,
          transit_pass_monthly: 49,
          insurance_monthly: 140,
          local_language_for_jobs: "German B1",
          graduate_job_market: "Tech hub",
          safety_summary: "Safe",
          climate_summary: "Cold winters",
          field_provenance: {
            rent_shared_room_monthly: {
              basis: "estimate",
              source_urls: ["https://example.org/rent"],
              source_date: null,
            },
            safety_summary: {
              basis: "estimate",
              source_urls: ["https://example.org/safety"],
              source_date: "2026-01-10",
            },
            bad_entry: {
              basis: "official_rule",
              source_urls: ["http://insecure.example.com"],
              source_date: null,
            },
          },
          source_urls: ["https://example.org/living"],
        },
      },
      [U1, U2],
      "city",
      true
    );

    expect(res.status).toBe("partial");
    expect(res.droppedFields).toContain("city.city_costs");
    expect(res.droppedFields).toContain("city.field_provenance.bad_entry");
    expect(res.data?.city?.cost_currency).toBeUndefined();
    expect(res.data?.city?.rent_shared_room_monthly).toBeUndefined();
    expect(res.data?.city?.field_provenance.rent_shared_room_monthly).toBeUndefined();
    expect(res.data?.city?.local_language_for_jobs).toBe("German B1");
    expect(res.data?.city?.field_provenance.safety_summary).toEqual({
      basis: "estimate",
      source_urls: ["https://example.org/safety"],
      source_date: "2026-01-10",
    });
  });

  it("drops invalid visa atomic pairs (financial_proof, visa_fee, processing_days) and strips hallucinated user_id", () => {
    const res = salvageRelocation(
      {
        visa_assessments: [
          {
            user_id: HALLUCINATED,
            student_visa_name: "Fake Visa",
            required_documents: ["Passport"],
            field_provenance: {},
            source_urls: ["https://gov.example/visa"],
          },
          {
            user_id: U1,
            student_visa_name: "National Study Visa",
            visa_rules_summary: "Apply before travel",
            financial_proof_amount: 11904,
            financial_proof_currency: null, // violates financial_proof pair
            visa_fee_amount: 75,
            visa_fee_currency: "EUR", // valid pair
            processing_days_min: 90,
            processing_days_max: 30, // violates min <= max
            required_documents: ["Passport", ""], // empty string dropped
            scholarship_eligibility: "DAAD",
            field_provenance: {
              financial_proof_amount: {
                basis: "official_rule",
                source_urls: ["https://gov.example/visa"],
                source_date: "2026-01-01",
              },
              visa_fee_amount: {
                basis: "official_rule",
                source_urls: ["https://gov.example/visa"],
                source_date: "2026-01-01",
              },
              processing_days_min: {
                basis: "official_rule",
                source_urls: ["https://gov.example/visa"],
                source_date: "2026-01-01",
              },
            },
            source_urls: ["https://gov.example/visa"],
          },
        ],
      },
      [U1, U2],
      "visa",
      false
    );

    expect(res.status).toBe("partial");
    expect(res.droppedFields).toContain("visa_assessments[0].user_id");
    expect(res.droppedFields).toContain("visa_assessments[1].financial_proof");
    expect(res.droppedFields).toContain("visa_assessments[1].processing_days");
    expect(res.droppedFields).toContain("visa_assessments[1].required_documents[1]");

    expect(res.data?.visa_assessments).toHaveLength(1);
    const saved = res.data?.visa_assessments?.[0];
    expect(saved?.user_id).toBe(U1);
    expect(saved?.visa_fee_amount).toBe(75);
    expect(saved?.visa_fee_currency).toBe("EUR");
    expect(saved?.financial_proof_amount).toBeUndefined();
    expect(saved?.processing_days_min).toBeUndefined();
    expect(saved?.required_documents).toEqual(["Passport"]);
    expect(saved?.field_provenance.financial_proof_amount).toBeUndefined();
    expect(saved?.field_provenance.processing_days_min).toBeUndefined();
    expect(saved?.field_provenance.visa_fee_amount).toBeDefined();
  });

  it("aborts salvageRelocation when zero valid sections survive", () => {
    const res = salvageRelocation(
      {
        country: {
          psw_duration_months: 18,
          field_provenance: {},
          source_urls: [],
        },
      },
      [U1],
      "country",
      false
    );
    expect(res.status).toBe("failed");
    expect(res.data).toBeNull();
  });

  it("salvages CityScan candidates with malformed optional URLs while rejecting missing top-level source_urls", () => {
    const partial = salvageCityScan({
      candidates: [
        {
          name: "Constructor University",
          aliases: ["Jacobs University"],
          institution_kind: "research_university",
          website_url: "http://not-https.edu", // invalid https -> salvaged to null
          admissions_url: "https://constructor.university/admission-aid",
          city_name: "Bremen",
          country_id: "de",
          source_urls: ["https://constructor.university/admission-aid"],
        },
      ],
      source_urls: ["https://constructor.university/admission-aid"],
    });

    expect(partial.status).toBe("partial");
    expect(partial.droppedFields).toEqual(["candidates[0].website_url"]);
    expect(partial.data?.candidates[0]).toMatchObject({
      name: "Constructor University",
      website_url: null,
      admissions_url: "https://constructor.university/admission-aid",
      country_id: "DE",
    });

    const failed = salvageCityScan({
      candidates: [],
      source_urls: [],
    });
    expect(failed.status).toBe("failed");
    expect(failed.data).toBeNull();
  });
});

describe("Provenance-aware mergeAiUpdate & applyPendingResolution", () => {
  it("preserves verified city_costs and field_provenance while staging proposed_provenance, then commits atomically on accept", () => {
    const existingCity = {
      cost_currency: "EUR",
      rent_shared_room_monthly: 700,
      rent_studio_monthly: 1200,
      groceries_monthly: 300,
      transit_pass_monthly: 38,
      insurance_monthly: 140,
      safety_summary: "Old safety note",
      field_provenance: {
        rent_shared_room_monthly: {
          basis: "estimate",
          source_urls: ["https://old.example/rent"],
          source_date: "2026-01-01",
        },
        safety_summary: {
          basis: "estimate",
          source_urls: ["https://old.example/safety"],
          source_date: "2026-01-01",
        },
      },
      verified_fields: {
        cost_currency: { by: U1, at: "2026-05-01T00:00:00Z" },
        rent_shared_room_monthly: { by: U1, at: "2026-05-01T00:00:00Z" },
      },
      pending_ai_update: null,
    };

    const incomingProv = {
      rent_shared_room_monthly: {
        basis: "official_rule",
        source_urls: ["https://new.example/dorm"],
        source_date: "2026-11-01",
      },
      safety_summary: {
        basis: "official_rule",
        source_urls: ["https://new.example/safety"],
        source_date: "2026-11-01",
      },
    };

    const merged = mergeAiUpdate({
      existingRow: existingCity,
      incoming: {
        cost_currency: "EUR",
        rent_shared_room_monthly: 780,
        rent_studio_monthly: 1350,
        groceries_monthly: 320,
        transit_pass_monthly: 49,
        insurance_monthly: 145,
        safety_summary: "Updated safety note",
      },
      incomingProvenance: incomingProv,
      fieldGroups: CITY_GUIDE_FIELD_GROUPS,
      sourceUrls: ["https://new.example/dorm"],
      fetchedAt: "2026-12-06T10:00:00Z",
    });

    // Verified atomic group city_costs is NOT overwritten directly
    expect(merged.directUpdates.rent_shared_room_monthly).toBeUndefined();
    expect(merged.directUpdates.cost_currency).toBeUndefined();
    // Unverified safety_summary updates directly along with its provenance
    expect(merged.directUpdates.safety_summary).toBe("Updated safety note");
    expect(merged.nextFieldProvenance?.safety_summary).toEqual(incomingProv.safety_summary);
    // Verified field_provenance preserved
    expect(merged.nextFieldProvenance?.rent_shared_room_monthly).toEqual(
      existingCity.field_provenance.rent_shared_room_monthly
    );
    // Staged conflict carries proposed_provenance
    expect(merged.stagedConflictKeys).toEqual(["city_costs"]);
    expect(merged.pendingAiUpdate?.fields.city_costs.proposed_provenance).toEqual({
      rent_shared_room_monthly: incomingProv.rent_shared_room_monthly,
    });

    // Dismissing leaves values, lock, and field_provenance untouched
    const dismissed = applyPendingResolution({
      existingRow: {
        ...existingCity,
        field_provenance: merged.nextFieldProvenance,
        pending_ai_update: merged.pendingAiUpdate,
      },
      fieldGroups: CITY_GUIDE_FIELD_GROUPS,
      decision: "dismiss",
      fieldGroupKeys: ["city_costs"],
      userId: U2,
      nowIso: "2026-12-06T11:00:00Z",
    });
    expect(dismissed.updates).toEqual({});
    expect(dismissed.fieldProvenance?.rent_shared_room_monthly).toEqual(
      existingCity.field_provenance.rent_shared_room_monthly
    );
    expect(dismissed.pendingAiUpdate).toBeNull();

    // Accepting updates all 6 columns AND field_provenance atomically, retaining lock
    const accepted = applyPendingResolution({
      existingRow: {
        ...existingCity,
        field_provenance: merged.nextFieldProvenance,
        pending_ai_update: merged.pendingAiUpdate,
      },
      fieldGroups: CITY_GUIDE_FIELD_GROUPS,
      decision: "accept",
      fieldGroupKeys: ["city_costs"],
      userId: U2,
      nowIso: "2026-12-06T11:00:00Z",
    });
    expect(accepted.updates).toEqual({
      cost_currency: "EUR",
      rent_shared_room_monthly: 780,
      rent_studio_monthly: 1350,
      groceries_monthly: 320,
      transit_pass_monthly: 49,
      insurance_monthly: 145,
    });
    expect(accepted.fieldProvenance?.rent_shared_room_monthly).toEqual(
      incomingProv.rent_shared_room_monthly
    );
    expect(accepted.verifiedFields.rent_shared_room_monthly).toEqual({
      by: U2,
      at: "2026-12-06T11:00:00Z",
    });
    expect(accepted.pendingAiUpdate).toBeNull();
  });

  it("never wipes existing non-null relocation fields when AI returns null", () => {
    const existingCountry = {
      psw_duration_months: 18,
      psw_permit_name: "Jobseeker Permit",
      field_provenance: {},
      verified_fields: {},
      pending_ai_update: null,
    };
    const merged = mergeAiUpdate({
      existingRow: existingCountry,
      incoming: { psw_duration_months: null, psw_permit_name: null },
      fieldGroups: COUNTRY_GUIDE_FIELD_GROUPS,
      sourceUrls: ["https://gov.example/psw"],
      fetchedAt: "2026-12-06T10:00:00Z",
    });
    expect(merged.directUpdates).toEqual({});
    expect(merged.pendingAiUpdate).toBeNull();

    const existingVisa = {
      financial_proof_amount: 11904,
      financial_proof_currency: "EUR",
      field_provenance: {},
      verified_fields: {},
      pending_ai_update: null,
    };
    const visaMerged = mergeAiUpdate({
      existingRow: existingVisa,
      incoming: { financial_proof_amount: null, financial_proof_currency: null },
      fieldGroups: VISA_ASSESSMENT_FIELD_GROUPS,
      sourceUrls: ["https://gov.example/visa"],
      fetchedAt: "2026-12-06T10:00:00Z",
    });
    expect(visaMerged.directUpdates).toEqual({});
  });
});
