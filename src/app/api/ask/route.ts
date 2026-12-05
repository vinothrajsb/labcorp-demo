import { NextResponse } from "next/server";
import { z } from "zod";
import { handleRequest } from "@/lib/agent/orchestrator";

// Common request contract for UI / API / Atlas / mock requests.
const Body = z.object({
  text: z.string().min(2).max(1000),
  channel: z.enum(["UI", "API", "ATLAS", "MOCK"]).default("UI"),
  requester: z.string().max(80).default("demo.user"),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Send { text: string } describing the test you need." }, { status: 400 });
  const { text, channel, requester } = parsed.data;
  try {
    return NextResponse.json(await handleRequest(text, channel, requester));
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Search failed. Check the database connection." }, { status: 500 });
  }
}
