import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/db/types";

export async function createClient(): Promise<SupabaseClient<Database>> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component where setting cookies is a no-op;
          // middleware handles session refresh cookies.
        }
      },
    },
  }) as unknown as SupabaseClient<Database>;
}

export type AllowedUserResult =
  | {
      ok: true;
      supabase: SupabaseClient<Database>;
      user: User;
    }
  | {
      ok: false;
      code: "UNAUTHENTICATED" | "FORBIDDEN";
      supabase: SupabaseClient<Database>;
    };

/**
 * Enforces the 2-user allowlist server-side via Supabase Auth + public.is_allowed_user().
 * Signs out authenticated users who are not in public.allowed_users.
 */
export async function requireAllowedUser(): Promise<AllowedUserResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { ok: false, code: "UNAUTHENTICATED", supabase };
  }

  const { data: allowed, error: rpcError } = await supabase.rpc("is_allowed_user");
  if (rpcError || !allowed) {
    await supabase.auth.signOut().catch(() => undefined);
    return { ok: false, code: "FORBIDDEN", supabase };
  }

  return { ok: true, supabase, user };
}
