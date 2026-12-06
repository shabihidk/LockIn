import { describe, expect, it } from "vitest";
import { buildFxRateMap } from "@/lib/fx/convert";
import {
  getDeadlineUrgency,
  getUpcomingDeadlineAlerts,
} from "../applications";
import {
  computeCityMonthlyTotals,
  computeCombinedAnnualTuition,
  isRelocationGuideStale,
  isVisaAssessmentStale,
} from "../compare";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";

const FX_RATES = buildFxRateMap([
  { currency: "USD", rate_per_usd: 1, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "EUR", rate_per_usd: 0.92, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "GBP", rate_per_usd: 0.79, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "PKR", rate_per_usd: 278.5, as_of: "2026-12-06", source: "open.er-api.com" },
]);

describe("Deadline urgency & alerts (Not Applying invariant)", () => {
  const now = new Date(2026, 11, 6); // 2026-12-06 local

  it("never triggers deadline countdowns or alerts for not_applying or completed tracks", () => {
    expect(getDeadlineUrgency("2026-12-10", "not_applying", now)).toBeNull();
    expect(getDeadlineUrgency("2026-12-10", "submitted", now)).toBeNull();
    expect(getDeadlineUrgency("2026-12-10", "offer_received", now)).toBeNull();
    expect(getDeadlineUrgency("2026-12-10", "rejected", now)).toBeNull();

    const alerts = getUpcomingDeadlineAlerts(
      [
        {
          id: "a1",
          universityName: "Excluded University",
          status: "not_applying",
          deadline: "2026-12-08",
        },
        {
          id: "a2",
          universityName: "Submitted University",
          status: "submitted",
          deadline: "2026-12-07",
        },
        {
          id: "a3",
          universityName: "Active Soon University",
          status: "in_progress",
          deadline: "2026-12-12",
        },
        {
          id: "a4",
          universityName: "Overdue Active University",
          status: "researching",
          deadline: "2026-12-04",
        },
      ],
      30,
      now
    );

    expect(alerts.map((a) => a.id)).toEqual(["a4", "a3"]);
    expect(alerts[0].urgency).toEqual({
      daysLeft: -2,
      tone: "overdue",
      label: "Overdue by 2d",
    });
    expect(alerts[1].urgency).toEqual({
      daysLeft: 6,
      tone: "critical",
      label: "6d left",
    });
  });
});

describe("Comparison Matrix helpers (zero fabrication + FX)", () => {
  it("excludes Not Applying from combined tuition and converts cross-currencies to reference currency", () => {
    const res = computeCombinedAnnualTuition({
      entries: [
        { userId: U1, status: "in_progress", annualTuition: 12000, currency: "EUR" },
        { userId: U2, status: "not_applying", annualTuition: 20000, currency: "GBP" },
      ],
      targetCurrency: "PKR",
      fxRates: FX_RATES,
    });

    expect(res.activeApplicants).toBe(1);
    expect(res.convertedCount).toBe(1);
    expect(res.partial).toBe(false);
    expect(res.combinedConverted).toBeCloseTo((12000 / 0.92) * 278.5, 2);

    const bothActive = computeCombinedAnnualTuition({
      entries: [
        { userId: U1, status: "in_progress", annualTuition: 12000, currency: "EUR" },
        { userId: U2, status: "researching", annualTuition: 15000, currency: "GBP" },
      ],
      targetCurrency: "PKR",
      fxRates: FX_RATES,
    });
    expect(bothActive.activeApplicants).toBe(2);
    expect(bothActive.convertedCount).toBe(2);
    expect(bothActive.combinedConverted).toBeCloseTo(
      (12000 / 0.92) * 278.5 + (15000 / 0.79) * 278.5,
      2
    );
  });

  it("never fabricates 0 when tuition or city costs are null", () => {
    const missingTuition = computeCombinedAnnualTuition({
      entries: [
        { userId: U1, status: "not_started", annualTuition: null, currency: null },
      ],
      targetCurrency: "USD",
      fxRates: FX_RATES,
    });
    expect(missingTuition.combinedConverted).toBeNull();
    expect(missingTuition.missingTuitionCount).toBe(1);

    const partialTuition = computeCombinedAnnualTuition({
      entries: [
        { userId: U1, status: "not_started", annualTuition: 10000, currency: "EUR" },
        { userId: U2, status: "researching", annualTuition: null, currency: null },
      ],
      targetCurrency: "USD",
      fxRates: FX_RATES,
    });
    expect(partialTuition.partial).toBe(true);
    expect(partialTuition.combinedConverted).toBeCloseTo(10000 / 0.92, 2);

    expect(computeCityMonthlyTotals(null)).toEqual({
      currency: null,
      sharedTotal: null,
      studioTotal: null,
    });
    expect(
      computeCityMonthlyTotals({
        cost_currency: null,
        rent_shared_room_monthly: 700,
        rent_studio_monthly: null,
        groceries_monthly: 300,
        transit_pass_monthly: null,
        insurance_monthly: null,
      })
    ).toEqual({
      currency: null,
      sharedTotal: null,
      studioTotal: null,
    });
    expect(
      computeCityMonthlyTotals({
        cost_currency: "EUR",
        rent_shared_room_monthly: 750,
        rent_studio_monthly: 1350,
        groceries_monthly: 300,
        transit_pass_monthly: 49,
        insurance_monthly: 140,
      })
    ).toEqual({
      currency: "EUR",
      sharedTotal: 1239,
      studioTotal: 1839,
    });
  });

  it("flags relocation guides and visa assessments stale on passport/profile changes or age > 180d", () => {
    const now = new Date("2026-12-06T00:00:00Z");

    expect(
      isRelocationGuideStale("2026-10-01T00:00:00Z", null, now).stale
    ).toBe(false);
    expect(
      isRelocationGuideStale("2026-01-01T00:00:00Z", null, now).stale
    ).toBe(true);
    expect(
      isRelocationGuideStale(
        "2026-11-01T00:00:00Z",
        { psw_duration_months: { source_date: "2025-01-01" } },
        now
      ).stale
    ).toBe(true);

    expect(
      isVisaAssessmentStale({
        assessment: {
          passport_country_id: "PK",
          profile_version_used: 2,
          last_fetched_at: "2026-11-15T00:00:00Z",
        },
        profile: { passport_country_id: "CA", profile_version: 2 },
        nowDate: now,
      }).stale
    ).toBe(true);

    expect(
      isVisaAssessmentStale({
        assessment: {
          passport_country_id: "PK",
          profile_version_used: 1,
          last_fetched_at: "2026-11-15T00:00:00Z",
        },
        profile: { passport_country_id: "PK", profile_version: 2 },
        nowDate: now,
      }).stale
    ).toBe(true);

    expect(
      isVisaAssessmentStale({
        assessment: {
          passport_country_id: "PK",
          profile_version_used: 2,
          last_fetched_at: "2026-11-15T00:00:00Z",
        },
        profile: { passport_country_id: "PK", profile_version: 2 },
        nowDate: now,
      }).stale
    ).toBe(false);
  });
});
