import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ensureCityCover, ensureUniversityCover } from "@/lib/media/fetch-cover";
import { requireAllowedUser } from "@/lib/supabase/server";

const CoverRequestSchema = z
  .object({
    kind: z.enum(["university", "city"]),
    id: z.string().uuid(),
    force: z.boolean().optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  let bodyJson: unknown;
  try {
    bodyJson = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "VALIDATION_ERROR", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = CoverRequestSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid cover request.",
      },
      { status: 400 }
    );
  }

  const authCheck = await requireAllowedUser();
  if (!authCheck.ok) {
    return NextResponse.json(
      { ok: false, code: authCheck.code, message: "Unauthorized." },
      { status: authCheck.code === "UNAUTHENTICATED" ? 401 : 403 }
    );
  }

  const { kind, id, force } = parsed.data;
  const result =
    kind === "university"
      ? await ensureUniversityCover(authCheck.supabase, id, { force })
      : await ensureCityCover(authCheck.supabase, id, { force });

  if (!result.found) {
    return NextResponse.json(
      {
        ok: false,
        code: "NOT_FOUND",
        message: kind === "university" ? "University not found." : "City not found.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    imageUrl: result.imageUrl,
    imageSource: result.imageSource,
    cached: result.cached,
  });
}
