import type { Database } from "@/lib/db/types";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

export interface WebSearchResult {
  title: string;
  url: string;
  content: string;
}

export interface WebSearchResponse {
  results: WebSearchResult[];
  images: string[];
  queriesExecuted: number;
}

export interface TavilySearchOptions {
  maxResults?: number;
  maxTotalChars?: number;
  maxContentCharsPerResult?: number;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  apiKey?: string;
}

export type WebSearchErrorCode =
  | "UPSTREAM_RATE_LIMIT"
  | "UPSTREAM_TIMEOUT"
  | "UPSTREAM_UNAVAILABLE"
  | "MISCONFIGURED";

export class WebSearchError extends Error {
  readonly code: WebSearchErrorCode;
  readonly status?: number;
  readonly queriesExecuted: number;

  constructor(
    code: WebSearchErrorCode,
    message: string,
    status?: number,
    queriesExecuted = 0
  ) {
    super(message);
    this.name = "WebSearchError";
    this.code = code;
    this.status = status;
    this.queriesExecuted = queriesExecuted;
  }
}

const TAVILY_ENDPOINT = "https://api.tavily.com/search";
const DEFAULT_MAX_RESULTS = 5;
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_CONTENT_CHARS = 1_600;
const DEFAULT_MAX_TOTAL_CHARS = 16_000;

export function canonicalizeSearchUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }

    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const searchParams = new URLSearchParams(parsed.search);
    for (const key of Array.from(searchParams.keys())) {
      const lower = key.toLowerCase();
      if (lower.startsWith("utm_") || lower === "fbclid" || lower === "gclid") {
        searchParams.delete(key);
      }
    }

    const sortedParams = new URLSearchParams(
      Array.from(searchParams.entries()).sort(([a], [b]) => a.localeCompare(b))
    );
    const pathname =
      parsed.pathname.length > 1
        ? parsed.pathname.replace(/\/+$/, "")
        : parsed.pathname || "/";
    const queryString = sortedParams.toString();

    return `${parsed.protocol.toLowerCase()}//${host}${pathname}${queryString ? `?${queryString}` : ""}`;
  } catch {
    return null;
  }
}

