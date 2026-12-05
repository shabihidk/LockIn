import fs from "node:fs";
import path from "node:path";
import { Client } from "pg";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

async function main() {
  loadEnvLocal();
  const sqlArg = process.argv[2];
  if (!sqlArg) {
    console.error("Usage: tsx scripts/run-sql.ts <path-to-sql-file>");
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set in environment or .env.local");
    process.exit(1);
  }

  const sqlPath = path.resolve(process.cwd(), sqlArg);
  const sql = fs.readFileSync(sqlPath, "utf8");

  const client = new Client({
    connectionString: databaseUrl,
    ssl: { rejectUnauthorized: false },
  });

  client.on("notice", (msg) => {
    if (msg.message) {
      console.log(`[PG NOTICE] ${msg.message}`);
    }
  });

  await client.connect();
  try {
    await client.query(sql);
    console.log(`Executed SQL successfully: ${sqlArg}`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("SQL execution failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
