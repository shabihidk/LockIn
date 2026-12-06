"use client";

import { useState } from "react";

const COVER_PALETTES = [
  "from-[#D47E52]/38 via-[#2A1D18] to-[#111113]",
  "from-[#7C90B8]/38 via-[#1A2230] to-[#111113]",
  "from-[#C87D55]/32 via-[#232533] to-[#111113]",
  "from-[#8B7CA8]/32 via-[#201C2B] to-[#111113]",
  "from-[#5B9A8B]/30 via-[#162623] to-[#111113]",
  "from-[#B88B58]/32 via-[#261F17] to-[#111113]",
  "from-[#6A8EAE]/34 via-[#18232E] to-[#111113]",
  "from-[#A86B78]/32 via-[#281A1F] to-[#111113]",
] as const;

const SKIP_WORDS = new Set([
  "of",
  "the",
  "in",
  "at",
  "and",
  "for",
  "de",
  "la",
  "du",
  "des",
  "di",
  "van",
  "der",
  "und",
  "et",
]);

function hashTitle(title: string): number {
  let hash = 2166136261;
  for (let i = 0; i < title.length; i += 1) {
    hash ^= title.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildMonogram(title: string): string {
  const words = title
    .trim()
    .split(/[\s,–—-]+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);

  if (words.length === 0) return "LI";

  const meaningful = words.filter((w) => !SKIP_WORDS.has(w.toLowerCase()));
  const pool = meaningful.length > 0 ? meaningful : words;

  if (pool.length === 1) {
    return pool[0].slice(0, 2).toUpperCase();
  }
  return `${pool[0][0] ?? ""}${pool[1][0] ?? ""}`.toUpperCase();
}

const MONOGRAM_SIZE_CLASSES = {
  sm: "text-sm tracking-wide",
  md: "text-xl tracking-wide",
  lg: "text-3xl tracking-tight",
} as const;

export function CoverArt({
  imageUrl,
  title,
  subtitle,
  kind = "university",
  className = "",
  monogramSize = "md",
  overlayGradient = true,
}: {
  imageUrl?: string | null;
  title: string;
  subtitle?: string | null;
  kind?: "university" | "city";
  className?: string;
  monogramSize?: "sm" | "md" | "lg";
  overlayGradient?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const safeUrl =
    imageUrl && imageUrl.startsWith("https://") && failedUrl !== imageUrl
      ? imageUrl
      : null;

  const palette = COVER_PALETTES[hashTitle(`${kind}:${title}`) % COVER_PALETTES.length];
  const monogram = buildMonogram(title);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette} ${className}`}
      aria-label={title}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center select-none"
      >
        <span
          className={`font-medium text-[#F5F2EB]/85 ${MONOGRAM_SIZE_CLASSES[monogramSize]}`}
          style={{ fontFamily: "var(--font-serif), Georgia, 'Times New Roman', serif" }}
        >
          {monogram}
        </span>
        {subtitle && (
          <span className="mt-1 max-w-full truncate text-[10px] font-medium uppercase tracking-[0.14em] text-[#F5EFE6]/45">
            {subtitle}
          </span>
        )}
      </div>

      {safeUrl && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={safeUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedUrl(safeUrl)}
            className="relative z-10 h-full w-full object-cover"
          />
          {overlayGradient && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
            />
          )}
        </>
      )}
    </div>
  );
}
