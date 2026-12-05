import { NextResponse } from "next/server";
import { polishSummary } from "@/lib/agent/orchestrator";

export async function POST(req: Request) {
  const { requestId } = await req.json().catch(() => ({}));
  if (!requestId) return NextResponse.json({ summary: null });
  return NextResponse.json({ summary: await polishSummary(requestId) });
}
