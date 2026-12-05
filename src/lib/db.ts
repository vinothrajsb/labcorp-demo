import { Pool, types, type QueryResultRow } from "pg";

// Return DATE columns as plain YYYY-MM-DD strings (no timezone shifting).
types.setTypeParser(1082, (v: string) => v);

const globalForPg = globalThis as unknown as { __tcmPool?: Pool };

export const pool =
  globalForPg.__tcmPool ??
  new Pool({
    connectionString:
      process.env.DATABASE_URL ?? process.env.POSTGRES_URL ?? "postgres://postgres:postgres@localhost:5432/tcm",
    max: 5,
    ssl: process.env.DATABASE_URL?.includes("sslmode=require")
      ? { rejectUnauthorized: false }
      : undefined,
  });

if (process.env.NODE_ENV !== "production") globalForPg.__tcmPool = pool;

export async function q<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await pool.query<T>(text, params);
  return res.rows;
}
