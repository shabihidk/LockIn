import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { validateSafeHttpsUrl, type UrlValidatorDeps } from "@/lib/url/validator";
import { COVER_TTL_MS, isCoverCacheFresh } from "./cover-cache";

export { COVER_TTL_MS, isCoverCacheFresh };

export type CoverKind = "university" | "city";
export type CoverSource = "wikipedia" | "tavily";

export interface CoverFetchResult {
  imageUrl: string | null;
  source: CoverSource | null;
}

export interface FetchCoverDeps {
  fetchFn?: typeof fetch;
  lookup?: UrlValidatorDeps["lookup"];
  timeoutMs?: number;
}

export interface EnsureCoverResult {
  found: boolean;
  imageUrl: string | null;
  imageSource: string | null;
  cached: boolean;
}

const WIKIPEDIA_API_ENDPOINT = "https://en.wikipedia.org/w/api.php";
const WIKIPEDIA_USER_AGENT =
  "LockInApp/1.0 (https://lockin.local; private academic relocation tracker)";
const DEFAULT_FETCH_TIMEOUT_MS = 5000;

const JUNK_IMAGE_PATTERNS = [
  /\.ico(?:$|\?)/i,
  /\.gif(?:$|\?)/i,
  /\bfavicon\b/i,
  /\bsprite\b/i,
  /\bpixel\b/i,
  /\bspacer\b/i,
  /blank_map/i,
  /locator_map/i,
  /location_map/i,
  /\bflag_of\b/i,
  /coat_of_arms/i,
  /\bseal_of\b/i,
  /\bemblem\b/i,
  /\blogo\b/i,
  /^data:/i,
];

const RASTER_EXT_REGEX = /\.(?:jpe?g|png|webp)(?:$|\?)/i;
const SVG_EXT_REGEX = /\.svg(?:$|\?)/i;

function scoreImageCandidate(url: string, kind: CoverKind): number {
  let score = 0;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return -1000;
  }

  if (parsed.protocol !== "https:") {
    return -1000;
  }

  const lower = url.toLowerCase();
  if (JUNK_IMAGE_PATTERNS.some((re) => re.test(lower))) {
    return -1000;
  }

  if (SVG_EXT_REGEX.test(lower)) {
    // Skip .svg files when selecting campus/city raster photos
    return -500;
  }

  if (RASTER_EXT_REGEX.test(lower)) {
    score += 30;
  }

  if (parsed.hostname.toLowerCase() === "upload.wikimedia.org") {
    score += 25;
  }

  if (kind === "university" && /(campus|university|college|building|hall|library)/i.test(lower)) {
    score += 10;
  }
  if (kind === "city" && /(skyline|panorama|city|downtown|bridge|harbor|harbour|square)/i.test(lower)) {
    score += 10;
  }

  return score;
}

