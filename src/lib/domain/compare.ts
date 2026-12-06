import type { ApplicationStatus, Json } from "@/lib/db/types";
import { convertCurrency, type FxRateMap } from "@/lib/fx/convert";

export interface CityMonthlyTotals {
  currency: string | null;
  sharedTotal: number | null;
  studioTotal: number | null;
}

export function computeCityMonthlyTotals(
  guide: {
    cost_currency: string | null;
    rent_shared_room_monthly: number | null;
    rent_studio_monthly: number | null;
    groceries_monthly: number | null;
    transit_pass_monthly: number | null;
    insurance_monthly: number | null;
  } | null
): CityMonthlyTotals {
  if (!guide || !guide.cost_currency) {
    return { currency: null, sharedTotal: null, studioTotal: null };
  }

  const baseItems = [
    guide.groceries_monthly,
    guide.transit_pass_monthly,
    guide.insurance_monthly,
  ].filter((v): v is number => v != null && Number.isFinite(v));

  const sharedTotal =
    guide.rent_shared_room_monthly != null
      ? guide.rent_shared_room_monthly + baseItems.reduce((a, b) => a + b, 0)
      : null;

  const studioTotal =
    guide.rent_studio_monthly != null
      ? guide.rent_studio_monthly + baseItems.reduce((a, b) => a + b, 0)
      : null;

  return {
    currency: guide.cost_currency,
    sharedTotal,
    studioTotal,
  };
}

export interface TuitionEntryInput {
  userId: string;
  status: ApplicationStatus | null;
  annualTuition: number | null;
  currency: string | null;
}

export interface CombinedTuitionResult {
  combinedConverted: number | null;
  targetCurrency: string;
  activeApplicants: number;
  convertedCount: number;
  missingTuitionCount: number;
  partial: boolean;
  rateMissing: boolean;
  asOf: string | null;
}

export function computeCombinedAnnualTuition(params: {
  entries: TuitionEntryInput[];
  targetCurrency: string;
  fxRates: FxRateMap;
}): CombinedTuitionResult {
  const { entries, targetCurrency, fxRates } = params;
  const active = entries.filter((e) => e.status !== "not_applying");

  let total = 0;
  let convertedCount = 0;
  let missingTuitionCount = 0;
  let rateMissing = false;
  let oldestAsOf: string | null = null;

  for (const entry of active) {
    if (entry.annualTuition == null || !entry.currency) {
      missingTuitionCount += 1;
      continue;
    }
    const conv = convertCurrency(
      entry.annualTuition,
      entry.currency,
      targetCurrency,
      fxRates
    );
    if (conv.rateMissing || conv.convertedAmount === null) {
      rateMissing = true;
      missingTuitionCount += 1;
      continue;
    }
    total += conv.convertedAmount;
    convertedCount += 1;
    if (conv.asOf && (!oldestAsOf || conv.asOf < oldestAsOf)) {
      oldestAsOf = conv.asOf;
    }
  }

  return {
    combinedConverted: convertedCount > 0 ? total : null,
    targetCurrency: targetCurrency.toUpperCase(),
    activeApplicants: active.length,
    convertedCount,
    missingTuitionCount,
    partial: convertedCount > 0 && missingTuitionCount > 0,
    rateMissing,
    asOf: oldestAsOf,
  };
}

const GUIDE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days
const SOURCE_MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000; // 12 months

export function isRelocationGuideStale(
  lastFetchedAt: string | null | undefined,
  fieldProvenance?: Json | null,
  nowDate = new Date()
): { stale: boolean; reason: string | null } {
  const nowMs = nowDate.getTime();
  if (lastFetchedAt) {
    const fetchedMs = Date.parse(lastFetchedAt);
    if (!Number.isNaN(fetchedMs) && nowMs - fetchedMs > GUIDE_MAX_AGE_MS) {
      return { stale: true, reason: "Guide older than 180 days" };
    }
  }

  if (fieldProvenance && typeof fieldProvenance === "object" && !Array.isArray(fieldProvenance)) {
    for (const val of Object.values(fieldProvenance)) {
      if (!val || typeof val !== "object" || Array.isArray(val)) continue;
      const sourceDate = (val as Record<string, unknown>).source_date;
      if (typeof sourceDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sourceDate)) {
        const srcMs = Date.parse(`${sourceDate}T00:00:00Z`);
        if (!Number.isNaN(srcMs) && nowMs - srcMs > SOURCE_MAX_AGE_MS) {
          return { stale: true, reason: "Source rule older than 12 months" };
        }
      }
    }
  }

  return { stale: false, reason: null };
}

export function isVisaAssessmentStale(params: {
  assessment: {
    passport_country_id: string | null;
    profile_version_used: number | null;
    last_fetched_at: string | null;
    field_provenance?: Json | null;
  };
  profile: {
    passport_country_id: string | null;
    profile_version: number;
  };
  nowDate?: Date;
}): { stale: boolean; reason: string | null } {
  const { assessment, profile, nowDate = new Date() } = params;

  if ((assessment.passport_country_id ?? null) !== (profile.passport_country_id ?? null)) {
    return { stale: true, reason: "Passport updated since last fetch" };
  }

  if (
    assessment.profile_version_used != null &&
    assessment.profile_version_used < profile.profile_version
  ) {
    return { stale: true, reason: "Profile updated since last fetch" };
  }

  return isRelocationGuideStale(
    assessment.last_fetched_at,
    assessment.field_provenance,
    nowDate
  );
}