export async function searchWebWithTavily(
  queries: string[],
  options: TavilySearchOptions = {}
): Promise<WebSearchResponse> {
  const apiKey = (options.apiKey ?? process.env.TAVILY_API_KEY)?.trim();
  if (!apiKey) {
    throw new WebSearchError(
      "MISCONFIGURED",
      "TAVILY_API_KEY is not configured."
    );
  }

  const cleanedQueries = Array.from(
    new Set(queries.map((q) => q.trim()).filter(Boolean))
  );
  if (cleanedQueries.length === 0) {
    return { results: [], images: [], queriesExecuted: 0 };
  }

  const maxResults = options.maxResults ?? DEFAULT_MAX_RESULTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxContentChars =
    options.maxContentCharsPerResult ?? DEFAULT_MAX_CONTENT_CHARS;
  const maxTotalChars = options.maxTotalChars ?? DEFAULT_MAX_TOTAL_CHARS;
  const fetchFn = options.fetchFn ?? fetch;

  const seenCanonical = new Set<string>();
  const seenImages = new Set<string>();
  const results: WebSearchResult[] = [];
  const images: string[] = [];
  let totalChars = 0;
  let queriesExecuted = 0;
  let lastError: WebSearchError | null = null;

  for (const query of cleanedQueries) {
    if (totalChars >= maxTotalChars) break;

    let response: Response;
    try {
      response = await fetchFn(TAVILY_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query,
          search_depth: "basic",
          max_results: maxResults,
          include_answer: false,
          include_images: true,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isTimeout =
        (err instanceof Error &&
          (err.name === "AbortError" || err.name === "TimeoutError")) ||
        /timeout|aborted/i.test(message);

      if (isTimeout) {
        console.error("[tavily] Search timed out", { query, timeoutMs });
        lastError = new WebSearchError(
          "UPSTREAM_TIMEOUT",
          `Tavily search timed out after ${timeoutMs}ms.`,
          504,
          queriesExecuted
        );
      } else {
        console.error("[tavily] Search request failed", { query, message });
        lastError = new WebSearchError(
          "UPSTREAM_UNAVAILABLE",
          message || "Tavily search request failed.",
          undefined,
          queriesExecuted
        );
      }
      continue;
    }

    if (!response.ok) {
      let detail = "";
      try {
        detail = (await response.text()).slice(0, 240);
      } catch {
        detail = "";
      }

      console.error("[tavily] Search failed", {
        status: response.status,
        query,
        detail,
      });

      if (response.status === 429) {
        throw new WebSearchError(
          "UPSTREAM_RATE_LIMIT",
          "Tavily web search rate limit or quota reached (429).",
          429,
          queriesExecuted
        );
      }

      lastError = new WebSearchError(
        "UPSTREAM_UNAVAILABLE",
        `Tavily search returned HTTP ${response.status}.`,
        response.status,
        queriesExecuted
      );
      continue;
    }

    queriesExecuted += 1;

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      lastError = new WebSearchError(
        "UPSTREAM_UNAVAILABLE",
        "Tavily returned malformed JSON.",
        response.status,
        queriesExecuted
      );
      continue;
    }

    const rawResults =
      payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      Array.isArray((payload as { results?: unknown }).results)
        ? ((payload as { results: unknown[] }).results ?? [])
        : [];

    const rawImages =
      payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      Array.isArray((payload as { images?: unknown }).images)
        ? ((payload as { images: unknown[] }).images ?? [])
        : [];

    for (const img of rawImages) {
      const candidate =
        typeof img === "string"
          ? img.trim()
          : img && typeof img === "object" && !Array.isArray(img) && typeof (img as { url?: unknown }).url === "string"
            ? (img as { url: string }).url.trim()
            : "";
      if (!candidate.startsWith("https://")) continue;
      const canonicalImg = canonicalizeSearchUrl(candidate) ?? candidate;
      if (seenImages.has(canonicalImg)) continue;
      seenImages.add(canonicalImg);
      images.push(candidate);
    }

    for (const item of rawResults) {
      if (totalChars >= maxTotalChars) break;
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;

      const rec = item as Record<string, unknown>;
      const rawUrl = typeof rec.url === "string" ? rec.url.trim() : "";
      const canonical = canonicalizeSearchUrl(rawUrl);
      if (!canonical || seenCanonical.has(canonical)) continue;

      const rawTitle =
        typeof rec.title === "string" && rec.title.trim()
          ? rec.title.trim()
          : rawUrl;
      const rawContent =
        typeof rec.content === "string" ? rec.content.trim() : "";

      const remaining = maxTotalChars - totalChars;
      if (remaining <= 0) break;

      const clippedContent = rawContent
        .slice(0, Math.min(maxContentChars, remaining))
        .trim();

      seenCanonical.add(canonical);
      results.push({
        title: rawTitle,
        url: rawUrl,
        content: clippedContent,
      });
      totalChars += clippedContent.length;
    }
  }

  if (results.length === 0 && lastError) {
    throw lastError;
  }

  return { results, images, queriesExecuted };
}

export function formatWebSearchContext(
  results: WebSearchResult[],
  maxTotalChars = DEFAULT_MAX_TOTAL_CHARS
): string {
  if (results.length === 0) {
    return "NO WEB SEARCH RESULTS RETURNED.";
  }

  const blocks: string[] = [];
  let used = 0;

  for (let i = 0; i < results.length; i += 1) {
    const item = results[i];
    const block = `[SOURCE ${i + 1}]\nURL: ${item.url}\nTITLE: ${item.title}\nCONTENT: ${item.content}`;
    if (used + block.length > maxTotalChars && blocks.length > 0) {
      break;
    }
    blocks.push(block);
    used += block.length + 2;
  }

  return blocks.join("\n\n");
}

function sanitizeNode(value: unknown, allowedUrls: Set<string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNode(item, allowedUrls));
  }
  if (!value || typeof value !== "object") {
    return value;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key === "source_urls" && Array.isArray(val)) {
      const seen = new Set<string>();
      const filtered: string[] = [];
      for (const entry of val) {
        if (typeof entry !== "string") continue;
        const trimmed = entry.trim();
        if (allowedUrls.has(trimmed) && !seen.has(trimmed)) {
          seen.add(trimmed);
          filtered.push(trimmed);
        }
      }
      out[key] = filtered;
    } else {
      out[key] = sanitizeNode(val, allowedUrls);
    }
  }
  return out;
}

