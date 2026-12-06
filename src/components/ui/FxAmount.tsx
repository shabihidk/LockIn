"use client";

import { EmptyNull } from "@/components/ui/EmptyNull";
import {
  convertCurrency,
  formatCurrencyAmount,
  formatFxAttribution,
  getLatestFxMeta,
  type FxFeedSource,
  type FxRateMap,
} from "@/lib/fx/convert";

export function FxAmount({
  amount,
  currency,
  referenceCurrency,
  fxRates,
  suffix = "",
  maximumFractionDigits,
  onAddClick,
}: {
  amount: number | null | undefined;
  currency: string | null | undefined;
  referenceCurrency: string;
  fxRates: FxRateMap;
  suffix?: string;
  maximumFractionDigits?: number;
  onAddClick?: () => void;
}) {
  if (amount == null || !currency) {
    return <EmptyNull value={null} onAddClick={onAddClick} />;
  }

  const normalizedOriginal = currency.trim().toUpperCase();
  const normalizedTarget = referenceCurrency.trim().toUpperCase() || "USD";
  const originalLabel = `${formatCurrencyAmount(amount, normalizedOriginal, {
    maximumFractionDigits,
  })}${suffix}`;

  if (normalizedOriginal === normalizedTarget) {
    return <span className="tabular-nums text-zinc-100">{originalLabel}</span>;
  }

  const converted = convertCurrency(amount, normalizedOriginal, normalizedTarget, fxRates);
  if (converted.rateMissing || converted.convertedAmount === null) {
    return (
      <span className="inline-flex flex-wrap items-baseline gap-1.5 tabular-nums">
        <span className="text-zinc-100">{originalLabel}</span>
        <span className="text-[11px] text-zinc-500">(FX rate pending)</span>
      </span>
    );
  }

  const convertedLabel = `${formatCurrencyAmount(converted.convertedAmount, normalizedTarget, {
    maximumFractionDigits,
  })}${suffix}`;

  return (
    <span className="inline-flex flex-wrap items-baseline gap-1.5 tabular-nums">
      <span className="font-medium text-zinc-100">≈ {convertedLabel}</span>
      <span className="text-[11px] text-zinc-500">({originalLabel})</span>
    </span>
  );
}

export function FxAttributionFooter({
  referenceCurrency,
  fxRates,
  asOfOverride,
  sourceOverride,
  className = "",
}: {
  referenceCurrency: string;
  fxRates: FxRateMap;
  asOfOverride?: string | null;
  sourceOverride?: FxFeedSource | null;
  className?: string;
}) {
  const latest = getLatestFxMeta(fxRates);
  const asOf = asOfOverride ?? latest.asOf;
  const source = sourceOverride ?? latest.source;
  const attr = formatFxAttribution(asOf, source);

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 ${className}`}
    >
      <span className="tabular-nums">
        Display currency: <strong className="font-medium text-zinc-400">{referenceCurrency.toUpperCase()}</strong>
        {attr.asOfText ? ` · ${attr.asOfText}` : " · FX cache pending"}
      </span>
      <a
        href={attr.linkHref}
        target="_blank"
        rel="noopener noreferrer"
        className="text-zinc-400 underline-offset-2 transition hover:text-zinc-200 hover:underline"
      >
        {attr.linkText}
      </a>
    </div>
  );
}
