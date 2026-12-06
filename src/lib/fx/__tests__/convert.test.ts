import { describe, expect, it, vi } from "vitest";
import {
  buildFxRateMap,
  convertCurrency,
  formatCurrencyAmount,
  formatFxAttribution,
} from "../convert";
import {
  FALLBACK_FX_URL,
  PRIMARY_FX_URL,
  fetchUsdFxRates,
} from "../fetch-rates";

const SAMPLE_RATES = buildFxRateMap([
  { currency: "USD", rate_per_usd: 1, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "EUR", rate_per_usd: 0.92, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "GBP", rate_per_usd: 0.79, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "PKR", rate_per_usd: 278.5, as_of: "2026-12-06", source: "open.er-api.com" },
  { currency: "AED", rate_per_usd: 3.6725, as_of: "2026-12-06", source: "open.er-api.com" },
]);

function makeLargeRateMap(count = 60, lowercase = false): Record<string, number> {
  const base: Record<string, number> = {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    PKR: 278.5,
    AED: 3.6725,
  };
  for (let i = 0; i < count; i += 1) {
    const a = String.fromCharCode(65 + Math.floor(i / 26));
    const b = String.fromCharCode(65 + (i % 26));
    const code = `X${a}${b}`;
    base[code] = 1 + i * 0.1;
  }
  if (!lowercase) return base;
  const lower: Record<string, number> = {};
  for (const [k, v] of Object.entries(base)) {
    lower[k.toLowerCase()] = v;
  }
  // Include a non-ISO crypto code that must be filtered out
  lower.usdt = 1;
  return lower;
}

describe("USD-pivot FX conversion & attribution", () => {
  it("converts cross-currencies accurately via USD pivot (EUR -> PKR, GBP -> AED, USD -> USD)", () => {
    const eurToPkr = convertCurrency(1000, "eur", "pkr", SAMPLE_RATES);
    expect(eurToPkr.rateMissing).toBe(false);
    expect(eurToPkr.originalCurrency).toBe("EUR");
    expect(eurToPkr.targetCurrency).toBe("PKR");
    expect(eurToPkr.convertedAmount).toBeCloseTo((1000 / 0.92) * 278.5, 4);
    expect(eurToPkr.asOf).toBe("2026-12-06");

    const gbpToAed = convertCurrency(500, "GBP", "AED", SAMPLE_RATES);
    expect(gbpToAed.rateMissing).toBe(false);
    expect(gbpToAed.convertedAmount).toBeCloseTo((500 / 0.79) * 3.6725, 4);

    const usdToUsd = convertCurrency(250, "USD", "USD", {});
    expect(usdToUsd.rateMissing).toBe(false);
    expect(usdToUsd.convertedAmount).toBe(250);
  });

  it("gracefully handles missing rates without throwing or returning NaN", () => {
    const missing = convertCurrency(1200, "EUR", "ZZZ", SAMPLE_RATES);
    expect(missing.rateMissing).toBe(true);
    expect(missing.convertedAmount).toBeNull();
    expect(missing.asOf).toBeNull();
  });

  it("formats currency amounts and Exchange Rate API attribution cleanly", () => {
    expect(formatCurrencyAmount(1200, "EUR")).toContain("1,200");
    const attr = formatFxAttribution("2026-12-06", "open.er-api.com");
    expect(attr.linkText).toBe("Rates By Exchange Rate API");
    expect(attr.asOfText).toBe("as of 2026-12-06");

    const fallbackAttr = formatFxAttribution("2026-12-05", "fawazahmed0/currency-api");
    expect(fallbackAttr.linkText).toBe("Rates via fawazahmed0/currency-api");
    expect(fallbackAttr.asOfText).toBe("as of 2026-12-05");
  });
});

describe("fetchUsdFxRates primary & jsDelivr fallback", () => {
  it("uses open.er-api.com primary feed when healthy", async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      expect(String(url)).toBe(PRIMARY_FX_URL);
      return new Response(
        JSON.stringify({
          result: "success",
          time_last_update_unix: 1796515200, // 2026-12-06
          rates: makeLargeRateMap(60, false),
        }),
        { status: 200 }
      );
    });

    const result = await fetchUsdFxRates(fetchMock as unknown as typeof fetch);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toBe("open.er-api.com");
      expect(result.fallbackUsed).toBe(false);
      expect(result.rates.find((r) => r.currency === "PKR")?.rate_per_usd).toBe(278.5);
    }
  });

  it("falls back to npm jsDelivr fawazahmed0/currency-api (not deprecated /gh/) and uppercases ISO codes", async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      calledUrls.push(u);
      if (u === PRIMARY_FX_URL) {
        return new Response("Upstream error", { status: 503 });
      }
      expect(u).toBe(FALLBACK_FX_URL);
      expect(u).not.toContain("/gh/");
      return new Response(
        JSON.stringify({
          date: "2026-12-06",
          usd: makeLargeRateMap(60, true),
        }),
        { status: 200 }
      );
    });

    const result = await fetchUsdFxRates(fetchMock as unknown as typeof fetch);
    expect(calledUrls).toEqual([PRIMARY_FX_URL, FALLBACK_FX_URL]);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toBe("fawazahmed0/currency-api");
      expect(result.fallbackUsed).toBe(true);
      expect(result.asOf).toBe("2026-12-06");
      expect(result.rates.some((r) => r.currency === "PKR")).toBe(true);
      expect(result.rates.some((r) => r.currency === "USDT")).toBe(false);
    }
  });

  it("returns ok:false on double failure so callers preserve yesterday's cache", async () => {
    const fetchMock = vi.fn(async () => new Response("Down", { status: 502 }));
    const result = await fetchUsdFxRates(fetchMock as unknown as typeof fetch);
    expect(result.ok).toBe(false);
  });
});
