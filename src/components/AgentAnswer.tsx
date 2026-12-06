"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AgentResponse, Candidate, Reason } from "@/lib/search/types";
import { SpecimenTube } from "./SpecimenTube";

const ACTION_STYLE: Record<string, { bar: string; bg: string; label: string }> = {
  REUSE: { bar: "var(--color-reuse)", bg: "var(--color-reuse-soft)", label: "Reuse existing" },
  DUPLICATE_WARNING: { bar: "var(--color-warn)", bg: "var(--color-warn-soft)", label: "Duplicate risk" },
  CHOOSE_VARIANT: { bar: "var(--color-teal)", bg: "var(--color-teal-soft)", label: "Choose a variant" },
  USE_REPLACEMENT: { bar: "var(--color-warn)", bg: "var(--color-warn-soft)", label: "Use the replacement" },
  CREATE_NEW: { bar: "var(--color-create)", bg: "var(--color-create-soft)", label: "Create new" },
  CLARIFY: { bar: "var(--color-muted)", bg: "var(--color-line-2)", label: "Needs clarification" },
};

const CLASS_STYLE: Record<string, { tone: string; label: string }> = {
  EXACT_MATCH: { tone: "var(--color-reuse)", label: "Exact match" },
  PROBABLE_DUPLICATE: { tone: "var(--color-warn)", label: "Probable duplicate" },
  RELATED_DIFFERENT: { tone: "#6b7c8c", label: "Related, different" },
  NOT_FOR_NEW_USE: { tone: "var(--color-block)", label: "Not for new use" },
  WEAK_MATCH: { tone: "#aab3bb", label: "Weak match" },
};

const REASON_ICON: Record<Reason["status"], { sym: string; color: string }> = {
  match: { sym: "✓", color: "var(--color-reuse)" },
  partial: { sym: "≈", color: "var(--color-warn)" },
  mismatch: { sym: "✕", color: "var(--color-block)" },
  warn: { sym: "!", color: "var(--color-warn)" },
  info: { sym: "·", color: "var(--color-muted)" },
};

function ReasonChip({ r }: { r: Reason }) {
  const s = REASON_ICON[r.status];
  return (
    <span className="inline-flex items-baseline gap-1 rounded border border-line bg-panel px-1.5 py-0.5 text-[12.5px] text-ink-2" title={r.label}>
      <span style={{ color: s.color }} className="font-semibold" aria-label={r.status}>{s.sym}</span>
      <span className="text-muted">{r.label}:</span> {r.detail}
    </span>
  );
}

function CandidateRow({ c, primary }: { c: Candidate; primary: boolean }) {
  const cs = CLASS_STYLE[c.classification];
  return (
    <li className={`flex gap-4 px-4 py-3.5 ${primary ? "bg-panel" : ""}`}>
      <div className="flex w-14 shrink-0 flex-col items-center gap-1 pt-0.5">
        <SpecimenTube systemKey={c.systemKey} score={c.score} tone={cs.tone} size={40} label={`${c.score}% match, ${c.specimens[0] ?? "no specimen"}`} />
        <span className="text-[15px] font-semibold" style={{ color: cs.tone }}>{c.score}%</span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <Link href={`/codes/${c.code}`} className="font-semibold text-ink hover:text-teal hover:underline">{c.name}</Link>
          <span className="code text-[13px] text-ink-2">{c.code}</span>
          <span className="text-[12.5px] text-muted">v{c.version}</span>
          <span className="rounded-full px-2 py-px text-[12px] font-medium" style={{ color: cs.tone, background: `color-mix(in srgb, ${cs.tone} 12%, white)` }}>
            {cs.label}{c.duplicateOf ? ` of ${c.duplicateOf}` : ""}
          </span>
        </div>
        <div className="mt-0.5 text-[13px] text-muted">
          {[c.specimens[0], c.units.slice(0, 2).join(" or "), c.loinc ? `LOINC ${c.loinc}` : null, c.testType !== "ANALYTE" ? c.testType.toLowerCase() : null].filter(Boolean).join("  |  ")}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {c.reasons.map((r) => <ReasonChip key={r.key + r.detail} r={r} />)}
        </div>
        {c.replacedBy && (
          <div className="mt-2 text-[13px]">Use instead: <Link className="code text-teal hover:underline" href={`/codes/${c.replacedBy.code}`}>{c.replacedBy.code}</Link> <span className="text-muted">{c.replacedBy.name}</span></div>
        )}
      </div>
    </li>
  );
}

