"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role, User } from "@/lib/users";

const OPTIONS: { role: Role; label: string; name: string }[] = [
  { role: "REQUESTER", label: "Requester / catalog admin", name: "R. Lee" },
  { role: "SME", label: "Scientific SME", name: "Dr. A. Patel" },
  { role: "QA", label: "QA approver", name: "J. Morgan" },
];

export function RoleSwitcher({ user }: { user: User }) {
  const router = useRouter();
  const [role, setRole] = useState<Role>(user.role);
  return (
    <div className="rounded-md border border-line bg-paper px-3 py-2.5">
      <label htmlFor="role" className="text-[12px] text-muted">Acting as (demo, A-28)</label>
      <select id="role" value={role} className="mt-1 w-full bg-transparent text-[13.5px] font-medium outline-none"
        onChange={async (e) => {
          const r = e.target.value as Role;
          setRole(r);
          await fetch("/api/role", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: r }) });
          router.refresh();
        }}>
        {OPTIONS.map((o) => <option key={o.role} value={o.role}>{o.name} ({o.role === "REQUESTER" ? "Requester" : o.role === "SME" ? "SME" : "QA"})</option>)}
      </select>
    </div>
  );
}
