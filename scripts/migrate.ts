// Usage: npm run db:migrate            -> apply schema to an empty database
//        npm run db:reset              -> drop everything and re-apply (dev only)
import "dotenv/config";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pool } from "../src/lib/db";

async function main() {
  const reset = process.argv.includes("--reset");
  const client = await pool.connect();
  try {
    if (reset) {
      await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log("Dropped public schema");
    }
    const dir = path.join(process.cwd(), "db", "migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      await client.query(readFileSync(path.join(dir, f), "utf8"));
      console.log(`Applied ${f}`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
