import { NextResponse } from "next/server";
import { q } from "@/lib/db";

export async function GET() {
  return NextResponse.json(await q(`SELECT request_id, channel, requester, request_text, parse_method, recommendation, created_at
    FROM test_code_request ORDER BY created_at DESC LIMIT 50`));
}
