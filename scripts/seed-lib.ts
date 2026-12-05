export interface RorNameEntry {
  value?: string;
  types?: string[];
}

export interface RorLinkEntry {
  type?: string;
  value?: string;
}

export interface RorGeonamesDetails {
  continent_code?: string;
  continent_name?: string;
  country_code?: string;
  country_name?: string;
  country_subdivision_code?: string | null;
  country_subdivision_name?: string | null;
  lat?: number;
  lng?: number;
  name?: string;
}

export interface RorLocationEntry {
  geonames_id?: number;
  geonames_details?: RorGeonamesDetails;
}

export interface RorRecord {
  id: string;
  status?: string;
  types?: string[];
  names?: RorNameEntry[];
  links?: RorLinkEntry[];
  domains?: string[];
  locations?: RorLocationEntry[];
}

export interface HipoRecord {
  name?: string;
  alpha_two_code?: string;
  country?: string;
  domains?: string[];
  web_pages?: string[];
  "state-province"?: string | null;
}

export interface CountrySeedRow {
  id: string;
  name: string;
  aliases: string[];
  currency_code: string | null;
  continent_code: string | null;
}

export interface CitySeedRow {
  country_id: string;
  name: string;
  name_norm: string;
  admin1_code: string | null;
  admin1_name: string | null;
  geonames_id: number | null;
  latitude: number | null;
  longitude: number | null;
}

export interface UniversitySeedRow {
  ror_id: string | null;
  name: string;
  name_norm: string;
  aliases: string[];
  country_id: string;
  cityKey: string | null; // maps to city geonames_id or country:name_norm:admin1_code
  website_url: string | null;
  domains: string[];
  source: "seed_ror" | "seed_hipo" | "seed_ror_hipo";
}

export interface DedupeStats {
  countriesCount: number;
  citiesCount: number;
  rorEducationCount: number;
  hipoTotalCount: number;
  hipoMergedByDomain: number;
  hipoMergedByName: number;
  hipoInsertedCityless: number;
  skippedMalformed: number;
}

export interface DedupeResult {
  countries: CountrySeedRow[];
  cities: CitySeedRow[];
  universities: UniversitySeedRow[];
  stats: DedupeStats;
}

const GENERIC_HOSTS = new Set([
  "wordpress.com",
  "blogspot.com",
  "sites.google.com",
  "facebook.com",
  "linkedin.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "github.io",
  "wixsite.com",
  "weebly.com",
]);

/**
 * Matches SQL `public.normalize_text(input)`:
 * NFD accent-fold (keeping non-Latin characters), lowercase, punctuation/whitespace -> single space.
 */
export function normalizeText(input: string | null | undefined): string | null {
  if (!input) return null;
  const stripped = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]+/gu, " ")
    .trim();
  return stripped.length > 0 ? stripped : null;
}

export function normalizeDomain(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim().toLowerCase();
  if (!candidate) return null;
  try {
    if (candidate.includes("://")) {
      candidate = new URL(candidate).hostname.toLowerCase();
    } else {
      candidate = candidate.split("/")[0].split(":")[0];
    }
  } catch {
    candidate = candidate.split("/")[0].split(":")[0];
  }
  candidate = candidate.replace(/^www\./, "").replace(/\.$/, "");
  if (!candidate || !candidate.includes(".")) return null;
  return candidate;
}

export function extractRorId(rawId: string | null | undefined): string | null {
  if (!rawId) return null;
  const tail = rawId.trim().split("/").pop() ?? "";
  return /^0[a-hj-km-np-tv-z0-9]{6}[0-9]{2}$/.test(tail) ? tail : null;
}

function dedupeStrings(items: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    if (!item) continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

function sanitizeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.href;
  } catch {
    return null;
  }
}

