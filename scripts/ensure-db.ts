// Runs before `next build` (e.g. on Vercel): if the database is reachable but empty,
// create the schema and load the synthetic catalog. Never wipes existing data.
import "dotenv/config";
import { execSync } from "node:child_process";
import { pool } from "../src/lib/db";

(async () => {
  try {
    const r = await pool.query(`SELECT to_regclass('public.test_code') IS NOT NULL AS ready`);
    await pool.end();
    if (r.rows[0].ready) { console.log("[ensure-db] schema present - nothing to do"); return; }
    console.log("[ensure-db] empty database - applying schema and loading synthetic catalog");
    execSync("npx tsx scripts/migrate.ts", { stdio: "inherit" });
    execSync("npx tsx scripts/seed.ts", { stdio: "inherit" });
  } catch (e) {
    console.warn("[ensure-db] skipped (database not reachable):", (e as Error).message);
  }
})();
