"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { LockInLogo } from "@/components/brand/LockInLogo";
import { createClient } from "@/lib/supabase/client";

const ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "Access denied. This hub is locked to its 2 allowlisted members.",
  auth_failed: "Authentication failed. Please check your email and password.",
  missing_code: "Missing authentication callback code.",
  config: "Supabase environment variables are not configured.",
};

export function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [error, setError] = useState<string | null>(
    initialError ? ERROR_MESSAGES[initialError] ?? "Unable to sign in." : null
  );

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (signInError) {
      setError(signInError.message);
      setSubmitting(false);
      return;
    }

    const { data: allowed } = await supabase.rpc("is_allowed_user");
    if (!allowed) {
      await supabase.auth.signOut();
      setError(ERROR_MESSAGES.unauthorized);
      setSubmitting(false);
      return;
    }

    router.push("/my-applications");
    router.refresh();
  }

  return (
    <div
      className={`w-full max-w-sm rounded-[24px] border border-white/[0.06] bg-[#18181B] p-7 shadow-[0_24px_64px_rgba(0,0,0,0.55)] transition-all duration-500 motion-reduce:transition-none sm:p-8 ${
        mounted ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
      }`}
    >
      <div className="mb-7 flex flex-col items-center text-center">
        <LockInLogo variant="stacked" size="lg" theme="dark" />
        <p className="mt-3 text-xs text-[#A3A3A8]">
          Private university &amp; relocation workspace
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#FECACA]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-xs font-medium text-[#A3A3A8]">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#141417] px-3.5 py-2.5 text-base text-[#F5F2EB] placeholder:text-[#7A7A82] outline-hidden transition focus:border-[#D47E52]/65 focus:shadow-[0_0_0_3px_rgba(212,126,82,0.14)] sm:text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#D47E52] px-5 py-2.5 text-sm font-semibold text-[#111113] transition hover:bg-[#E08B60] disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          {submitting ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-center text-[11px] text-[#7A7A82]">
        Invite-only · Public sign-up is disabled
      </p>
    </div>
  );
}
