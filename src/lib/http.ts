import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { DraftError } from "./drafts";

/** Wraps a route handler: business-rule errors become 400s with a readable message. */
export async function handle<T>(fn: () => Promise<T>) {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof DraftError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
    const msg = (e as Error).message ?? "";
    if (/immutable|cannot be deleted/.test(msg)) return NextResponse.json({ error: msg }, { status: 409 });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong on the server. Try again; if it persists, check the server log." }, { status: 500 });
  }
}
