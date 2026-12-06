// Usage: npm run db:migrate   -> apply pending migrations (tracked in schema_migrations)
//        npm run db:reset     -> drop everything and re-apply all (dev only)
import "dotenv/config";
import { pool } from "../src/lib/db";
import { applyMigrations } from "../src/lib/migrations";

async function main() {
  const reset = process.argv.includes("--reset");
  const client = await pool.connect();
  try {
    if (reset) {
      await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log("Dropped public schema");
    }
    const applied = await applyMigrations(client);
    console.log(applied.length ? `Applied ${applied.join(", ")}` : "No pending migrations");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
