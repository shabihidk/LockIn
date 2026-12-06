export type FxFeedSource = "open.er-api.com" | "fawazahmed0/currency-api";

export interface FxRateRow {
  currency: string;
  rate_per_usd: number;
  as_of: string;
  source: FxFeedSource;
}

export type FxRateMap = Record<string, FxRateRow>;

export interface ConvertedMoney {
  originalAmount: number;
  originalCurrency: string;
  convertedAmount: number | null;
  targetCurrency: string;
  asOf: string | null;
  source: FxFeedSource | null;
  rateMissing: boolean;
}

export interface FxAttribution {
  linkText: string;
  linkHref: string;
  asOfText: string | null;
}

function normalizeCurrencyCode(code: string): string {
  return code.trim().toUpperCase();
}

export function buildFxRateMap(rows: readonly FxRateRow[]): FxRateMap {
  const map: FxRateMap = {};
  for (const row of rows) {
    const code = normalizeCurrencyCode(row.currency);
    if (!/^[A-Z]{3}$/.test(code)) continue;
    if (!Number.isFinite(row.rate_per_usd) || row.rate_per_usd <= 0) continue;
    map[code] = {
      currency: code,
      rate_per_usd: Number(row.rate_per_usd),
      as_of: row.as_of,
      source: row.source,
    };
  }
  return map;
}

function resolveRateEntry(
  code: string,
  rates: FxRateMap
): FxRateRow | null {
  const entry = rates[code];
  if (entry && Number.isFinite(entry.rate_per_usd) && entry.rate_per_usd > 0) {
    return entry;
  }
  if (code === "USD") {
    const meta = getLatestFxMeta(rates);
    return {
      currency: "USD",
      rate_per_usd: 1,
      as_of: meta.asOf ?? "",
      source: meta.source ?? "open.er-api.com",
    };
  }
  return null;
}

export function getLatestFxMeta(rates: FxRateMap): {
  asOf: string | null;
  source: FxFeedSource | null;
} {
  let latestAsOf: string | null = null;
  let source: FxFeedSource | null = null;

  for (const row of Object.values(rates)) {
    if (!row.as_of) continue;
    if (!latestAsOf || row.as_of > latestAsOf) {
      latestAsOf = row.as_of;
      source = row.source;
    }
  }
  return { asOf: latestAsOf, source };
}

export function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: FxRateMap
): ConvertedMoney {
  const from = normalizeCurrencyCode(fromCurrency);
  const to = normalizeCurrencyCode(toCurrency);

  if (!Number.isFinite(amount)) {
    return {
      originalAmount: amount,
      originalCurrency: from,
      convertedAmount: null,
      targetCurrency: to,
      asOf: null,
      source: null,
      rateMissing: true,
    };
  }

  if (from === to) {
    const entry = rates[from];
    const meta = entry
      ? { asOf: entry.as_of || null, source: entry.source }
      : getLatestFxMeta(rates);
    return {
      originalAmount: amount,
      originalCurrency: from,
      convertedAmount: amount,
      targetCurrency: to,
      asOf: meta.asOf,
      source: meta.source,
      rateMissing: false,
    };
  }

  const fromEntry = resolveRateEntry(from, rates);
  const toEntry = resolveRateEntry(to, rates);

  if (!fromEntry || !toEntry) {
    return {
      originalAmount: amount,
      originalCurrency: from,
      convertedAmount: null,
      targetCurrency: to,
      asOf: null,
      source: null,
      rateMissing: true,
    };
  }

  const convertedAmount = (amount / fromEntry.rate_per_usd) * toEntry.rate_per_usd;
  const dates = [fromEntry.as_of, toEntry.as_of].filter(Boolean).sort();
  const asOf = dates[0] ?? null;
  const source =
    from === "USD" ? toEntry.source : to === "USD" ? fromEntry.source : toEntry.source;

  return {
    originalAmount: amount,
    originalCurrency: from,
    convertedAmount,
    targetCurrency: to,
    asOf,
    source,
    rateMissing: false,
  };
}

export function formatCurrencyAmount(
  amount: number,
  currency: string,
  opts?: { maximumFractionDigits?: number; locale?: string }
): string {
  const code = normalizeCurrencyCode(currency);
  const maxDigits = opts?.maximumFractionDigits ?? (Math.abs(amount) >= 100 ? 0 : 2);
  try {
    return new Intl.NumberFormat(opts?.locale ?? "en-US", {
      style: "currency",
      currency: code,
      maximumFractionDigits: maxDigits,
      minimumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("en-US", { maximumFractionDigits: maxDigits })} ${code}`;
  }
}

export function formatFxAttribution(
  asOf: string | null,
  source?: FxFeedSource | null
): FxAttribution {
  const asOfText = asOf ? `as of ${asOf}` : null;
  if (source === "fawazahmed0/currency-api") {
    return {
      linkText: "Rates via fawazahmed0/currency-api",
      linkHref: "https://github.com/fawazahmed0/currency-api",
      asOfText,
    };
  }
  return {
    linkText: "Rates By Exchange Rate API",
    linkHref: "https://www.exchangerate-api.com",
    asOfText,
  };
}
