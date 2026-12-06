"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
  variant = "dialog",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  variant?: "dialog" | "drawer";
}) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  if (variant === "drawer") {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-end bg-black/75 backdrop-blur-sm md:items-stretch"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="flex max-h-[88dvh] w-full flex-col overflow-y-auto rounded-t-[24px] border-t border-white/[0.08] bg-[#18181B] pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_rgba(0,0,0,0.65)] md:h-full md:max-h-none md:max-w-xl md:rounded-none md:rounded-l-2xl md:border-t-0 md:border-l md:pb-6 md:shadow-[-16px_0_48px_rgba(0,0,0,0.6)]">
          <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-[#18181B]/95 px-5 pt-3 pb-4 backdrop-blur-md sm:px-6 sm:pt-5">
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 md:hidden"
            />
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold tracking-tight text-[#F5F2EB]">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-1 text-xs leading-relaxed text-[#A3A3A8]">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#232327] text-[#A3A3A8] transition hover:bg-[#2C2C32] hover:text-[#F5F2EB]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 px-5 pt-5 sm:px-6">{children}</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative max-h-[88dvh] w-full ${maxWidth} overflow-y-auto rounded-t-[24px] border-t border-white/[0.08] bg-[#18181B] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_rgba(0,0,0,0.65)] sm:rounded-2xl sm:border sm:p-6 sm:shadow-[0_20px_56px_rgba(0,0,0,0.65)]`}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20 sm:hidden"
        />
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight text-[#F5F2EB]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs leading-relaxed text-[#A3A3A8]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#232327] text-[#A3A3A8] transition hover:bg-[#2C2C32] hover:text-[#F5F2EB]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
