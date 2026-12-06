import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/LoginForm";
import { requireAllowedUser } from "@/lib/supabase/server";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const auth = await requireAllowedUser();
  if (auth.ok) {
    redirect("/my-applications");
  }

  const params = await searchParams;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#111113] px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(212,126,82,0.13),rgba(124,144,184,0.06)_45%,transparent_72%)]"
      />
      <div className="relative z-10 flex w-full justify-center">
        <LoginForm initialError={params.error} />
      </div>
    </main>
  );
}
