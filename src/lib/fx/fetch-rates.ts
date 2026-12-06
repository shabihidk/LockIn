import type { FxFeedSource, FxRateRow } from "./convert";

export const PRIMARY_FX_URL = "https://open.er-api.com/v6/latest/USD";
export const FALLBACK_FX_URL =
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json";

const ISO_CURRENCY_RE = /^[A-Z]{3}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_EXPECTED_CURRENCIES = 50;
const FETCH_TIMEOUT_MS = 10_000;

export type FetchFxResult =
  | {
      ok: true;
      source: FxFeedSource;
      asOf: string;
      fallbackUsed: boolean;
      rates: FxRateRow[];
    }
  | {
      ok: false;
      primaryError: string;
      fallbackError: string;
    };

function todayUtcIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function parsePrimaryAsOf(payload: Record<string, unknown>): string {
  if (typeof payload.time_last_update_unix === "number" && Number.isFinite(payload.time_last_update_unix)) {
    const d = new Date(payload.time_last_update_unix * 1000);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  if (typeof payload.time_last_update_utc === "string") {
    const d = new Date(payload.time_last_update_utc);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }
  return todayUtcIsoDate();
}

function normalizeRateRows(
  rawRates: Record<string, unknown>,
  asOf: string,
  source: FxFeedSource
): FxRateRow[] {
  const map = new Map<string, FxRateRow>();
  for (const [rawCode, rawVal] of Object.entries(rawRates)) {
    const code = rawCode.trim().toUpperCase();
    if (!ISO_CURRENCY_RE.test(code)) continue;
    const rate = typeof rawVal === "number" ? rawVal : Number(rawVal);
    if (!Number.isFinite(rate) || rate <= 0) continue;
    map.set(code, {
      currency: code,
      rate_per_usd: rate,
      as_of: asOf,
      source,
    });
  }
  map.set("USD", {
    currency: "USD",
    rate_per_usd: 1,
    as_of: asOf,
    source,
  });
  return Array.from(map.values());
}

async function fetchPrimary(fetchFn: typeof fetch): Promise<{
  asOf: string;
  rates: FxRateRow[];
}> {
  const res = await fetchFn(PRIMARY_FX_URL, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Primary FX HTTP ${res.status}`);
  }
  const payload = (await res.json()) as Record<string, unknown>;
  if (
    !payload ||
    typeof payload !== "object" ||
    payload.result !== "success" ||
    !payload.rates ||
    typeof payload.rates !== "object" ||
    Array.isArray(payload.rates)
  ) {
    throw new Error("Primary FX payload invalid");
  }

  const asOf = parsePrimaryAsOf(payload);
  const rates = normalizeRateRows(
    payload.rates as Record<string, unknown>,
    asOf,
    "open.er-api.com"
  );
  if (rates.length < MIN_EXPECTED_CURRENCIES) {
    throw new Error(`Primary FX returned too few currencies (${rates.length})`);
  }
  return { asOf, rates };
}

async function fetchFallback(fetchFn: typeof fetch): Promise<{
  asOf: string;
  rates: FxRateRow[];
}> {
  const res = await fetchFn(FALLBACK_FX_URL, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Fallback FX HTTP ${res.status}`);
  }
  const payload = (await res.json()) as Record<string, unknown>;
  if (
    !payload ||
    typeof payload !== "object" ||
    !payload.usd ||
    typeof payload.usd !== "object" ||
    Array.isArray(payload.usd)
  ) {
    throw new Error("Fallback FX payload invalid");
  }

  const rawDate = typeof payload.date === "string" ? payload.date.trim() : "";
  const asOf = ISO_DATE_RE.test(rawDate) ? rawDate : todayUtcIsoDate();
  const rates = normalizeRateRows(
    payload.usd as Record<string, unknown>,
    asOf,
    "fawazahmed0/currency-api"
  );
  if (rates.length < MIN_EXPECTED_CURRENCIES) {
    throw new Error(`Fallback FX returned too few currencies (${rates.length})`);
  }
  return { asOf, rates };
}

export async function fetchUsdFxRates(
  fetchFn: typeof fetch = fetch
): Promise<FetchFxResult> {
  let primaryError = "Unknown primary error";
  try {
    const primary = await fetchPrimary(fetchFn);
    return {
      ok: true,
      source: "open.er-api.com",
      asOf: primary.asOf,
      fallbackUsed: false,
      rates: primary.rates,
    };
  } catch (err) {
    primaryError = err instanceof Error ? err.message : String(err);
  }

  let fallbackError = "Unknown fallback error";
  try {
    const fallback = await fetchFallback(fetchFn);
    return {
      ok: true,
      source: "fawazahmed0/currency-api",
      asOf: fallback.asOf,
      fallbackUsed: true,
      rates: fallback.rates,
    };
  } catch (err) {
    fallbackError = err instanceof Error ? err.message : String(err);
  }

  return {
    ok: false,
    primaryError,
    fallbackError,
  };
}