function StartDraft({ requestId, duplicate }: { requestId: string; duplicate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(!duplicate);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null);
    const res = await fetch("/api/drafts", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ fromRequestId: requestId, duplicateOverride: duplicate, justification: duplicate ? why : null }) });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) setErr(j.error); else router.push(`/drafts/${j.versionId}`);
  }
  if (!open) return <button onClick={() => setOpen(true)} className="mt-3 text-[13px] text-ink-2 underline underline-offset-2 hover:text-ink">Create a new code anyway</button>;
  return (
    <div className="mt-3">
      {duplicate && (
        <label className="block max-w-[60ch] text-[13px] text-ink-2">Why is a new code needed when {""}a matching code exists? This is recorded in the audit trail (A-22).
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} className="mt-1 w-full rounded-md border border-line bg-panel px-2.5 py-1.5 text-[14px]" /></label>
      )}
      <button onClick={go} disabled={busy || (duplicate && !why.trim())} className="mt-2 rounded-md bg-create px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-40">
        {busy ? "Creating draft" : duplicate ? "Create draft with justification" : "Start a draft from this request"}
      </button>
      {err && <div className="mt-2 text-[13px] text-block">{err}</div>}
    </div>
  );
}

export function AgentAnswer({ r }: { r: AgentResponse }) {
  const a = ACTION_STYLE[r.recommendation.action];
  const [summary, setSummary] = useState(r.summary);
  const [polished, setPolished] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!r.llm.enabled) return;
    let live = true;
    fetch("/api/ask/summary", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: r.requestId }) })
      .then((x) => x.json())
      .then((j) => { if (live && j.summary) { setSummary(j.summary); setPolished(true); } })
      .catch(() => {});
    return () => { live = false; };
  }, [r.requestId, r.llm.enabled]);

  const p = r.parsed;
  const shown = showAll ? r.candidates : r.candidates.slice(0, 5);

  return (
    <div className="overflow-hidden rounded-lg border border-line bg-panel">
      {/* verdict */}
      <div className="border-l-4 px-5 py-4" style={{ borderColor: a.bar, background: a.bg }}>
        <div className="text-[12.5px] font-medium" style={{ color: a.bar }}>{a.label}</div>
        <div className="mt-0.5 text-[18px] font-semibold leading-snug">{r.recommendation.headline}</div>
        <p className="mt-1 max-w-[68ch] text-[14px] text-ink-2">{r.recommendation.detail}</p>
        {r.recommendation.primaryCode && (
          <Link href={`/codes/${r.recommendation.primaryCode}`} className="mt-3 inline-block rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-white hover:bg-teal">
            Open {r.recommendation.primaryCode}
          </Link>
        )}
        {r.recommendation.action === "DUPLICATE_WARNING" && <StartDraft requestId={r.requestId} duplicate />}
        {r.recommendation.options && (
          <div className="mt-3 flex flex-wrap gap-2">
            {r.recommendation.options.map((o) => (
              <Link key={o.code} href={`/codes/${o.code}`} className="rounded-md border border-line bg-panel px-2.5 py-1.5 text-[13px] hover:border-teal">
                <span className="code">{o.code}</span> <span className="text-muted">{o.label}</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* understood */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-2 px-5 py-2.5 text-[13px] text-muted">
        <span>Analyte <b className="font-medium text-ink">{p.analyte ?? "not recognized"}</b></span>
        <span>Specimen <b className="font-medium text-ink">{p.specimen?.label ?? "any"}</b></span>
        <span>Result <b className="font-medium text-ink">{p.scale === "Qn" ? "quantitative" : p.scale === "Ord" ? "qualitative" : "any"}</b></span>
        {p.fasting && <span><b className="font-medium text-ink">Fasting</b></span>}
        <span>Intent <b className="font-medium text-ink">{p.intent === "CREATE" ? "create" : "find"}</b></span>
        <span className="ml-auto">Parsed by {p.parseMethod === "RULES" ? "rules" : "rules + AI"}, {Math.round(p.confidence * 100)}% confident</span>
      </div>

      <p className="max-w-[72ch] px-5 pt-3.5 text-[14px] leading-relaxed text-ink-2">
        {summary}
        {polished && <span className="ml-1 text-[12px] text-muted">(summary written by AI from the rule-based result)</span>}
      </p>

      {r.alerts.length > 0 && (
        <ul className="mx-5 mt-3 space-y-1.5">
          {r.alerts.map((al, i) => (
            <li key={i} className="rounded-md border border-warn/30 bg-warn-soft px-3 py-2 text-[13px] text-ink-2">
              <span className="font-semibold text-warn">{al.type === "DUPLICATE_IN_CATALOG" ? "Catalog duplicate" : al.type === "DRAFT_IN_PROGRESS" ? "Draft in progress" : al.type === "CONFLICTING_SYNONYM" ? "Conflicting synonym" : "Mapping issue"}.</span>{" "}
              {al.message}
            </li>
          ))}
        </ul>
      )}

      {r.proposal && (
        <div className="mx-5 mt-3 rounded-md border border-create/25 bg-create-soft px-4 py-3">
          <div className="text-[14px] font-semibold text-create">Proposed new Test Code (not saved)</div>
          <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[13px]">
            <dt className="text-muted">Suggested code</dt><dd className="code">{r.proposal.suggestedCode}</dd>
            <dt className="text-muted">Name</dt><dd>{r.proposal.suggestedName}</dd>
            <dt className="text-muted">Analyte</dt><dd>{r.proposal.component}</dd>
            <dt className="text-muted">Specimen</dt><dd>{r.proposal.specimen ?? "to confirm"}</dd>
            <dt className="text-muted">Result</dt><dd>{r.proposal.scale ?? "to confirm"}</dd>
          </dl>
          <ol className="mt-2 list-decimal pl-5 text-[13px] text-ink-2">
            {r.proposal.nextSteps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          <StartDraft requestId={r.requestId} duplicate={false} />
        </div>
      )}

      {r.candidates.length > 0 && (
        <>
          <div className="mt-4 flex items-baseline justify-between px-5 text-[13px] text-muted">
            <span>{r.candidates.every((c) => c.classification === "WEAK_MATCH") ? "Closest catalog entries - none of them is a match" : `${r.candidates.length} candidate${r.candidates.length > 1 ? "s" : ""}, ranked`}</span>
          </div>
          <ul className="mt-1.5 divide-y divide-line-2 border-t border-line-2">
            {shown.map((c, i) => <CandidateRow key={c.versionId} c={c} primary={i === 0} />)}
          </ul>
          {r.candidates.length > 5 && (
            <button onClick={() => setShowAll((s) => !s)} className="w-full border-t border-line-2 py-2 text-[13px] text-teal hover:bg-line-2">
              {showAll ? "Show fewer" : `Show ${r.candidates.length - 5} more`}
            </button>
          )}
        </>
      )}

      <details className="border-t border-line-2 px-5 py-2.5 text-[13px] text-muted">
        <summary className="cursor-pointer select-none">How this was decided</summary>
        <ol className="mt-2 space-y-1 pl-5" style={{ listStyle: "decimal" }}>
          {r.trace.map((t, i) => (
            <li key={i}><span className="font-medium text-ink-2">{t.tool}</span>{t.ms ? ` (${t.ms} ms)` : ""}: {t.summary}</li>
          ))}
        </ol>
        <p className="mt-2">Matching, duplicate detection and the recommendation are deterministic rules. {r.llm.enabled ? "AI is only used to interpret unclear wording and to phrase the summary." : "AI is not configured; everything shown came from rules."} {r.llm.note ?? ""}</p>
      </details>
    </div>
  );
}
