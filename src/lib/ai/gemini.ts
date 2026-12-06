import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import {
  appendWebSearchContext,
  buildTavilySystemInstruction,
} from "./prompts";
import {
  filterGroundedSourceUrls,
  formatWebSearchContext,
  searchWebWithTavily,
} from "./web-search";

export type GeminiErrorCode =
  | "UPSTREAM_RATE_LIMIT"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "INVALID_JSON"
  | "MISCONFIGURED";

export class GeminiError extends Error {
  readonly code: GeminiErrorCode;
  readonly status?: number;
  readonly queriesExecuted?: number;

  constructor(
    code: GeminiErrorCode,
    message: string,
    status?: number,
    queriesExecuted?: number
  ) {
    super(message);
    this.name = "GeminiError";
    this.code = code;
    this.status = status;
    this.queriesExecuted = queriesExecuted;
  }
}

export interface GroundedJsonRequest {
  prompt: string;
  systemInstruction: string;
  responseJsonSchema?: Record<string, unknown>;
  searchQueries?: string[];
  timeoutMs?: number;
}

export interface GroundedJsonResult {
  rawJson: unknown;
  webSearchQueriesCount: number;
  webSearchQueries: string[];
  images?: string[];
  promptTokens: number | null;
  outputTokens: number | null;
}

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_TIMEOUT_MS = 45_000;

export function extractJsonPayload(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new GeminiError("INVALID_JSON", "Gemini returned an empty response.");
  }

  // Strip optional markdown code fences
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      const sliced = candidate.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(sliced);
      } catch {
        // fall through
      }
    }
    throw new GeminiError("INVALID_JSON", "Gemini response was not valid JSON.");
  }
}

function classifyGeminiError(
  err: unknown,
  queriesExecuted?: number
): GeminiError {
  if (err instanceof GeminiError) {
    if (queriesExecuted !== undefined && err.queriesExecuted === undefined) {
      return new GeminiError(err.code, err.message, err.status, queriesExecuted);
    }
    return err;
  }

  const message = err instanceof Error ? err.message : String(err);
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  if (
    (err instanceof Error && (err.name === "AbortError" || err.name === "TimeoutError")) ||
    /timeout|aborted/i.test(message)
  ) {
    return new GeminiError(
      "UPSTREAM_TIMEOUT",
      "Gemini request timed out after 45s.",
      504,
      queriesExecuted
    );
  }

  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(message)) {
    return new GeminiError(
      "UPSTREAM_RATE_LIMIT",
      "Gemini rate limit or quota reached.",
      429,
      queriesExecuted
    );
  }

  return new GeminiError(
    "UPSTREAM_UNAVAILABLE",
    message || "Gemini request failed.",
    status,
    queriesExecuted
  );
}

function logGeminiError(err: unknown, model: string): void {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;
  const message = err instanceof Error ? err.message : String(err);
  console.error("[gemini] generateContent failed", {
    model,
    status,
    message: message.slice(0, 280),
  });
}

function isCombinedSchemaRejection(err: unknown): boolean {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;
  const message = err instanceof Error ? err.message : String(err);
  return (
    status === 400 &&
    /response_?schema|response_?mime_?type|controlled generation|search|tools/i.test(message)
  );
}

export async function generateGroundedJson(
  req: GroundedJsonRequest
): Promise<GroundedJsonResult> {
  if (typeof window !== "undefined") {
    throw new GeminiError("MISCONFIGURED", "Gemini client must run server-side only.");
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiError("MISCONFIGURED", "GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const ai = new GoogleGenAI({ apiKey });
  const signal = AbortSignal.timeout(timeoutMs);

  const hasTavilyKey = Boolean(process.env.TAVILY_API_KEY?.trim());
  const useTavily =
    hasTavilyKey && Boolean(req.searchQueries && req.searchQueries.length > 0);

  if (useTavily && req.searchQueries) {
    const search = await searchWebWithTavily(req.searchQueries);
    const formattedContext = formatWebSearchContext(search.results);
    const systemInstruction = buildTavilySystemInstruction(req.systemInstruction);
    const prompt = appendWebSearchContext(req.prompt, formattedContext);

    let response;
    try {
      response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          ...(req.responseJsonSchema
            ? { responseJsonSchema: req.responseJsonSchema }
            : {}),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          abortSignal: signal,
        },
      });
    } catch (err) {
      logGeminiError(err, model);
      if (req.responseJsonSchema && isCombinedSchemaRejection(err)) {
        try {
          response = await ai.models.generateContent({
            model,
            contents: `${prompt}\n\nIMPORTANT: Return ONLY a single valid JSON object matching the exact schema keys with no surrounding prose or markdown.`,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              abortSignal: signal,
            },
          });
        } catch (fallbackErr) {
          logGeminiError(fallbackErr, model);
          throw classifyGeminiError(fallbackErr, search.queriesExecuted);
        }
      } else {
        throw classifyGeminiError(err, search.queriesExecuted);
      }
    }

    const text = response.text ?? "";
    let rawJson: unknown;
    try {
      rawJson = extractJsonPayload(text);
    } catch (parseErr) {
      throw classifyGeminiError(parseErr, search.queriesExecuted);
    }

    const retrievedUrls = search.results.map((r) => r.url);
    const sanitizedJson = filterGroundedSourceUrls(rawJson, retrievedUrls);

    return {
      rawJson: sanitizedJson,
      webSearchQueriesCount: search.queriesExecuted,
      webSearchQueries: req.searchQueries.slice(0, search.queriesExecuted),
      images: search.images,
      promptTokens: response.usageMetadata?.promptTokenCount ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
    };
  }

  let response;
  try {
    response = await ai.models.generateContent({
      model,
      contents: req.prompt,
      config: {
        systemInstruction: req.systemInstruction,
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        ...(req.responseJsonSchema
          ? {
              responseMimeType: "application/json",
              responseJsonSchema: req.responseJsonSchema,
            }
          : {}),
        abortSignal: signal,
      },
    });
  } catch (err) {
    logGeminiError(err, model);
    if (req.responseJsonSchema && isCombinedSchemaRejection(err)) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: `${req.prompt}\n\nIMPORTANT: Return ONLY a single valid JSON object matching the exact schema keys with no surrounding prose or markdown.`,
          config: {
            systemInstruction: req.systemInstruction,
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: signal,
          },
        });
      } catch (fallbackErr) {
        logGeminiError(fallbackErr, model);
        throw classifyGeminiError(fallbackErr);
      }
    } else {
      throw classifyGeminiError(err);
    }
  }

  const text = response.text ?? "";
  const rawJson = extractJsonPayload(text);
  const grounding = response.candidates?.[0]?.groundingMetadata;
  const webSearchQueries = Array.isArray(grounding?.webSearchQueries)
    ? grounding.webSearchQueries.filter((q): q is string => typeof q === "string")
    : [];

  return {
    rawJson,
    webSearchQueriesCount: webSearchQueries.length,
    webSearchQueries,
    promptTokens: response.usageMetadata?.promptTokenCount ?? null,
    outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
  };
}
