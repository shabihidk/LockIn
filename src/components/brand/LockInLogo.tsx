"use client";

import { useId } from "react";

export type LockInLogoVariant = "mark" | "horizontal" | "stacked";
export type LockInLogoSize = "xs" | "sm" | "md" | "lg" | "xl" | number;
export type LockInLogoTheme = "dark" | "light";

const SIZE_TO_MARK_HEIGHT: Record<Exclude<LockInLogoSize, number>, number> = {
  xs: 20,
  sm: 26,
  md: 32,
  lg: 46,
  xl: 68,
};

const WORDMARK_RATIO = {
  horizontal: 0.72,
  stacked: 0.56,
} as const;

export function LockInLogo({
  variant = "horizontal",
  size = "md",
  theme = "dark",
  className = "",
}: {
  variant?: LockInLogoVariant;
  size?: LockInLogoSize;
  theme?: LockInLogoTheme;
  className?: string;
}) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const leftMaskId = `lockin-left-${safeId}`;
  const rightMaskId = `lockin-right-${safeId}`;

  const markHeight =
    typeof size === "number" ? Math.max(16, size) : SIZE_TO_MARK_HEIGHT[size];
  const markWidth = Math.round((markHeight * 160) / 108);
  const wordmarkColor = theme === "dark" ? "#F5F2EB" : "#363D4E";

  const markSvg = (
    <svg
      width={markWidth}
      height={markHeight}
      viewBox="0 0 160 108"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden={variant !== "mark"}
      role={variant === "mark" ? "img" : undefined}
      aria-label={variant === "mark" ? "LockIn" : undefined}
      className="shrink-0"
    >
      <defs>
        {/* Top crossing: slate-blue right link passes OVER terracotta left link */}
        <mask id={leftMaskId} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="160" height="108" fill="#ffffff" />
          <path
            d="M 65.93 43.06 A 32 32 0 0 1 96 22 L 108 22"
            stroke="#000000"
            strokeWidth="29"
            strokeLinecap="round"
            fill="none"
          />
        </mask>

        {/* Bottom crossing: terracotta left link passes OVER slate-blue right link */}
        <mask id={rightMaskId} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="160" height="108" fill="#ffffff" />
          <path
            d="M 94.07 64.94 A 32 32 0 0 1 64 86 L 52 86"
            stroke="#000000"
            strokeWidth="29"
            strokeLinecap="round"
            fill="none"
          />
        </mask>
      </defs>

      {/* Left terracotta link */}
      <path
        d="M 33 22 L 64 22 A 32 32 0 0 1 64 86 L 33 86 A 13 13 0 0 1 20 73 L 20 35 A 13 13 0 0 1 33 22 Z"
        stroke="#D47E52"
        strokeWidth="18"
        strokeLinejoin="round"
        mask={`url(#${leftMaskId})`}
      />

      {/* Right slate-blue link */}
      <path
        d="M 127 22 L 96 22 A 32 32 0 0 0 96 86 L 127 86 A 13 13 0 0 0 140 73 L 140 35 A 13 13 0 0 0 127 22 Z"
        stroke="#7C90B8"
        strokeWidth="18"
        strokeLinejoin="round"
        mask={`url(#${rightMaskId})`}
      />
    </svg>
  );

  if (variant === "mark") {
    return <span className={`inline-flex items-center ${className}`}>{markSvg}</span>;
  }

  const wordmarkFontSize = Math.round(markHeight * WORDMARK_RATIO[variant]);
  const wordmark = (
    <span
      style={{
        color: wordmarkColor,
        fontSize: `${wordmarkFontSize}px`,
        lineHeight: 1.05,
        letterSpacing: "-0.02em",
        fontFamily: "var(--font-serif), Georgia, 'Times New Roman', Times, serif",
      }}
      className="font-normal select-none"
    >
      LockIn
    </span>
  );

  if (variant === "stacked") {
    return (
      <span
        className={`inline-flex flex-col items-center justify-center ${className}`}
        style={{ gap: `${Math.max(6, Math.round(markHeight * 0.22))}px` }}
      >
        {markSvg}
        {wordmark}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center ${className}`}
      style={{ gap: `${Math.max(8, Math.round(markHeight * 0.32))}px` }}
    >
      {markSvg}
      {wordmark}
    </span>
  );
}
