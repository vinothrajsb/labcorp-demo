// Demo identities. There is no authentication in the MVP: the role switcher picks one of these
// (assumption A-28). Server-side workflow rules still check role and segregation of duties.
import { cookies } from "next/headers";

export type Role = "REQUESTER" | "SME" | "QA";
export type User = { id: string; name: string; role: Role; label: string };

export const USERS: Record<Role, User> = {
  REQUESTER: { id: "u.requester.lee", name: "R. Lee", role: "REQUESTER", label: "Requester / catalog admin" },
  SME: { id: "u.sme.patel", name: "Dr. A. Patel", role: "SME", label: "Scientific SME" },
  QA: { id: "u.qa.morgan", name: "J. Morgan", role: "QA", label: "QA approver" },
};

export const ROLE_COOKIE = "tcm_role";

export async function currentUser(): Promise<User> {
  const c = await cookies();
  const r = c.get(ROLE_COOKIE)?.value as Role | undefined;
  return USERS[r && r in USERS ? r : "REQUESTER"];
}
