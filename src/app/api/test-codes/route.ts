import { NextResponse } from "next/server";
import { listCatalog } from "@/lib/catalog";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const rows = await listCatalog({ domain: u.searchParams.get("domain") ?? undefined, type: u.searchParams.get("type") ?? undefined,
    status: u.searchParams.get("status") ?? undefined, text: u.searchParams.get("q") ?? undefined });
  return NextResponse.json(rows);
}
