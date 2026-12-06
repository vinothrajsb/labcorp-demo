import Link from "next/link";
import { connection } from "next/server";
import { WorkflowPill } from "@/components/DraftEditor";
import { currentUser } from "@/lib/users";
import { workQueue } from "@/lib/workflow";

/* eslint-disable @typescript-eslint/no-explicit-any */
const GROUPS = [
  { key: "mine", title: "Drafts and changes requested", statuses: ["DRAFT", "CHANGES_REQUESTED"], role: "REQUESTER", empty: "No drafts. Start one from Ask the catalog when no existing code fits, or from a code page with New version." },
  { key: "sme", title: "Waiting for scientific review", statuses: ["IN_SME_REVIEW"], role: "SME", empty: "Nothing waiting for the SME." },
  { key: "qa", title: "Waiting for QA approval", statuses: ["IN_QA_REVIEW"], role: "QA", empty: "Nothing waiting for QA." },
];

export default async function QueuePage() {
  await connection();
  const [user, { open, recent }] = await Promise.all([currentUser(), workQueue()]);
  const groups = [...GROUPS].sort((a, b) => (a.role === user.role ? -1 : b.role === user.role ? 1 : 0));
  return (
    <div className="mx-auto max-w-[1000px] px-6 py-10">
      <h1 className="text-[28px] font-semibold">Work queue</h1>
      <p className="mt-1 text-[14px] text-muted">You are acting as {user.name}, {user.label.toLowerCase()}. Items you can act on are listed first.</p>
      <div className="mt-6 space-y-6">
        {groups.map((g) => {
          const rows = open.filter((r: any) => g.statuses.includes(r.lifecycle_status));
          const mine = g.role === user.role;
          return (
            <section key={g.key} className={`rounded-lg border bg-panel ${mine ? "border-teal" : "border-line"}`}>
              <div className="flex items-baseline justify-between border-b border-line-2 px-5 py-3">
                <h2 className="text-[15px] font-semibold">{g.title} <span className="font-normal text-muted">({rows.length})</span></h2>
                {mine && <span className="text-[13px] font-medium text-teal">Your queue</span>}
              </div>
              {rows.length ? (
                <ul className="divide-y divide-line-2">
                  {rows.map((r: any) => (
                    <li key={r.test_code_version_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                      <Link href={`/drafts/${r.test_code_version_id}`} className="font-medium hover:text-teal hover:underline">{r.canonical_name}</Link>
                      <span className="code text-[13px] text-ink-2">{r.canonical_code} v{r.version_number}</span>
                      <WorkflowPill status={r.lifecycle_status} />
                      {r.change_type && r.lifecycle_status !== "DRAFT" && <span className="text-[13px] text-muted">{r.change_type.toLowerCase().replace("_", "-")}{r.sme_review_required === false ? ", SME bypassed" : ""}</span>}
                      <span className="ml-auto text-[13px] text-muted">{r.submitted_at ? `submitted ${new Date(r.submitted_at).toLocaleDateString()}` : `started ${new Date(r.created_at).toLocaleDateString()}`}</span>
                      {r.last_change_request && r.lifecycle_status === "CHANGES_REQUESTED" && <div className="w-full text-[13px] text-warn">Requested: {r.last_change_request}</div>}
                    </li>
                  ))}
                </ul>
              ) : <p className="px-5 py-4 text-[14px] text-muted">{g.empty}</p>}
            </section>
          );
        })}
        <section className="rounded-lg border border-line bg-panel">
          <div className="border-b border-line-2 px-5 py-3"><h2 className="text-[15px] font-semibold">Published or retired in the last 30 days</h2></div>
          {recent.length ? (
            <ul className="divide-y divide-line-2">
              {recent.map((r: any) => (
                <li key={r.test_code_version_id} className="flex flex-wrap items-center gap-x-4 px-5 py-3">
                  <Link href={`/codes/${r.canonical_code}`} className="font-medium hover:text-teal hover:underline">{r.canonical_name}</Link>
                  <span className="code text-[13px] text-ink-2">{r.canonical_code} v{r.version_number}</span>
                  <WorkflowPill status={r.lifecycle_status} />
                  <span className="ml-auto text-[13px] text-muted">{new Date(r.approved_at ?? r.retirement_date).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          ) : <p className="px-5 py-4 text-[14px] text-muted">Nothing published recently.</p>}
        </section>
      </div>
    </div>
  );
}
