"use client";

import { useEffect, useState } from "react";
import { LockInLogo } from "./LockInLogo";

const SPLASH_SESSION_KEY = "lockin_splash_seen";

type SplashPhase = "hidden" | "enter" | "hold" | "exit";

export function SplashIntro() {
  const [phase, setPhase] = useState<SplashPhase>("hidden");

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1") {
        return;
      }
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
        return;
      }
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      return;
    }

    const enterRaf = window.requestAnimationFrame(() => {
      setPhase("enter");
    });

    const holdTimer = window.setTimeout(() => {
      setPhase("hold");
    }, 340);

    const exitTimer = window.setTimeout(() => {
      setPhase("exit");
    }, 820);

    const hideTimer = window.setTimeout(() => {
      setPhase("hidden");
    }, 1220);

    return () => {
      window.cancelAnimationFrame(enterRaf);
      window.clearTimeout(holdTimer);
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    if (phase === "hidden") return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        setPhase("hidden");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase]);

  if (phase === "hidden") {
    return null;
  }

  const isExiting = phase === "exit";

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Skip intro"
      onClick={() => setPhase("hidden")}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          setPhase("hidden");
        }
      }}
      className={`fixed inset-0 z-[100] flex cursor-pointer items-center justify-center transition-opacity duration-[380ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(circle at 50% 44%, rgba(212, 126, 82, 0.15) 0%, rgba(124, 144, 184, 0.09) 36%, rgba(17, 17, 19, 0.98) 74%), #111113",
      }}
    >
      <div
        className={`transition-all duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
          phase === "enter" || phase === "hold"
            ? "scale-100 opacity-100"
            : isExiting
              ? "scale-[1.03] opacity-0"
              : "scale-[0.94] opacity-0"
        }`}
      >
        <LockInLogo variant="stacked" size="xl" theme="dark" />
      </div>
    </div>
  );
}
