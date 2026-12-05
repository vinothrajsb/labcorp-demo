import { NextResponse } from "next/server";
import { getTestCode } from "@/lib/catalog";
import { validateVersion } from "@/lib/validation";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const d = await getTestCode(code, new URL(req.url).searchParams.get("version") ?? undefined);
  if (!d) return NextResponse.json({ error: `No test code ${code}` }, { status: 404 });
  return NextResponse.json(await validateVersion(d.current.test_code_version_id));
}
