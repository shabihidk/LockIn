import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { GeminiError } from "../gemini";
import { checkCooldown, runGroundedAiJob } from "../runner";

const U1 = "11111111-1111-4111-8111-111111111111";

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile() && /\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("AI SDK isolation guard", () => {
  it("never installs or imports @google/generative-ai and isolates @google/genai to src/lib/ai/gemini.ts", () => {
    const root = process.cwd();
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };

    expect(pkg.dependencies?.["@google/generative-ai"]).toBeUndefined();
    expect(pkg.devDependencies?.["@google/generative-ai"]).toBeUndefined();
    expect(pkg.dependencies?.["@google/genai"]).toBeDefined();

    const files = walkFiles(path.join(root, "src"));
    const legacyImporters: string[] = [];
    const genaiImporters: string[] = [];

    for (const file of files) {
      if (file.endsWith("runner.test.ts")) continue;
      const text = fs.readFileSync(file, "utf8");
      if (text.includes("@google/generative-ai")) legacyImporters.push(file);
      if (/@google\/genai\b/.test(text)) {
        genaiImporters.push(path.relative(root, file).replace(/\\/g, "/"));
      }
    }

    expect(legacyImporters).toEqual([]);
    expect(genaiImporters).toEqual(["src/lib/ai/gemini.ts"]);
  });
});

describe("runGroundedAiJob cooldown, quota cap & outage resilience", () => {
  it("enforces 12h cooldown unless force=true", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(checkCooldown("2026-12-05T11:00:00Z", false, now).active).toBe(true);
    expect(checkCooldown("2026-12-05T11:00:00Z", true, now).active).toBe(false);
    expect(checkCooldown("2026-12-04T23:00:00Z", false, now).active).toBe(false);
  });

  it("maps LI002 from reserve_ai_call to HTTP 429 AI_QUOTA_EXCEEDED", async () => {
    const rpcSpy = vi.fn().mockImplementation(async (fn: string) => {
      if (fn === "reserve_ai_call") {
        return { data: null, error: { code: "LI002", message: "AI_QUOTA_EXCEEDED" } };
      }
      if (fn === "ai_quota_status") {
        return {
          data: [
            {
              usage_month: "2026-12-01",
              calls_used: 300,
              calls_cap: 300,
              grounded_queries_used: 1200,
              grounded_queries_cap: 3000,
            },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const res = await runGroundedAiJob({
      operation: "university_refresh",
      targetRef: "uni-1",
      estimatedQueries: 6,
      authFn: async () => ({
        ok: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        supabase: { rpc: rpcSpy } as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        user: { id: U1 } as any,
      }),
      execute: async () => {
        throw new Error("Should not execute when quota exceeded");
      },
    });

    expect(res.status).toBe(429);
    expect(res.body.ok).toBe(false);
    if (!res.body.ok) expect(res.body.code).toBe("AI_QUOTA_EXCEEDED");
  });

  it("logs failed/timeout in finally during Gemini outage and returns typed 503 without crashing", async () => {
    const rpcCalls: Array<{ fn: string; args: unknown }> = [];
    const rpcSpy = vi.fn().mockImplementation(async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      if (fn === "reserve_ai_call") return { data: 99, error: null };
      return { data: null, error: null };
    });

    const res = await runGroundedAiJob({
      operation: "university_refresh",
      targetRef: "uni-1",
      estimatedQueries: 6,
      authFn: async () => ({
        ok: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        supabase: { rpc: rpcSpy } as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        user: { id: U1 } as any,
      }),
      execute: async () => {
        throw new GeminiError("UPSTREAM_TIMEOUT", "Timed out after 45s", 504);
      },
    });

    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    if (!res.body.ok) expect(res.body.code).toBe("UPSTREAM_TIMEOUT");

    const completion = rpcCalls.find((c) => c.fn === "complete_ai_call");
    expect(completion?.args).toEqual({
      p_id: 99,
      p_outcome: "timeout",
      p_grounded_queries: 0,
      p_prompt_tokens: null,
      p_output_tokens: null,
      p_error_code: "UPSTREAM_TIMEOUT",
    });
  });
});
