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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#09090B] px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-indigo-500/10 blur-3xl"
      />
      <div className="relative z-10 w-full flex justify-center">
        <LoginForm initialError={params.error} />
      </div>
    </main>
  );
}