export function filterGroundedSourceUrls<T>(
  rawJson: T,
  retrievedUrls: string[]
): T {
  const allowed = new Set(
    retrievedUrls.map((u) => u.trim()).filter(Boolean)
  );
  return sanitizeNode(rawJson, allowed) as T;
}

export function buildUniversityRefreshQueries(params: {
  university: {
    name: string;
    countryId: string;
    countryName: string | null;
    cityName: string | null;
    domains: string[];
  };
  profiles: UserProfileRow[];
}): string[] {
  const location = [
    params.university.cityName,
    params.university.countryName ?? params.university.countryId,
  ]
    .filter(Boolean)
    .join(" ");

  const degreeLevels = Array.from(
    new Set(
      params.profiles
        .map((p) => p.target_degree_level)
        .filter((d): d is NonNullable<typeof d> => Boolean(d))
    )
  );
  const fields = Array.from(
    new Set(
      params.profiles
        .flatMap((p) => p.target_fields ?? [])
        .map((f) => f.trim())
        .filter(Boolean)
    )
  ).slice(0, 4);

  const degreeHint = degreeLevels.join(" ") || "undergraduate graduate";
  const fieldHint = fields.join(" ");
  const siteHint = params.university.domains[0]
    ? `site:${params.university.domains[0]}`
    : "";

  return [
    `"${params.university.name}" ${location} official admissions portal application deadlines fee ${siteHint}`.trim(),
    `"${params.university.name}" ${degreeHint} ${fieldHint} programs entry GPA English IELTS TOEFL requirements`.trim(),
    `"${params.university.name}" ${degreeHint} international tuition fees per year ${location}`.trim(),
  ].slice(0, 3);
}

export function buildDirectLookupQueries(params: {
  query?: string;
  city?: string;
  countryId?: string;
  websiteUrl?: string;
}): string[] {
  const queries: string[] = [];
  if (params.query) {
    const location = [params.city, params.countryId].filter(Boolean).join(" ");
    queries.push(
      `"${params.query}" ${location} university official website admissions`.trim()
    );
  }
  if (params.websiteUrl) {
    queries.push(`${params.websiteUrl} official university admissions portal`);
  }
  if (queries.length === 1 && params.query) {
    queries.push(`${params.query} official international admissions portal`);
  }
  return queries.slice(0, 2);
}

export function buildCityScanQueries(params: {
  cityName: string;
  admin1Name?: string | null;
  countryName?: string | null;
  countryId: string;
}): string[] {
  const location = [params.cityName, params.admin1Name, params.countryName ?? params.countryId]
    .filter(Boolean)
    .join(" ");
  const countryLabel = params.countryName ?? params.countryId;
  return [
    `accredited universities colleges higher education institutions in ${location} official list`,
    `universities of applied sciences branch campuses private universities "${params.cityName}" ${countryLabel} admissions`,
  ].slice(0, 2);
}

export function buildRelocationQueries(params: {
  countryName: string | null;
  countryId: string;
  cityName?: string | null;
  scope: "country" | "city" | "visa" | "all";
  profiles: UserProfileRow[];
  passportCountryNames?: Record<string, string>;
}): string[] {
  const countryLabel = params.countryName ?? params.countryId;
  const queries: string[] = [];

  if (params.scope === "country" || params.scope === "all") {
    queries.push(
      `${countryLabel} international student post study work visa duration work hours per week official`,
      `${countryLabel} permanent residency citizenship timeline international graduates healthcare dependent visa`
    );
  }

  if ((params.scope === "city" || params.scope === "all") && params.cityName) {
    queries.push(
      `${params.cityName} ${countryLabel} student cost of living shared room studio rent groceries transit`,
      `${params.cityName} ${countryLabel} graduate job market local language safety climate`
    );
  }

  if (params.scope === "visa" || params.scope === "all") {
    const passportHints = Array.from(
      new Set(
        params.profiles
          .map((p) =>
            p.passport_country_id
              ? (params.passportCountryNames?.[p.passport_country_id] ?? p.passport_country_id)
              : null
          )
          .filter((x): x is string => Boolean(x))
      )
    );

    if (passportHints.length > 0) {
      for (const passport of passportHints.slice(0, 2)) {
        queries.push(
          `${countryLabel} student visa requirements financial proof fee processing time ${passport} passport`
        );
      }
    } else {
      queries.push(
        `${countryLabel} student visa requirements financial proof amount fee processing time official`
      );
    }
  }

  return queries.slice(0, 6);
}
