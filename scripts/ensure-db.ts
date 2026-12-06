// Runs before `next build` and before `next start` (Render): applies pending migrations and,
// if the catalog is empty, loads the synthetic catalog. Never wipes existing data.
import "dotenv/config";
import { execSync } from "node:child_process";
import { pool } from "../src/lib/db";
import { applyMigrations } from "../src/lib/migrations";

(async () => {
  try {
    const client = await pool.connect();
    let empty = false;
    try {
      const applied = await applyMigrations(client);
      console.log(applied.length ? `[ensure-db] applied ${applied.join(", ")}` : "[ensure-db] schema up to date");
      empty = (await client.query(`SELECT count(*)::int n FROM test_code`)).rows[0].n === 0;
    } finally {
      client.release();
      await pool.end();
    }
    if (empty) {
      console.log("[ensure-db] empty catalog - loading synthetic data");
      execSync("npx tsx scripts/seed.ts", { stdio: "inherit" });
    }
  } catch (e) {
    console.warn("[ensure-db] skipped:", (e as Error).message);
  }
})();
