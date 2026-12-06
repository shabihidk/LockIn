import type { SupabaseClient } from "@supabase/supabase-js";
import type { AiCallOutcome, AiOperation, Database } from "@/lib/db/types";
import { requireAllowedUser } from "@/lib/supabase/server";
import { GeminiError } from "./gemini";
import { WebSearchError } from "./web-search";

const COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface QuotaSnapshot {
  usage_month: string;
  calls_used: number;
  calls_cap: number;
  grounded_queries_used: number;
  grounded_queries_cap: number;
}

export interface AiExecutionOutcome<T> {
  outcome: Exclude<AiCallOutcome, "reserved">;
  groundedQueries: number;
  promptTokens: number | null;
  outputTokens: number | null;
  payload: T;
}

export type AiJobErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "COOLDOWN_ACTIVE"
  | "AI_QUOTA_EXCEEDED"
  | "UPSTREAM_RATE_LIMIT"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "INVALID_RESPONSE"
  | "INTERNAL";

export type AiJobHttpResult<T> =
  | {
      status: 200;
      body: T & { ok: true; quota: QuotaSnapshot | null };
    }
  | {
      status: 400 | 401 | 403 | 404 | 429 | 502 | 503 | 500;
      body: {
        ok: false;
        code: AiJobErrorCode;
        message: string;
        retryAfterSeconds?: number;
        quota?: QuotaSnapshot | null;
      };
    };

export class AiJobError extends Error {
  readonly code: AiJobErrorCode;
  readonly httpStatus: 400 | 404 | 429 | 502 | 503 | 500;
  readonly outcome: Exclude<AiCallOutcome, "reserved">;
  readonly groundedQueries: number;
  readonly promptTokens: number | null;
  readonly outputTokens: number | null;

  constructor(params: {
    code: AiJobErrorCode;
    message: string;
    httpStatus: 400 | 404 | 429 | 502 | 503 | 500;
    outcome?: Exclude<AiCallOutcome, "reserved">;
    groundedQueries?: number;
    promptTokens?: number | null;
    outputTokens?: number | null;
  }) {
    super(params.message);
    this.code = params.code;
    this.httpStatus = params.httpStatus;
    this.outcome = params.outcome ?? "failed";
    this.groundedQueries = params.groundedQueries ?? 0;
    this.promptTokens = params.promptTokens ?? null;
    this.outputTokens = params.outputTokens ?? null;
  }
}

export function checkCooldown(
  lastFetchedAt: string | null | undefined,
  force?: boolean,
  nowMs = Date.now()
): { active: false } | { active: true; retryAfterSeconds: number } {
  if (force || !lastFetchedAt) return { active: false };
  const parsed = Date.parse(lastFetchedAt);
  if (Number.isNaN(parsed)) return { active: false };
  const elapsed = nowMs - parsed;
  if (elapsed >= 0 && elapsed < COOLDOWN_MS) {
    return {
      active: true,
      retryAfterSeconds: Math.ceil((COOLDOWN_MS - elapsed) / 1000),
    };
  }
  return { active: false };
}

export async function fetchQuotaSnapshot(
  supabase: SupabaseClient<Database>
): Promise<QuotaSnapshot | null> {
  const { data, error } = await supabase.rpc("ai_quota_status");
  if (error || !data) return null;
  const row = Array.isArray(data) ? data[0] : data;
  return row ?? null;
}

