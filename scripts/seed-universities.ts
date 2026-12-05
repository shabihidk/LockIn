import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import {
  buildBaselineCountries,
  dedupeRorAndHipo,
  type CountrySeedRow,
  type HipoRecord,
  type RorRecord,
  type UniversitySeedRow,
} from "./seed-lib";

const HIPO_URL =
  "https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json";
const ROR_ZENODO_RECORD_URL = "https://zenodo.org/api/records/6347574";
const ROR_GITHUB_LATEST_RELEASE_URL =
  "https://api.github.com/repos/ror-community/ror-data/releases/latest";
const ROR_GITHUB_CONTENTS_URL =
  "https://api.github.com/repos/ror-community/ror-data/contents";
const SEED_USER_AGENT = "LockIn-Seed/1.0 (+https://github.com/shabihidk/LockIn)";

const DEFAULT_COUNTRY_CURRENCIES: Record<string, string> = {
  AE: "AED", AT: "EUR", AU: "AUD", BD: "BDT", BE: "EUR", BG: "BGN", BR: "BRL",
  CA: "CAD", CH: "CHF", CL: "CLP", CN: "CNY", CO: "COP", CY: "EUR", CZ: "CZK",
  DE: "EUR", DK: "DKK", EE: "EUR", EG: "EGP", ES: "EUR", FI: "EUR", FR: "EUR",
  GB: "GBP", GR: "EUR", HK: "HKD", HR: "EUR", HU: "HUF", ID: "IDR", IE: "EUR",
  IL: "ILS", IN: "INR", IS: "ISK", IT: "EUR", JP: "JPY", KE: "KES", KR: "KRW",
  KW: "KWD", KZ: "KZT", LK: "LKR", LT: "EUR", LU: "EUR", LV: "EUR", MA: "MAD",
  MT: "EUR", MX: "MXN", MY: "MYR", NG: "NGN", NL: "EUR", NO: "NOK", NZ: "NZD",
  OM: "OMR", PH: "PHP", PK: "PKR", PL: "PLN", PT: "EUR", QA: "QAR", RO: "RON",
  RS: "RSD", RU: "RUB", SA: "SAR", SE: "SEK", SG: "SGD", SI: "EUR", SK: "EUR",
  TH: "THB", TR: "TRY", TW: "TWD", UA: "UAH", US: "USD", VN: "VND", ZA: "ZAR",
};

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

async function resolveRorZipUrl(): Promise<string> {
  // 1. Primary: Zenodo concept record (with custom User-Agent + Accept)
  try {
    const zenRes = await fetch(ROR_ZENODO_RECORD_URL, {
      redirect: "follow",
      headers: {
        "User-Agent": SEED_USER_AGENT,
        Accept: "application/json",
      },
    });
    if (zenRes.ok) {
      const zenJson = (await zenRes.json()) as {
        files?: Array<{ key?: string; links?: { self?: string; download?: string } }>;
      };
      const files = zenJson.files ?? [];
      const zipFile =
        files.find((f) => f.key && /v2\..*\.zip$/i.test(f.key)) ??
        files.find((f) => f.key?.toLowerCase().endsWith(".zip"));
      const url = zipFile?.links?.self ?? zipFile?.links?.download;
      if (url) {
        console.log(`Resolved ROR archive via Zenodo: ${url}`);
        return url;
      }
    } else {
      console.warn(
        `Zenodo metadata lookup returned ${zenRes.status}; falling back to GitHub API...`
      );
    }
  } catch (err) {
    console.warn(
      `Zenodo metadata lookup error (${err instanceof Error ? err.message : String(err)}); falling back to GitHub API...`
    );
  }

  // 2. Fallback A: GitHub latest release assets on ror-community/ror-data
  const ghHeaders = {
    "User-Agent": SEED_USER_AGENT,
    Accept: "application/vnd.github+json",
  };

  const relRes = await fetch(ROR_GITHUB_LATEST_RELEASE_URL, { headers: ghHeaders });
  if (relRes.ok) {
    const relJson = (await relRes.json()) as {
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };
    const assets = relJson.assets ?? [];
    const v2Asset =
      assets.find((a) => a.name && /^v2\..*-ror-data\.zip$/i.test(a.name)) ??
      assets.find((a) => a.name?.toLowerCase().endsWith(".zip"));
    if (v2Asset?.browser_download_url) {
      console.log(`Resolved ROR archive via GitHub release: ${v2Asset.browser_download_url}`);
      return v2Asset.browser_download_url;
    }
  }

  // 3. Fallback B: GitHub repo contents listing on ror-community/ror-data
  const contentsRes = await fetch(ROR_GITHUB_CONTENTS_URL, { headers: ghHeaders });
  if (contentsRes.ok) {
    const items = (await contentsRes.json()) as Array<{
      name?: string;
      download_url?: string | null;
    }>;
    const v2Matches = items
      .filter((i) => i.name && /^v2\..*-ror-data\.zip$/i.test(i.name) && i.download_url)
      .sort((a, b) => (b.name ?? "").localeCompare(a.name ?? ""));
    if (v2Matches[0]?.download_url) {
      console.log(`Resolved ROR archive via GitHub contents: ${v2Matches[0].download_url}`);
      return v2Matches[0].download_url;
    }
  }

  throw new Error("Could not resolve ROR v2 zip from Zenodo or GitHub (ror-community/ror-data).");
}

function findExtractedJsonFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findExtractedJsonFiles(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".json")) {
      results.push(full);
    }
  }
  return results;
}

function pickBestRorJsonFile(files: string[]): string | null {
  if (files.length === 0) return null;
  const nonV1 = files.filter((f) => !/schema_v1/i.test(path.basename(f)));
  const pool = nonV1.length > 0 ? nonV1 : files;
  return (
    pool.find((f) => /^v2\..*\.json$/i.test(path.basename(f))) ??
    pool.find((f) => /ror-data\.json$/i.test(path.basename(f))) ??
    pool[0] ??
    null
  );
}

async function downloadSnapshots(seedDir: string, forceDownload = false) {
  fs.mkdirSync(seedDir, { recursive: true });

  const hipoOut = path.join(seedDir, "world_universities_and_domains.json");
  if (!forceDownload && fs.existsSync(hipoOut) && fs.statSync(hipoOut).size > 100_000) {
    console.log(`Using cached Hipo snapshot: ${hipoOut}`);
  } else {
    console.log("Downloading Hipo university-domains-list...");
    const hipoRes = await fetch(HIPO_URL, { headers: { "User-Agent": SEED_USER_AGENT } });
    if (!hipoRes.ok) throw new Error(`Hipo download failed: ${hipoRes.status}`);
    fs.writeFileSync(hipoOut, await hipoRes.text(), "utf8");
    console.log(`Saved ${hipoOut}`);
  }

  const rorOut = path.join(seedDir, "ror-v2-data.json");
  if (!forceDownload && fs.existsSync(rorOut) && fs.statSync(rorOut).size > 1_000_000) {
    console.log(`Using cached ROR v2 snapshot: ${rorOut}`);
    return;
  }

  const zipPath = path.join(seedDir, "_ror-download.zip");
  const extractDir = path.join(seedDir, "_ror-extract");

  try {
    console.log("Resolving latest ROR v2 data dump...");
    const rorZipUrl = await resolveRorZipUrl();
    console.log("Downloading ROR v2 archive...");
    const zipRes = await fetch(rorZipUrl, {
      redirect: "follow",
      headers: { "User-Agent": SEED_USER_AGENT },
    });
    if (!zipRes.ok) {
      throw new Error(`ROR archive download failed: ${zipRes.status}`);
    }
    const buffer = Buffer.from(await zipRes.arrayBuffer());
    fs.writeFileSync(zipPath, buffer);

    fs.rmSync(extractDir, { recursive: true, force: true });
    fs.mkdirSync(extractDir, { recursive: true });

    console.log("Extracting ROR v2 archive...");
    if (process.platform === "win32") {
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
        ],
        { stdio: "inherit" }
      );
    } else {
      execFileSync("unzip", ["-o", zipPath, "-d", extractDir], { stdio: "inherit" });
    }

    const jsonFiles = findExtractedJsonFiles(extractDir);
    const chosen = pickBestRorJsonFile(jsonFiles);
    if (!chosen) {
      throw new Error("ROR archive extracted without any .json file.");
    }

    fs.rmSync(rorOut, { force: true });
    fs.renameSync(chosen, rorOut);
    console.log(`Saved ${rorOut} (extracted from ${path.basename(chosen)})`);
  } catch (err) {
    console.warn(
      `[WARN] ROR v2 download/extraction failed (${err instanceof Error ? err.message : String(err)}). Continuing gracefully with baseline ISO countries + Hipo snapshot.`
    );
  } finally {
    fs.rmSync(zipPath, { force: true });
    fs.rmSync(extractDir, { recursive: true, force: true });
  }
}

