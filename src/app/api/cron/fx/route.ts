import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { fetchUsdFxRates } from "@/lib/fx/fetch-rates";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const BATCH_SIZE = 200;

function verifyCronSecret(request: NextRequest): "ok" | "misconfigured" | "unauthorized" {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) return "misconfigured";

  const authHeader = request.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return "unauthorized";

  const token = authHeader.slice("Bearer ".length).trim();
  const expectedBuf = Buffer.from(expected, "utf8");
  const tokenBuf = Buffer.from(token, "utf8");
  if (expectedBuf.length !== tokenBuf.length) return "unauthorized";

  return crypto.timingSafeEqual(expectedBuf, tokenBuf) ? "ok" : "unauthorized";
}

export async function GET(request: NextRequest) {
  const authStatus = verifyCronSecret(request);
  if (authStatus === "misconfigured") {
    return NextResponse.json(
      { ok: false, code: "MISCONFIGURED", message: "CRON_SECRET is not configured." },
      { status: 500 }
    );
  }
  if (authStatus === "unauthorized") {
    return NextResponse.json(
      { ok: false, code: "UNAUTHORIZED", message: "Invalid cron authorization." },
      { status: 401 }
    );
  }

  const fetched = await fetchUsdFxRates();
  if (!fetched.ok) {
    console.error("[cron/fx] Both primary and fallback FX feeds failed", {
      primaryError: fetched.primaryError,
      fallbackError: fetched.fallbackError,
    });
    return NextResponse.json(
      {
        ok: false,
        code: "FX_UPSTREAM_FAILED",
        message: "Both primary and fallback FX feeds failed; existing cached rates preserved.",
      },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  for (let i = 0; i < fetched.rates.length; i += BATCH_SIZE) {
    const batch = fetched.rates.slice(i, i + BATCH_SIZE);
    const { error } = await admin
      .from("fx_rates")
      .upsert(batch, { onConflict: "currency" });

    if (error) {
      console.error("[cron/fx] Upsert failed", { message: error.message });
      return NextResponse.json(
        { ok: false, code: "DB_UPSERT_FAILED", message: error.message },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    ok: true,
    source: fetched.source,
    asOf: fetched.asOf,
    count: fetched.rates.length,
    fallbackUsed: fetched.fallbackUsed,
  });
}
