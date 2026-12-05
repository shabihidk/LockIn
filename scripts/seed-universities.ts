import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";
import {
  dedupeRorAndHipo,
  type CitySeedRow,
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
  AE: "AED", AT: "EUR", AU: "AUD", BE: "EUR", CA: "CAD", CH: "CHF", CN: "CNY",
  DE: "EUR", DK: "DKK", ES: "EUR", FI: "EUR", FR: "EUR", GB: "GBP", HK: "HKD",
  IE: "EUR", IN: "INR", IT: "EUR", JP: "JPY", KR: "KRW", MY: "MYR", NL: "EUR",
  NO: "NOK", NZ: "NZD", PK: "PKR", PT: "EUR", QA: "QAR", SA: "SAR", SE: "SEK",
  SG: "SGD", TR: "TRY", US: "USD",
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
  // 1. Primary: Zenodo concept record (redirects to latest version)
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
      console.warn(`Zenodo metadata lookup returned ${zenRes.status}; falling back to GitHub API...`);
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

  throw new Error(
    "Could not resolve ROR v2 zip from Zenodo or GitHub (ror-community/ror-data). Place ror-v2-data.json in data/seed/ manually."
  );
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

async function downloadSnapshots(seedDir: string) {
  fs.mkdirSync(seedDir, { recursive: true });

  const hipoOut = path.join(seedDir, "world_universities_and_domains.json");
  console.log("Downloading Hipo university-domains-list...");
  const hipoRes = await fetch(HIPO_URL, { headers: { "User-Agent": SEED_USER_AGENT } });
  if (!hipoRes.ok) throw new Error(`Hipo download failed: ${hipoRes.status}`);
  fs.writeFileSync(hipoOut, await hipoRes.text(), "utf8");
  console.log(`Saved ${hipoOut}`);

  console.log("Resolving latest ROR v2 data dump...");
  const rorZipUrl = await resolveRorZipUrl();
  const zipPath = path.join(seedDir, "_ror-download.zip");
  const extractDir = path.join(seedDir, "_ror-extract");
  const rorOut = path.join(seedDir, "ror-v2-data.json");

  try {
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

async function main() {
  loadEnvLocal();
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const doDownload = args.includes("--download");
  const limitArg = args.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? Number.parseInt(limitArg.split("=")[1] ?? "", 10) : null;

  const seedDir = path.resolve(process.cwd(), "data", "seed");
  if (doDownload) {
    await downloadSnapshots(seedDir);
    return;
  }

  const rorPath = path.join(seedDir, "ror-v2-data.json");
  const hipoPath = path.join(seedDir, "world_universities_and_domains.json");
  if (!fs.existsSync(rorPath) && !fs.existsSync(hipoPath)) {
    throw new Error(
      "No seed snapshots found in data/seed/. Run `npm run seed:universities -- --download` or place ror-v2-data.json / world_universities_and_domains.json in data/seed/."
    );
  }

  const startedAt = Date.now();
  let rorRecords = readJsonArray<RorRecord>(rorPath);
  let hipoRecords = readJsonArray<HipoRecord>(hipoPath);
  if (limit && Number.isFinite(limit) && limit > 0) {
    rorRecords = rorRecords.slice(0, limit);
    hipoRecords = hipoRecords.slice(0, limit);
  }

  const result = dedupeRorAndHipo(rorRecords, hipoRecords, DEFAULT_COUNTRY_CURRENCIES);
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
    // 1. Countries (batch 250)
    for (const batch of chunk(result.countries, 250)) {
      await client.query(
        `insert into public.countries (id, name, aliases, currency_code, continent_code)
         select * from unnest($1::char(2)[], $2::text[], $3::text[], $4::char(3)[], $5::char(2)[])
         on conflict (id) do update set
           name = excluded.name,
           currency_code = coalesce(excluded.currency_code, public.countries.currency_code),
           continent_code = coalesce(excluded.continent_code, public.countries.continent_code)`,
        [
          batch.map((c) => c.id),
          batch.map((c) => c.name),
          batch.map((c) => `{${c.aliases.map((a) => `"${a.replace(/"/g, '\\"')}"`).join(",")}}`),
          batch.map((c) => c.currency_code),
          batch.map((c) => c.continent_code),
        ]
      );
    }

    // 2. Cities -> resolve UUID map for universities
    const cityIdByKey = new Map<string, string>();
    const geoCities = result.cities.filter(
      (c): c is CitySeedRow & { geonames_id: number } => c.geonames_id !== null
    );
    for (const batch of chunk(geoCities, 500)) {
      const res = await client.query<{ id: string; geonames_id: string }>(
        `insert into public.cities (country_id, name, admin1_code, admin1_name, geonames_id, latitude, longitude, source)
         select * from unnest(
           $1::char(2)[], $2::text[], $3::text[], $4::text[],
           $5::bigint[], $6::numeric[], $7::numeric[], $8::public.record_source[]
         )
         on conflict (geonames_id) do update set
           name = excluded.name,
           admin1_code = excluded.admin1_code,
           admin1_name = excluded.admin1_name,
           latitude = excluded.latitude,
           longitude = excluded.longitude
         returning id, geonames_id::text`,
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
        cityIdByKey.set(`geo:${row.geonames_id}`, row.id);
      }
    }

    const nonGeoCities = result.cities.filter((c) => c.geonames_id === null);
    for (const batch of chunk(nonGeoCities, 500)) {
      const res = await client.query<{
        id: string;
        country_id: string;
        name_norm: string;
        admin1_code: string | null;
      }>(
        `insert into public.cities (country_id, name, admin1_code, admin1_name, latitude, longitude, source)
         select * from unnest(
           $1::char(2)[], $2::text[], $3::text[], $4::text[],
           $5::numeric[], $6::numeric[], $7::public.record_source[]
         )
         on conflict (country_id, name_norm, admin1_code) do update set
           name = excluded.name,
           admin1_name = coalesce(excluded.admin1_name, public.cities.admin1_name)
         returning id, country_id, name_norm, admin1_code`,
        [
          batch.map((c) => c.country_id),
          batch.map((c) => c.name),
          batch.map((c) => c.admin1_code),
          batch.map((c) => c.admin1_name),
          batch.map((c) => c.latitude),
          batch.map((c) => c.longitude),
          batch.map(() => "seed_ror"),
        ]
      );
      for (const row of res.rows) {
        cityIdByKey.set(
          `name:${row.country_id}:${row.name_norm}:${row.admin1_code ?? ""}`,
          row.id
        );
      }
    }

    // 3. Universities: ROR-backed vs cityless Hipo-only
    const rorUnis = result.universities.filter(
      (u): u is UniversitySeedRow & { ror_id: string } => u.ror_id !== null
    );
    for (const batch of chunk(rorUnis, 500)) {
      await client.query(
        `insert into public.universities (ror_id, name, aliases, country_id, city_id, website_url, domains, source)
         select t.ror_id, t.name, parsed.aliases_arr, t.country_id, t.city_id, t.website_url, parsed.domains_arr, t.source
         from unnest(
           $1::text[], $2::text[], $3::jsonb[], $4::char(2)[],
           $5::uuid[], $6::text[], $7::jsonb[], $8::public.record_source[]
         ) as t(ror_id, name, aliases, country_id, city_id, website_url, domains, source)
         cross join lateral (
           select array(select jsonb_array_elements_text(t.aliases)) as aliases_arr,
                  array(select jsonb_array_elements_text(t.domains)) as domains_arr
         ) parsed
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
    for (const batch of chunk(hipoUnis, 500)) {
      await client.query(
        `insert into public.universities (name, aliases, country_id, city_id, website_url, domains, source)
         select t.name, parsed.aliases_arr, t.country_id, null::uuid, t.website_url, parsed.domains_arr, t.source
         from unnest(
           $1::text[], $2::jsonb[], $3::char(2)[], $4::text[], $5::jsonb[], $6::public.record_source[]
         ) as t(name, aliases, country_id, website_url, domains, source)
         cross join lateral (
           select array(select jsonb_array_elements_text(t.aliases)) as aliases_arr,
                  array(select jsonb_array_elements_text(t.domains)) as domains_arr
         ) parsed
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

    console.log(`Seed completed in ${((Date.now() - startedAt) / 1000).toFixed(2)}s`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