export async function runGroundedAiJob<T extends Record<string, unknown>>(params: {
  operation: AiOperation;
  targetRef: string | null;
  estimatedQueries: number;
  lastFetchedAt?: string | null;
  force?: boolean;
  authFn?: typeof requireAllowedUser;
  execute: (ctx: {
    supabase: SupabaseClient<Database>;
    userId: string;
  }) => Promise<AiExecutionOutcome<T>>;
}): Promise<AiJobHttpResult<T>> {
  const authFn = params.authFn ?? requireAllowedUser;
  const auth = await authFn();

  if (!auth.ok) {
    return {
      status: auth.code === "UNAUTHENTICATED" ? 401 : 403,
      body: {
        ok: false,
        code: auth.code,
        message:
          auth.code === "UNAUTHENTICATED"
            ? "Please sign in to run AI lookups."
            : "Your account is not on the 2-user allowlist.",
      },
    };
  }

  const cooldown = checkCooldown(params.lastFetchedAt, params.force);
  if (cooldown.active) {
    return {
      status: 429,
      body: {
        ok: false,
        code: "COOLDOWN_ACTIVE",
        message: "Recently refreshed within the last 12 hours. Pass force=true to override.",
        retryAfterSeconds: cooldown.retryAfterSeconds,
      },
    };
  }

  const { data: logId, error: reserveError } = await auth.supabase.rpc("reserve_ai_call", {
    p_operation: params.operation,
    p_target_ref: params.targetRef,
    p_estimated_queries: params.estimatedQueries,
  });

  if (reserveError || logId == null) {
    if (
      reserveError?.code === "LI002" ||
      reserveError?.message?.includes("AI_QUOTA_EXCEEDED")
    ) {
      const quota = await fetchQuotaSnapshot(auth.supabase);
      return {
        status: 429,
        body: {
          ok: false,
          code: "AI_QUOTA_EXCEEDED",
          message:
            "Monthly AI quota reached — cached university data and manual editing remain available.",
          quota,
        },
      };
    }

    return {
      status: 500,
      body: {
        ok: false,
        code: "INTERNAL",
        message: reserveError?.message ?? "Failed to reserve AI quota slot.",
      },
    };
  }

  let outcome: Exclude<AiCallOutcome, "reserved"> = "failed";
  let groundedQueries = 0;
  let promptTokens: number | null = null;
  let outputTokens: number | null = null;
  let errorCode: string | null = null;

  try {
    const result = await params.execute({
      supabase: auth.supabase,
      userId: auth.user.id,
    });

    outcome = result.outcome;
    groundedQueries = result.groundedQueries;
    promptTokens = result.promptTokens;
    outputTokens = result.outputTokens;

    const quota = await fetchQuotaSnapshot(auth.supabase);
    return {
      status: 200,
      body: {
        ...result.payload,
        ok: true,
        quota,
      },
    };
  } catch (err) {
    if (err instanceof AiJobError) {
      outcome = err.outcome;
      groundedQueries = err.groundedQueries;
      promptTokens = err.promptTokens;
      outputTokens = err.outputTokens;
      errorCode = err.code;
      return {
        status: err.httpStatus,
        body: {
          ok: false,
          code: err.code,
          message: err.message,
        },
      };
    }

    if (err instanceof WebSearchError) {
      errorCode = err.code;
      outcome = err.code === "UPSTREAM_TIMEOUT" ? "timeout" : "failed";
      groundedQueries = err.queriesExecuted;
      const mappedCode: AiJobErrorCode =
        err.code === "UPSTREAM_RATE_LIMIT"
          ? "UPSTREAM_RATE_LIMIT"
          : err.code === "UPSTREAM_TIMEOUT"
            ? "UPSTREAM_TIMEOUT"
            : "UPSTREAM_UNAVAILABLE";
      return {
        status: 503,
        body: {
          ok: false,
          code: mappedCode,
          message: err.message,
        },
      };
    }

    if (err instanceof GeminiError) {
      errorCode = err.code;
      outcome = err.code === "UPSTREAM_TIMEOUT" ? "timeout" : "failed";
      groundedQueries = err.queriesExecuted ?? 0;
      const mappedCode: AiJobErrorCode =
        err.code === "UPSTREAM_RATE_LIMIT"
          ? "UPSTREAM_RATE_LIMIT"
          : err.code === "UPSTREAM_TIMEOUT"
            ? "UPSTREAM_TIMEOUT"
            : err.code === "INVALID_JSON"
              ? "INVALID_RESPONSE"
              : "UPSTREAM_UNAVAILABLE";
      return {
        status: err.code === "INVALID_JSON" ? 502 : 503,
        body: {
          ok: false,
          code: mappedCode,
          message: err.message,
        },
      };
    }

    errorCode = "INTERNAL";
    return {
      status: 500,
      body: {
        ok: false,
        code: "INTERNAL",
        message: err instanceof Error ? err.message : "Unexpected AI job error.",
      },
    };
  } finally {
    try {
      await auth.supabase.rpc("complete_ai_call", {
        p_id: logId,
        p_outcome: outcome,
        p_grounded_queries: groundedQueries,
        p_prompt_tokens: promptTokens,
        p_output_tokens: outputTokens,
        p_error_code: errorCode,
      });
    } catch {
      // Never mask primary error if complete_ai_call fails
    }
  }
}
