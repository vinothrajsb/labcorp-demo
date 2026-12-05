import { NextResponse } from "next/server";
import { getTestCode } from "@/lib/catalog";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const d = await getTestCode(code, new URL(req.url).searchParams.get("version") ?? undefined);
  return d ? NextResponse.json(d) : NextResponse.json({ error: `No test code ${code}` }, { status: 404 });
}
