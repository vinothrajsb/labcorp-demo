"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Role } from "@/lib/users";

type Impact = { usage: { usage_type: string; consumer_id: string; consumer_name: string; version_number: string }[]; panels: { canonical_code: string; canonical_name: string }[]; calcs: { canonical_code: string; canonical_name: string }[] };
const SIGN = "I approve retirement of this Test Code";

export function CodeActions({ code, role, published, openDraft }: { code: string; role: Role; published: boolean; openDraft: { versionId: string; version: string; status: string } | null }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [retireOpen, setRetireOpen] = useState(false);
  const [impact, setImpact] = useState<Impact | null>(null);
  const [reason, setReason] = useState("");
  const [replacement, setReplacement] = useState("");
  const [signed, setSigned] = useState(false);

  async function newVersion() {
    const summary = prompt("What will change in the new version?");
    if (summary === null) return;
    setBusy(true); setErr(null);
    const r = await fetch(`/api/test-codes/${code}/new-version`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ summary }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) setErr(j.error); else router.push(`/drafts/${j.versionId}`);
  }
  async function openRetire() {
    setRetireOpen(true);
    setImpact(await fetch(`/api/test-codes/${code}/impact`).then((x) => x.json()));
  }
  async function doRetire() {
    setBusy(true); setErr(null);
    const r = await fetch(`/api/test-codes/${code}/retire`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason, replacementCode: replacement.trim() || null, signatureMeaning: signed ? SIGN : "" }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) setErr(j.error); else { setRetireOpen(false); router.refresh(); }
  }

  const inReview = openDraft && ["IN_SME_REVIEW", "IN_QA_REVIEW"].includes(openDraft.status);
  const usedBy = impact ? impact.usage.length + impact.panels.length + impact.calcs.length : 0;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2">
        {openDraft && (
          <Link href={`/drafts/${openDraft.versionId}`} className="rounded-md bg-teal px-3 py-1.5 text-[13.5px] font-medium text-white">
            {inReview ? `Open v${openDraft.version} in review` : `Open draft v${openDraft.version}`}
          </Link>
        )}
        {role === "REQUESTER" && published && !openDraft && (
          <button onClick={newVersion} disabled={busy} className="rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-white disabled:opacity-40">Start a new version</button>
        )}
        {role === "QA" && published && (
          <button onClick={openRetire} disabled={busy} className="rounded-md border border-block/40 px-3 py-1.5 text-[13.5px] font-medium text-block hover:bg-block-soft">Retire this code</button>
        )}
        {role !== "REQUESTER" && published && !openDraft && <span className="text-[13px] text-muted">Switch to the Requester role to change this code.</span>}
      </div>
      {err && <div className="mt-3 rounded-md bg-block-soft px-3.5 py-2.5 text-[14px] text-block" role="alert">{err}</div>}

      {retireOpen && (
        <div className="mt-4 rounded-lg border border-block/30 bg-panel px-5 py-4">
          <h2 className="text-[16px] font-semibold">Retire {code}</h2>
          <p className="mt-1 text-[13.5px] text-ink-2">Retired versions stay readable for existing studies. The code becomes unavailable for new use and search points to the replacement (A-12, A-20).</p>
          <h3 className="mt-3 text-[13px] font-medium text-muted">Impact</h3>
          {!impact ? <p className="text-[13.5px] text-muted">Checking where this code is used…</p> : usedBy === 0 ? <p className="text-[13.5px] text-reuse">Not used by any recorded study, assay, kit, active panel or calculation.</p> : (
            <ul className="mt-1 space-y-0.5 text-[13.5px] text-warn">
              {impact.usage.map((u) => <li key={u.consumer_id}>{u.usage_type.toLowerCase().replace("_", " ")} {u.consumer_name} (uses v{u.version_number})</li>)}
              {impact.panels.map((p) => <li key={p.canonical_code}>active panel {p.canonical_code} {p.canonical_name}</li>)}
              {impact.calcs.map((p) => <li key={p.canonical_code}>calculated test {p.canonical_code} {p.canonical_name}</li>)}
            </ul>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-[13px] font-medium text-ink-2">Reason<textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 text-[14px] font-normal" /></label>
            <label className="block text-[13px] font-medium text-ink-2">Replacement code (optional)<input value={replacement} onChange={(e) => setReplacement(e.target.value.toUpperCase())} placeholder="e.g. LIPASE_SERPL" className="mt-1 w-full rounded-md border border-line px-2.5 py-1.5 text-[14px] font-normal" /></label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} /> Sign: &ldquo;{SIGN}&rdquo;</label>
          <div className="mt-3 flex gap-2">
            <button onClick={doRetire} disabled={busy || !reason.trim() || !signed} className="rounded-md bg-block px-3.5 py-1.5 text-[13.5px] font-medium text-white disabled:opacity-40">Retire</button>
            <button onClick={() => setRetireOpen(false)} className="rounded-md border border-line px-3.5 py-1.5 text-[13.5px]">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
