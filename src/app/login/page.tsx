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
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <LoginForm initialError={params.error} />
    </main>
  );
}