function readJsonArray<T>(filePath: string): T[] {
  if (!fs.existsSync(filePath)) return [];
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function seedCountries(client: Client, countries: CountrySeedRow[]) {
  for (const batch of chunk(countries, 250)) {
    await client.query(
      `insert into public.countries (id, name, aliases, currency_code, continent_code)
       select t.id, t.name, parsed.aliases_arr, t.currency_code, t.continent_code
       from unnest($1::char(2)[], $2::text[], $3::jsonb[], $4::char(3)[], $5::char(2)[])
         as t(id, name, aliases, currency_code, continent_code)
       cross join lateral (
         select array(select jsonb_array_elements_text(t.aliases)) as aliases_arr
       ) parsed
       on conflict (id) do update set
         name = excluded.name,
         aliases = case when coalesce(array_length(excluded.aliases, 1), 0) > 0 then excluded.aliases else public.countries.aliases end,
         currency_code = coalesce(excluded.currency_code, public.countries.currency_code),
         continent_code = coalesce(excluded.continent_code, public.countries.continent_code)`,
      [
        batch.map((c) => c.id),
        batch.map((c) => c.name),
        batch.map((c) => JSON.stringify(c.aliases)),
        batch.map((c) => c.currency_code),
        batch.map((c) => c.continent_code),
      ]
    );
  }
}

async function main() {
  loadEnvLocal();
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const doDownload = args.includes("--download");
  const downloadOnly = args.includes("--download-only");
  const forceDownload = args.includes("--force-download");
  const countriesOnly = args.includes("--countries-only");
  const limitArg = args.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? Number.parseInt(limitArg.split("=")[1] ?? "", 10) : null;

  const seedDir = path.resolve(process.cwd(), "data", "seed");

  if (countriesOnly) {
    const baseline = buildBaselineCountries(DEFAULT_COUNTRY_CURRENCIES);
    console.log(`Prepared ${baseline.length} baseline ISO countries.`);
    if (dryRun) return;
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) throw new Error("DATABASE_URL is required for database seeding.");
    const client = new Client({
      connectionString: databaseUrl,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();
    try {
      await seedCountries(client, baseline);
      const { rows } = await client.query<{ cnt: string }>(
        "select count(*)::text as cnt from public.countries"
      );
      console.log(`Countries seeded. Total rows in public.countries: ${rows[0]?.cnt ?? "0"}`);
    } finally {
      await client.end();
    }
    return;
  }

  if (doDownload) {
    await downloadSnapshots(seedDir, forceDownload);
    if (downloadOnly) return;
  }

  const rorPath = path.join(seedDir, "ror-v2-data.json");
  const hipoPath = path.join(seedDir, "world_universities_and_domains.json");

  const startedAt = Date.now();
  console.log("Loading local seed snapshots into memory...");
  let rorRecords = readJsonArray<RorRecord>(rorPath);
  let hipoRecords = readJsonArray<HipoRecord>(hipoPath);

  if (rorRecords.length === 0 && hipoRecords.length === 0) {
    console.warn(
      "[WARN] Neither ror-v2-data.json nor world_universities_and_domains.json found in data/seed/. Seeding baseline ISO countries only."
    );
  }

  if (limit && Number.isFinite(limit) && limit > 0) {
    rorRecords = rorRecords.slice(0, limit);
    hipoRecords = hipoRecords.slice(0, limit);
  }

  const result = dedupeRorAndHipo(
    rorRecords,
    hipoRecords,
    DEFAULT_COUNTRY_CURRENCIES,
    true // always include baseline ISO countries so countries is never empty
  );
  console.log("Seed deduplication summary:", result.stats);

  if (dryRun) {
    console.log("Dry-run complete. No database writes performed.");
    return;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for database seeding.");

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  try {
    // 1. Always seed countries first
    console.log(`Upserting ${result.countries.length} countries...`);
    await seedCountries(client, result.countries);

    // 2. Cities -> keyed canonically by (country_id, name_norm, admin1_code)
    // Clear any geonames_id conflicts with existing rows first, then upsert on (country_id, name_norm, admin1_code)
    console.log(`Upserting ${result.cities.length} cities...`);
    const cityIdByKey = new Map<string, string>();
    for (const batch of chunk(result.cities, 500)) {
      const res = await client.query<{
        id: string;
        country_id: string;
        name_norm: string;
        admin1_code: string | null;
      }>(
        `insert into public.cities (country_id, name, admin1_code, admin1_name, geonames_id, latitude, longitude, source)
         select distinct on (t.country_id, public.normalize_text(t.name), t.admin1_code)
           t.country_id,
           t.name,
           t.admin1_code,
           t.admin1_name,
           case when exists (select 1 from public.cities c2 where c2.geonames_id = t.geonames_id and (c2.country_id, c2.name_norm, c2.admin1_code) is distinct from (t.country_id, public.normalize_text(t.name), t.admin1_code))
                then null
                else t.geonames_id
           end,
           t.latitude,
           t.longitude,
           t.source
         from unnest(
           $1::char(2)[], $2::text[], $3::text[], $4::text[],
           $5::bigint[], $6::numeric[], $7::numeric[], $8::public.record_source[]
         ) as t(country_id, name, admin1_code, admin1_name, geonames_id, latitude, longitude, source)
         where public.normalize_text(t.name) is not null
         on conflict (country_id, name_norm, admin1_code) do update set
           name = excluded.name,
           admin1_name = coalesce(excluded.admin1_name, public.cities.admin1_name),
           geonames_id = coalesce(public.cities.geonames_id, excluded.geonames_id),
           latitude = coalesce(excluded.latitude, public.cities.latitude),
           longitude = coalesce(excluded.longitude, public.cities.longitude)
         returning id, country_id, name_norm, admin1_code`,
        [
          batch.map((c) => c.country_id),
          batch.map((c) => c.name),
          batch.map((c) => c.admin1_code),
          batch.map((c) => c.admin1_name),
          batch.map((c) => c.geonames_id),
          batch.map((c) => c.latitude),
          batch.map((c) => c.longitude),
          batch.map(() => "seed_ror"),
        ]
      );
      for (const row of res.rows) {
        cityIdByKey.set(
          `${row.country_id}:${row.name_norm}:${row.admin1_code ?? ""}`,
          row.id
        );
      }
    }

    // 3. Universities: ROR-backed vs cityless Hipo-only
    const rorUnis = result.universities.filter(
      (u): u is UniversitySeedRow & { ror_id: string } => u.ror_id !== null
    );
    console.log(`Upserting ${rorUnis.length} ROR universities...`);
    for (const batch of chunk(rorUnis, 500)) {
      await client.query(
        `insert into public.universities (ror_id, name, aliases, country_id, city_id, website_url, domains, source)
         select distinct on (t.country_id, t.city_id, public.normalize_text(t.name))
           t.ror_id, t.name, parsed.aliases_arr, t.country_id, t.city_id, t.website_url, parsed.domains_arr, t.source
         from unnest(
           $1::text[], $2::text[], $3::jsonb[], $4::char(2)[],
           $5::uuid[], $6::text[], $7::jsonb[], $8::public.record_source[]
         ) as t(ror_id, name, aliases, country_id, city_id, website_url, domains, source)
         cross join lateral (
           select array(select jsonb_array_elements_text(t.aliases)) as aliases_arr,
                  array(select jsonb_array_elements_text(t.domains)) as domains_arr
         ) parsed
         where public.normalize_text(t.name) is not null
           and not exists (
           select 1 from public.universities u2
           where u2.ror_id is distinct from t.ror_id
             and u2.country_id = t.country_id
             and u2.city_id is not distinct from t.city_id
             and u2.name_norm = public.normalize_text(t.name)
         )
         on conflict (ror_id) do update set
           name = excluded.name,
           aliases = excluded.aliases,
           country_id = excluded.country_id,
           city_id = coalesce(excluded.city_id, public.universities.city_id),
           website_url = coalesce(excluded.website_url, public.universities.website_url),
           domains = excluded.domains,
           source = excluded.source`,
        [
          batch.map((u) => u.ror_id),
          batch.map((u) => u.name),
          batch.map((u) => JSON.stringify(u.aliases)),
          batch.map((u) => u.country_id),
          batch.map((u) => (u.cityKey ? cityIdByKey.get(u.cityKey) ?? null : null)),
          batch.map((u) => u.website_url),
          batch.map((u) => JSON.stringify(u.domains)),
          batch.map((u) => u.source),
        ]
      );
    }

    const hipoUnis = result.universities.filter((u) => u.ror_id === null);
    console.log(`Upserting ${hipoUnis.length} Hipo-only cityless universities...`);
    for (const batch of chunk(hipoUnis, 500)) {
      await client.query(
        `insert into public.universities (name, aliases, country_id, city_id, website_url, domains, source)
         select distinct on (t.country_id, public.normalize_text(t.name))
           t.name, parsed.aliases_arr, t.country_id, null::uuid, t.website_url, parsed.domains_arr, t.source
         from unnest(
           $1::text[], $2::jsonb[], $3::char(2)[], $4::text[], $5::jsonb[], $6::public.record_source[]
         ) as t(name, aliases, country_id, website_url, domains, source)
         cross join lateral (
           select array(select jsonb_array_elements_text(t.aliases)) as aliases_arr,
                  array(select jsonb_array_elements_text(t.domains)) as domains_arr
         ) parsed
         where public.normalize_text(t.name) is not null
         on conflict (country_id, city_id, name_norm) do update set
           website_url = coalesce(public.universities.website_url, excluded.website_url),
           domains = excluded.domains`,
        [
          batch.map((u) => u.name),
          batch.map((u) => JSON.stringify(u.aliases)),
          batch.map((u) => u.country_id),
          batch.map((u) => u.website_url),
          batch.map((u) => JSON.stringify(u.domains)),
          batch.map((u) => u.source),
        ]
      );
    }

    const countsRes = await client.query<{
      countries: string;
      cities: string;
      universities: string;
    }>(
      `select
         (select count(*)::text from public.countries) as countries,
         (select count(*)::text from public.cities) as cities,
         (select count(*)::text from public.universities) as universities`
    );

    console.log("Database totals after seed:", countsRes.rows[0]);
    console.log(`Seed completed in ${((Date.now() - startedAt) / 1000).toFixed(2)}s`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
