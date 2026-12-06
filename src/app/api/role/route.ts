import { NextResponse } from "next/server";
import { ROLE_COOKIE, USERS, type Role } from "@/lib/users";

export async function POST(req: Request) {
  const { role } = await req.json().catch(() => ({}));
  if (!(role in USERS)) return NextResponse.json({ error: "Unknown role" }, { status: 400 });
  const res = NextResponse.json({ user: USERS[role as Role] });
  res.cookies.set(ROLE_COOKIE, role, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