export async function pickSafeImageCandidate(
  urls: string[],
  kind: CoverKind,
  deps: Pick<FetchCoverDeps, "lookup"> = {}
): Promise<string | null> {
  const unique = Array.from(
    new Set(urls.map((u) => u.trim()).filter((u) => u.startsWith("https://")))
  );

  const ranked = unique
    .map((url, index) => ({
      url,
      index,
      score: scoreImageCandidate(url, kind),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  for (const candidate of ranked) {
    const check = await validateSafeHttpsUrl(candidate.url, {
      lookup: deps.lookup,
    });
    if (check.ok) {
      return check.url;
    }
  }

  return null;
}

interface WikiPageEntry {
  index?: number;
  title?: string;
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
}

export async function fetchCoverImage(
  query: string,
  kind: CoverKind,
  deps: FetchCoverDeps = {}
): Promise<CoverFetchResult> {
  const cleanedQuery = query.trim();
  if (!cleanedQuery) {
    return { imageUrl: null, source: null };
  }

  const fetchFn = deps.fetchFn ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;

  const url = new URL(WIKIPEDIA_API_ENDPOINT);
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", cleanedQuery);
  url.searchParams.set("gsrlimit", "6");
  url.searchParams.set("prop", "pageimages");
  url.searchParams.set("piprop", "thumbnail");
  url.searchParams.set("pithumbsize", "800");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  try {
    const response = await fetchFn(url.toString(), {
      method: "GET",
      headers: {
        "User-Agent": WIKIPEDIA_USER_AGENT,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      return { imageUrl: null, source: null };
    }

    const payload = (await response.json()) as {
      query?: { pages?: Record<string, WikiPageEntry> };
    };

    const pages = Object.values(payload.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? Number.MAX_SAFE_INTEGER) - (b.index ?? Number.MAX_SAFE_INTEGER)
    );

    const candidateUrls: string[] = [];
    for (const page of pages) {
      const src = page.thumbnail?.source?.trim();
      if (!src) continue;
      try {
        const parsed = new URL(src);
        if (
          parsed.protocol === "https:" &&
          parsed.hostname.toLowerCase() === "upload.wikimedia.org"
        ) {
          candidateUrls.push(parsed.href);
        }
      } catch {
        continue;
      }
    }

    const picked = await pickSafeImageCandidate(candidateUrls, kind, {
      lookup: deps.lookup,
    });
    return {
      imageUrl: picked,
      source: picked ? "wikipedia" : null,
    };
  } catch {
    return { imageUrl: null, source: null };
  }
}

export async function ensureUniversityCover(
  supabase: SupabaseClient<Database>,
  universityId: string,
  options: {
    force?: boolean;
    candidateImages?: string[];
    deps?: FetchCoverDeps;
  } = {}
): Promise<EnsureCoverResult> {
  const { data: uni, error } = await supabase
    .from("universities")
    .select("id, name, country_id, city_id, image_url, image_source, image_fetched_at")
    .eq("id", universityId)
    .maybeSingle();

  if (error || !uni) {
    return { found: false, imageUrl: null, imageSource: null, cached: false };
  }

  if (!options.force && isCoverCacheFresh(uni.image_url, uni.image_fetched_at)) {
    return {
      found: true,
      imageUrl: uni.image_url,
      imageSource: uni.image_source,
      cached: true,
    };
  }

  let imageUrl: string | null = null;
  let imageSource: CoverSource | null = null;

  if (options.candidateImages && options.candidateImages.length > 0) {
    imageUrl = await pickSafeImageCandidate(options.candidateImages, "university", {
      lookup: options.deps?.lookup,
    });
    if (imageUrl) {
      imageSource = "tavily";
    }
  }

  if (!imageUrl) {
    const [{ data: country }, { data: city }] = await Promise.all([
      supabase.from("countries").select("name").eq("id", uni.country_id).maybeSingle(),
      uni.city_id
        ? supabase.from("cities").select("name").eq("id", uni.city_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const query = [uni.name, city?.name, country?.name ?? uni.country_id]
      .filter(Boolean)
      .join(" ");
    const fetched = await fetchCoverImage(query, "university", options.deps);
    imageUrl = fetched.imageUrl;
    imageSource = fetched.source;
  }

  const nowIso = new Date().toISOString();
  await supabase
    .from("universities")
    .update({
      image_url: imageUrl,
      image_source: imageSource,
      image_fetched_at: nowIso,
    })
    .eq("id", uni.id);

  return {
    found: true,
    imageUrl,
    imageSource,
    cached: false,
  };
}

export async function ensureCityCover(
  supabase: SupabaseClient<Database>,
  cityId: string,
  options: {
    force?: boolean;
    candidateImages?: string[];
    deps?: FetchCoverDeps;
  } = {}
): Promise<EnsureCoverResult> {
  const { data: city, error } = await supabase
    .from("cities")
    .select("id, name, country_id, image_url, image_source, image_fetched_at")
    .eq("id", cityId)
    .maybeSingle();

  if (error || !city) {
    return { found: false, imageUrl: null, imageSource: null, cached: false };
  }

  if (!options.force && isCoverCacheFresh(city.image_url, city.image_fetched_at)) {
    return {
      found: true,
      imageUrl: city.image_url,
      imageSource: city.image_source,
      cached: true,
    };
  }

  let imageUrl: string | null = null;
  let imageSource: CoverSource | null = null;

  if (options.candidateImages && options.candidateImages.length > 0) {
    imageUrl = await pickSafeImageCandidate(options.candidateImages, "city", {
      lookup: options.deps?.lookup,
    });
    if (imageUrl) {
      imageSource = "tavily";
    }
  }

  if (!imageUrl) {
    const { data: country } = await supabase
      .from("countries")
      .select("name")
      .eq("id", city.country_id)
      .maybeSingle();

    const query = [city.name, country?.name ?? city.country_id].filter(Boolean).join(", ");
    const fetched = await fetchCoverImage(query, "city", options.deps);
    imageUrl = fetched.imageUrl;
    imageSource = fetched.source;
  }

  const nowIso = new Date().toISOString();
  await supabase.rpc("set_city_cover", {
    p_city_id: city.id,
    p_image_url: imageUrl,
    p_image_source: imageSource,
    p_fetched_at: nowIso,
  });

  return {
    found: true,
    imageUrl,
    imageSource,
    cached: false,
  };
}