export function dedupeRorAndHipo(
  rorRecords: RorRecord[],
  hipoRecords: HipoRecord[],
  countryCurrencies: Record<string, string> = {}
): DedupeResult {
  const countryMap = new Map<string, CountrySeedRow>();
  const cityMap = new Map<string, CitySeedRow>();
  const universities: UniversitySeedRow[] = [];

  const domainCounts = new Map<string, number>();
  const domainFirstOwner = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  const nameFirstOwner = new Map<string, number>();

  let rorEducationCount = 0;
  let skippedMalformed = 0;

  // Pass 1: ROR v2 primary ingestion
  for (const ror of rorRecords) {
    const isActive = (ror.status ?? "active").toLowerCase() === "active";
    const isEducation = (ror.types ?? []).some((t) => t.toLowerCase() === "education");
    if (!isActive || !isEducation) continue;

    const rorId = extractRorId(ror.id);
    const names = ror.names ?? [];
    const displayEntry = names.find((n) => (n.types ?? []).includes("ror_display")) ?? names[0];
    const primaryName = displayEntry?.value?.trim();
    const nameNorm = normalizeText(primaryName);
    const primaryLoc = ror.locations?.[0];
    const geo = primaryLoc?.geonames_details;
    const countryId = geo?.country_code?.trim().toUpperCase();

    if (!rorId || !primaryName || !nameNorm || !countryId || !/^[A-Z]{2}$/.test(countryId)) {
      skippedMalformed += 1;
      continue;
    }

    rorEducationCount += 1;

    if (!countryMap.has(countryId)) {
      countryMap.set(countryId, {
        id: countryId,
        name: geo?.country_name?.trim() || countryId,
        aliases: [],
        currency_code: countryCurrencies[countryId] ?? null,
        continent_code: geo?.continent_code?.trim().toUpperCase() || null,
      });
    }

    let cityKey: string | null = null;
    const cityName = geo?.name?.trim();
    const cityNorm = normalizeText(cityName);
    if (cityName && cityNorm) {
      const admin1Code = geo?.country_subdivision_code?.trim() || null;
      const geonamesId = typeof primaryLoc?.geonames_id === "number" ? primaryLoc.geonames_id : null;
      cityKey = geonamesId
        ? `geo:${geonamesId}`
        : `name:${countryId}:${cityNorm}:${admin1Code ?? ""}`;
      if (!cityMap.has(cityKey)) {
        cityMap.set(cityKey, {
          country_id: countryId,
          name: cityName.slice(0, 120),
          name_norm: cityNorm,
          admin1_code: admin1Code,
          admin1_name: geo?.country_subdivision_name?.trim() || null,
          geonames_id: geonamesId,
          latitude: typeof geo?.lat === "number" ? geo.lat : null,
          longitude: typeof geo?.lng === "number" ? geo.lng : null,
        });
      }
    }

    const aliases = dedupeStrings(
      names
        .filter((n) => n.value && n.value.trim().toLowerCase() !== primaryName.toLowerCase())
        .map((n) => n.value)
    );

    const websiteLink = (ror.links ?? []).find((l) => l.type === "website")?.value ?? null;
    const websiteUrl = sanitizeHttpUrl(websiteLink);
    const domains = dedupeStrings([
      ...(ror.domains ?? []).map(normalizeDomain),
      normalizeDomain(websiteUrl),
    ]).map((d) => d.toLowerCase());

    const idx = universities.length;
    universities.push({
      ror_id: rorId,
      name: primaryName.slice(0, 250),
      name_norm: nameNorm,
      aliases,
      country_id: countryId,
      cityKey,
      website_url: websiteUrl,
      domains,
      source: "seed_ror",
    });

    for (const d of domains) {
      if (GENERIC_HOSTS.has(d)) continue;
      const key = `${countryId}:${d}`;
      domainCounts.set(key, (domainCounts.get(key) ?? 0) + 1);
      if (!domainFirstOwner.has(key)) domainFirstOwner.set(key, idx);
    }

    const nameKey = `${countryId}:${nameNorm}`;
    nameCounts.set(nameKey, (nameCounts.get(nameKey) ?? 0) + 1);
    if (!nameFirstOwner.has(nameKey)) nameFirstOwner.set(nameKey, idx);
  }

  // Only unambiguous keys participate in Pass 2 merging
  const uniqueDomainIndex = new Map<string, number>();
  for (const [key, count] of domainCounts.entries()) {
    if (count === 1) {
      const owner = domainFirstOwner.get(key);
      if (owner !== undefined) uniqueDomainIndex.set(key, owner);
    }
  }
  const uniqueNameIndex = new Map<string, number>();
  for (const [key, count] of nameCounts.entries()) {
    if (count === 1) {
      const owner = nameFirstOwner.get(key);
      if (owner !== undefined) uniqueNameIndex.set(key, owner);
    }
  }

  // Pass 2: Hipo merge (domain -> exact normalized name -> cityless insert)
  let hipoMergedByDomain = 0;
  let hipoMergedByName = 0;
  let hipoInsertedCityless = 0;
  const citylessSeen = new Set<string>();

  for (const hipo of hipoRecords) {
    const hipoName = hipo.name?.trim();
    const hipoNorm = normalizeText(hipoName);
    const countryId = hipo.alpha_two_code?.trim().toUpperCase();
    if (!hipoName || !hipoNorm || !countryId || !/^[A-Z]{2}$/.test(countryId)) {
      skippedMalformed += 1;
      continue;
    }

    if (!countryMap.has(countryId)) {
      countryMap.set(countryId, {
        id: countryId,
        name: hipo.country?.trim() || countryId,
        aliases: [],
        currency_code: countryCurrencies[countryId] ?? null,
        continent_code: null,
      });
    }

    const hipoWebsite = sanitizeHttpUrl(hipo.web_pages?.[0]);
    const hipoDomains = dedupeStrings([
      ...(hipo.domains ?? []).map(normalizeDomain),
      normalizeDomain(hipoWebsite),
    ]).map((d) => d.toLowerCase());

    let matchedIdx: number | undefined;
    let matchMode: "domain" | "name" | null = null;

    for (const d of hipoDomains) {
      if (GENERIC_HOSTS.has(d)) continue;
      const hit = uniqueDomainIndex.get(`${countryId}:${d}`);
      if (hit !== undefined) {
        matchedIdx = hit;
        matchMode = "domain";
        break;
      }
    }

    if (matchedIdx === undefined) {
      const hit = uniqueNameIndex.get(`${countryId}:${hipoNorm}`);
      if (hit !== undefined) {
        matchedIdx = hit;
        matchMode = "name";
      }
    }

    if (matchedIdx !== undefined && matchMode !== null) {
      const target = universities[matchedIdx];
      target.domains = dedupeStrings([...target.domains, ...hipoDomains]).map((d) => d.toLowerCase());
      if (hipoName.toLowerCase() !== target.name.toLowerCase()) {
        target.aliases = dedupeStrings([...target.aliases, hipoName]);
      }
      if (!target.website_url && hipoWebsite) {
        target.website_url = hipoWebsite;
      }
      target.source = "seed_ror_hipo";
      if (matchMode === "domain") hipoMergedByDomain += 1;
      else hipoMergedByName += 1;
      continue;
    }

    // Step 2c: Unmatched Hipo row -> cityless insert (deduped in-batch by country+name_norm)
    const citylessKey = `${countryId}:${hipoNorm}`;
    if (citylessSeen.has(citylessKey)) continue;
    citylessSeen.add(citylessKey);

    universities.push({
      ror_id: null,
      name: hipoName.slice(0, 250),
      name_norm: hipoNorm,
      aliases: [],
      country_id: countryId,
      cityKey: null,
      website_url: hipoWebsite,
      domains: hipoDomains,
      source: "seed_hipo",
    });
    hipoInsertedCityless += 1;
  }

  return {
    countries: Array.from(countryMap.values()),
    cities: Array.from(cityMap.values()),
    universities,
    stats: {
      countriesCount: countryMap.size,
      citiesCount: cityMap.size,
      rorEducationCount,
      hipoTotalCount: hipoRecords.length,
      hipoMergedByDomain,
      hipoMergedByName,
      hipoInsertedCityless,
      skippedMalformed,
    },
  };
}
