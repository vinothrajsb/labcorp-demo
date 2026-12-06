// Tracked, forward-only SQL migrations (db/migrations/NNN_*.sql).
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";

export async function applyMigrations(client: PoolClient): Promise<string[]> {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await client.query<{ name: string }>(`SELECT name FROM schema_migrations`)).rows.map((r) => r.name));

  // Databases created before migration tracking existed already contain 001 + 002.
  if (!done.size) {
    const legacy = await client.query(`SELECT to_regclass('public.test_code') IS NOT NULL AS has_core, to_regclass('public.llm_usage') IS NOT NULL AS has_002`);
    if (legacy.rows[0].has_core) { await client.query(`INSERT INTO schema_migrations (name) VALUES ('001_schema.sql')`); done.add("001_schema.sql"); }
    if (legacy.rows[0].has_002) { await client.query(`INSERT INTO schema_migrations (name) VALUES ('002_mvp_support.sql')`); done.add("002_mvp_support.sql"); }
  }

  const dir = path.join(process.cwd(), "db", "migrations");
  const applied: string[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    await client.query("BEGIN");
    try {
      await client.query(readFileSync(path.join(dir, f), "utf8"));
      await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [f]);
      await client.query("COMMIT");
      applied.push(f);
    } catch (e) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${f} failed: ${(e as Error).message}`);
    }
  }
  return applied;
}
