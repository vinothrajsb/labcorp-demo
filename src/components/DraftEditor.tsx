"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { DraftInputT } from "@/lib/drafts";
import type { Suggestion } from "@/lib/standards";
import type { Role } from "@/lib/users";
import type { ValidationReport } from "@/lib/validation";
import { SpecimenTube } from "./SpecimenTube";
import { StatusPill } from "./StatusPill";

type Meta = { versionId: string; version: string; status: string; availability: string; createdBy: string; previousVersionId: string | null; changeType: string;
  smeReviewRequired: boolean | null; materialReasons: string[] };
type History = { kind: string; role: string | null; who: string; action: string; detail: string | null; meaning: string | null; at: string }[];

const SPECIMEN_OPTIONS = [
  ["SERPL", "Serum or plasma (SST / Li-heparin)", "SERPL"], ["SER", "Serum (SST)", "SERPL"], ["FASTING_SERPL", "Serum or plasma, fasting", "SERPL"],
  ["NAF", "Plasma, sodium fluoride (grey)", "SERPL"], ["EDTA", "Whole blood, EDTA (lavender)", "BLD"], ["CITRATE", "Plasma, citrate (light blue)", "PPP"],
  ["URINE", "Urine, random", "UR"], ["URINE_24H", "Urine, 24-hour", "UR"], ["CSF", "Cerebrospinal fluid", "CSF"], ["SWAB_NP", "Nasopharyngeal swab", "RESP"],
] as const;
const DOMAINS = ["CHEMISTRY", "ENDOCRINOLOGY", "HEMATOLOGY", "COAGULATION", "URINALYSIS", "IMMUNOLOGY", "MICROBIOLOGY"];
const CHECK_COLOR = { PASS: "var(--color-reuse)", WARNING: "var(--color-warn)", BLOCKER: "var(--color-block)" } as const;
const CHECK_SYM = { PASS: "✓", WARNING: "!", BLOCKER: "✕" } as const;
const EDITABLE = ["DRAFT", "CHANGES_REQUESTED"];
const SIGN_QA = "I approve this Test Code version for publication";

const inputCls = "w-full rounded-md border border-line bg-panel px-2.5 py-1.5 text-[14px] outline-none focus:border-teal disabled:bg-paper disabled:text-ink-2";
function F({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-[13px] font-medium text-ink-2">{label}</span>
      {hint && <span className="ml-1.5 text-[12px] text-muted">{hint}</span>}
      <div className="mt-1">{children}</div>
    </label>
  );
}
function Card({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-panel">
      <div className="flex items-baseline justify-between border-b border-line-2 px-4 py-2.5"><h2 className="text-[14.5px] font-semibold">{title}</h2>{aside && <div className="text-[12.5px] text-muted">{aside}</div>}</div>
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

export function DraftEditor({ versionId, role, userId }: { versionId: string; role: Role; userId: string }) {
  const router = useRouter();
  const [d, setD] = useState<(DraftInputT & { meta: Meta }) | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [val, setVal] = useState<ValidationReport | null>(null);
  const [history, setHistory] = useState<History>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [sugg, setSugg] = useState<Suggestion[] | null>(null);
  const [units, setUnits] = useState<{ code: string; display: string }[]>([]);
  const [codes, setCodes] = useState<{ canonical_code: string; canonical_name: string }[]>([]);
  const [comment, setComment] = useState("");
  const [effective, setEffective] = useState(() => { const n = new Date(); return new Date(n.getTime() - n.getTimezoneOffset() * 60000).toISOString().slice(0, 10); });
  const [signed, setSigned] = useState(false);
  const [newSyn, setNewSyn] = useState("");

  const load = useCallback(async () => {
    const r = await fetch(`/api/drafts/${versionId}`).then((x) => x.json());
    if (r.error) { setMsg({ tone: "err", text: r.error }); return; }
    setD(r.draft); setSaved(JSON.stringify(stripMeta(r.draft))); setVal(r.validation); setHistory(r.history);
  }, [versionId]);
  useEffect(() => {
    fetch(`/api/drafts/${versionId}`).then((x) => x.json()).then((r) => {
      if (r.error) { setMsg({ tone: "err", text: r.error }); return; }
      setD(r.draft); setSaved(JSON.stringify(stripMeta(r.draft))); setVal(r.validation); setHistory(r.history);
    });
    fetch("/api/units").then((x) => x.json()).then((j) => setUnits(j.units ?? [])); fetch("/api/test-codes").then((x) => x.json()).then(setCodes);
  }, [versionId]);

  const editable = !!d && EDITABLE.includes(d.meta.status) && role === "REQUESTER";
  const dirty = !!d && JSON.stringify(stripMeta(d)) !== saved;
  const firstVersion = d?.meta.previousVersionId == null;
  const blockers = val?.checks.filter((c) => c.status === "BLOCKER") ?? [];

  const set = (fn: (x: DraftInputT & { meta: Meta }) => void) => setD((prev) => { if (!prev) return prev; const n = structuredClone(prev); fn(n); return n; });

  async function call(label: string, url: string, body?: unknown, method = "POST") {
    setBusy(label); setMsg(null);
    try {
      const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json();
      if (!r.ok) { setMsg({ tone: "err", text: j.error ?? "Request failed" }); return null; }
      return j;
    } finally { setBusy(null); }
  }
  async function save() {
    const j = await call("save", `/api/drafts/${versionId}`, { input: stripMeta(d!) }, "PUT");
    if (j) { setD(j.draft); setSaved(JSON.stringify(stripMeta(j.draft))); setVal(j.validation); setMsg({ tone: "ok", text: "Draft saved." }); }
  }
  async function submit() {
    if (dirty) { await save(); }
    const j = await call("submit", `/api/drafts/${versionId}/submit`);
    if (j) { setMsg({ tone: "ok", text: `Submitted as v${j.versionNumber}${j.changeType === "NEW" ? " (new Test Code)" : ` (${j.changeType.toLowerCase().replace("_", "-")} change)`}. ${j.status === "IN_SME_REVIEW" ? "Waiting for the Scientific SME." : "SME review not required - waiting for QA."}` }); load(); router.refresh(); }
  }
  async function decide(decision: "APPROVE" | "REQUEST_CHANGES") {
    const qa = d!.meta.status === "IN_QA_REVIEW";
    const j = await call(decision, `/api/drafts/${versionId}/review`, { decision, comment, effectiveFrom: qa ? effective : undefined, signatureMeaning: qa && decision === "APPROVE" ? (signed ? SIGN_QA : "") : undefined });
    if (j) { setComment(""); setSigned(false); setMsg({ tone: "ok", text: j.status === "PUBLISHED" ? `Published, effective ${j.effectiveFrom}.${j.superseded?.length ? ` v${j.superseded.join(", v")} superseded.` : ""}` : j.status === "IN_QA_REVIEW" ? "Approved - sent to QA." : "Changes requested - returned to the requester." }); load(); router.refresh(); }
  }
  async function withdraw() {
    const reason = prompt("Why is this draft being withdrawn? The code stays reserved and the history is kept.");
    if (reason === null) return;
    const j = await call("withdraw", `/api/drafts/${versionId}/withdraw`, { reason });
    if (j) router.push("/queue");
  }
  async function suggest() {
    const j = await call("suggest", `/api/drafts/${versionId}/suggest`, { semantics: d!.semantics, names: [d!.identity.name, d!.identity.short, ...d!.synonyms] });
    if (j) setSugg(j.suggestions);
  }
  function addSuggestion(s: Suggestion) {
    set((x) => {
      if (s.system === "LOINC") x.mappings = x.mappings.map((m) => (m.system === "LOINC" ? { ...m, isPrimary: false } : m));
      x.mappings = x.mappings.filter((m) => !(m.system === s.system && m.code === s.code));
      x.mappings.push({ system: s.system, code: s.code, display: s.display, status: "PROPOSED", isPrimary: s.system === "LOINC", context: s.system === "LOINC" ? "RESULT" : "SUBMISSION",
        source: "SUGGESTED", confidence: s.confidence, evidence: s.reasons.join("; ") });
    });
  }

  const sysKey = SPECIMEN_OPTIONS.find((o) => o[0] === d?.specimenKey)?.[2] ?? null;
  if (!d) return <div className="px-6 py-10 text-[14px] text-muted">{msg?.text ?? "Loading draft…"}</div>;
  const m = d.meta;
  const ro = !editable;
  const reviewStage = m.status === "IN_SME_REVIEW" ? "SME" : m.status === "IN_QA_REVIEW" ? "QA" : null;
  const canReview = reviewStage !== null && role === reviewStage && m.createdBy !== userId;

  return (
    <div className="mx-auto max-w-[1240px] px-6 py-7">
      <Link href="/queue" className="text-[13px] text-teal hover:underline">Work queue</Link>
      <header className="mt-2 flex flex-wrap items-start gap-4">
        <SpecimenTube systemKey={sysKey} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="text-[24px] font-semibold leading-tight">{d.identity.name || "Untitled draft"}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-2">
            <span className="code">{d.identity.code}</span>
            <span className="font-medium">v{m.version}</span>
            <WorkflowPill status={m.status} />
            {!firstVersion && <span>Change to a published code{m.changeType && m.status !== "DRAFT" ? ` (${m.changeType.toLowerCase().replace("_", "-")})` : ""}</span>}
            {firstVersion && <span>New Test Code</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && <button onClick={save} disabled={!dirty || !!busy} className="rounded-md border border-line bg-panel px-3 py-1.5 text-[13.5px] font-medium disabled:opacity-40">{busy === "save" ? "Saving" : dirty ? "Save draft" : "Saved"}</button>}
          {editable && <button onClick={submit} disabled={!!busy || blockers.length > 0} title={blockers.length ? "Resolve the blockers first" : ""} className="rounded-md bg-teal px-3 py-1.5 text-[13.5px] font-medium text-white disabled:opacity-40">{busy === "submit" ? "Submitting" : "Submit for review"}</button>}
          {editable && <button onClick={withdraw} disabled={!!busy} className="rounded-md px-3 py-1.5 text-[13.5px] text-block hover:bg-block-soft">Withdraw</button>}
          {m.status === "PUBLISHED" && <Link href={`/codes/${d.identity.code}`} className="rounded-md bg-ink px-3 py-1.5 text-[13.5px] font-medium text-white">Open published code</Link>}
        </div>
      </header>

      {msg && <div className={`mt-4 rounded-md px-3.5 py-2.5 text-[14px] ${msg.tone === "ok" ? "bg-reuse-soft text-reuse" : "bg-block-soft text-block"}`} role="status">{msg.text}</div>}
      {!editable && EDITABLE.includes(m.status) && role !== "REQUESTER" && <div className="mt-4 rounded-md bg-line-2 px-3.5 py-2.5 text-[14px] text-ink-2">Read-only: switch to the Requester role to edit this draft.</div>}
      {m.status === "CHANGES_REQUESTED" && <LastChangeRequest history={history} />}

      {canReview && (
        <section className="mt-5 rounded-lg border-l-4 border-teal bg-teal-soft px-5 py-4">
          <h2 className="text-[16px] font-semibold">{reviewStage === "SME" ? "Scientific review" : "QA review and publication"}</h2>
          <p className="mt-1 max-w-[70ch] text-[13.5px] text-ink-2">
            {reviewStage === "SME" ? "Check the analyte semantics, specimen and standards mappings. Approving also confirms the accepted mappings."
              : "Check completeness, compliance and the audit trail. Approving publishes this version as immutable and supersedes the previous one."}
          </p>
          {m.materialReasons.length > 0 && <p className="mt-2 text-[13.5px]"><b className="font-medium">Material changes detected:</b> {m.materialReasons.join("; ")}</p>}
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comments (required when requesting changes)" rows={2} className={`${inputCls} mt-3`} />
          {reviewStage === "QA" && (
            <div className="mt-3 flex flex-wrap items-center gap-4 text-[14px]">
              <label className="flex items-center gap-2">Effective from <input type="date" value={effective} onChange={(e) => setEffective(e.target.value)} className={`${inputCls} w-auto`} /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} /> Sign: &ldquo;{SIGN_QA}&rdquo;</label>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button onClick={() => decide("APPROVE")} disabled={!!busy || (reviewStage === "QA" && (!signed || blockers.length > 0))} className="rounded-md bg-reuse px-3.5 py-1.5 text-[13.5px] font-medium text-white disabled:opacity-40">
              {reviewStage === "SME" ? "Approve and send to QA" : "Approve and publish"}
            </button>
            <button onClick={() => decide("REQUEST_CHANGES")} disabled={!!busy || !comment.trim()} className="rounded-md border border-line bg-panel px-3.5 py-1.5 text-[13.5px] font-medium disabled:opacity-40">Request changes</button>
          </div>
        </section>
      )}
      {reviewStage && !canReview && (
        <div className="mt-4 rounded-md bg-line-2 px-3.5 py-2.5 text-[14px] text-ink-2">
          Waiting for {reviewStage === "SME" ? "the Scientific SME" : "QA"}.{role === reviewStage && m.createdBy === userId ? " You authored this version, so you can't review it (A-17)." : ` Switch to the ${reviewStage === "SME" ? "Scientific SME" : "QA approver"} role to review.`}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Card title="Identity" aside={!firstVersion ? "Code and name are frozen after first publication (A-21)" : undefined}>
            <div className="grid gap-3 sm:grid-cols-2">
              <F label="Canonical code" hint="unique, never reused"><input className={inputCls} disabled={ro || !firstVersion} value={d.identity.code} onChange={(e) => set((x) => { x.identity.code = e.target.value.toUpperCase(); })} /></F>
              <F label="Short name"><input className={inputCls} disabled={ro} value={d.identity.short} onChange={(e) => set((x) => { x.identity.short = e.target.value; })} /></F>
              <F label="Canonical name" wide><input className={inputCls} disabled={ro || !firstVersion} value={d.identity.name} onChange={(e) => set((x) => { x.identity.name = e.target.value; })} /></F>
              <F label="Description" wide><textarea rows={2} className={inputCls} disabled={ro} value={d.identity.description ?? ""} onChange={(e) => set((x) => { x.identity.description = e.target.value; })} /></F>
              <F label="Test type"><select className={inputCls} disabled={ro || !firstVersion} value={d.identity.testType} onChange={(e) => set((x) => { x.identity.testType = e.target.value as never; if (e.target.value === "PANEL") x.result = null; else x.result ??= { dataType: "QUANTITY", altUnits: [], unitCode: null, unitDisplay: null, precision: 1, valueSet: null }; })}>
                <option value="ANALYTE">Analyte</option><option value="PANEL">Panel</option><option value="CALCULATED">Calculated</option></select></F>
              <F label="Orderability" hint="A-01"><select className={inputCls} disabled={ro} value={d.identity.orderability} onChange={(e) => set((x) => { x.identity.orderability = e.target.value as never; })}>
                <option value="BOTH">Orderable and reportable</option><option value="ORDERABLE">Orderable only</option><option value="RESULT_ONLY">Result only</option></select></F>
              <F label="Clinical area"><select className={inputCls} disabled={ro || !firstVersion} value={d.identity.domain} onChange={(e) => set((x) => { x.identity.domain = e.target.value; })}>
                {DOMAINS.map((x) => <option key={x} value={x}>{x.charAt(0) + x.slice(1).toLowerCase()}</option>)}</select></F>
              <F label="Scope"><select className={inputCls} disabled={ro || !firstVersion} value={d.identity.local ? "LOCAL" : "GLOBAL"} onChange={(e) => set((x) => { x.identity.local = e.target.value === "LOCAL"; })}>
                <option value="GLOBAL">Global</option><option value="LOCAL">Local (site)</option></select></F>
            </div>
          </Card>

          <Card title="What it measures" aside="LOINC-style axes">
            <div className="grid gap-3 sm:grid-cols-3">
              <F label="Component (analyte)" wide><input className={inputCls} disabled={ro} value={d.semantics.component} onChange={(e) => set((x) => { x.semantics.component = e.target.value; })} /></F>
              <F label="Property" hint="MCnc, SCnc…"><input className={inputCls} disabled={ro} value={d.semantics.property ?? ""} onChange={(e) => set((x) => { x.semantics.property = e.target.value || null; })} /></F>
              <F label="System" hint="Ser/Plas, Bld, Urine…"><input className={inputCls} disabled={ro} value={d.semantics.system} onChange={(e) => set((x) => { x.semantics.system = e.target.value; })} /></F>
              <F label="Scale"><select className={inputCls} disabled={ro} value={d.semantics.scale} onChange={(e) => set((x) => { x.semantics.scale = e.target.value as never; })}>
                <option value="Qn">Quantitative</option><option value="Ord">Ordinal</option><option value="Nom">Nominal</option><option value="Nar">Narrative</option></select></F>
              <F label="Method" hint="only if it changes meaning (A-08)"><input className={inputCls} disabled={ro} value={d.semantics.method ?? ""} onChange={(e) => set((x) => { x.semantics.method = e.target.value || null; })} /></F>
            </div>
          </Card>

          {d.identity.testType !== "PANEL" && d.result && (
            <Card title="Result">
              <div className="grid gap-3 sm:grid-cols-3">
                <F label="Data type"><select className={inputCls} disabled={ro} value={d.result.dataType} onChange={(e) => set((x) => { x.result!.dataType = e.target.value as never; })}>
                  {["QUANTITY", "CODED", "TEXT", "RATIO"].map((t) => <option key={t} value={t}>{t.toLowerCase()}</option>)}</select></F>
                <F label="Default unit (UCUM)"><select className={inputCls} disabled={ro} value={d.result.unitCode ?? ""} onChange={(e) => set((x) => { const u = units.find((y) => y.code === e.target.value); x.result!.unitCode = u?.code ?? null; x.result!.unitDisplay = u?.display ?? null; })}>
                  <option value="">Select a unit</option>{units.map((u) => <option key={u.code} value={u.code}>{u.display} ({u.code})</option>)}</select></F>
                <F label="Decimals"><input type="number" min={0} max={6} className={inputCls} disabled={ro} value={d.result.precision ?? ""} onChange={(e) => set((x) => { x.result!.precision = e.target.value === "" ? null : Number(e.target.value); })} /></F>
                {d.result.dataType === "CODED" && <F label="Value set"><select className={inputCls} disabled={ro} value={d.result.valueSet ?? ""} onChange={(e) => set((x) => { x.result!.valueSet = e.target.value || null; })}>
                  <option value="">Select</option>{["VS_POS_NEG", "VS_NEG_TRACE_1_4PLUS", "VS_REACTIVE_NONREACTIVE", "VS_DETECTED_NOTDETECTED"].map((v) => <option key={v}>{v}</option>)}</select></F>}
              </div>
            </Card>
          )}

          <Card title="Specimen" aside="Template values are synthetic (A-27)">
            <F label="Specimen requirement" hint={d.identity.testType === "CALCULATED" ? "calculated tests inherit from inputs" : undefined}>
              <select className={inputCls} disabled={ro} value={d.specimenKey ?? ""} onChange={(e) => set((x) => { x.specimenKey = e.target.value || null; })}>
                <option value="">None</option>{SPECIMEN_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
            </F>
          </Card>

          {d.identity.testType === "PANEL" && (
            <Card title="Panel components" aside={`${d.components.length} components`}>
              <ol className="space-y-1.5 text-[14px]">
                {d.components.map((c, i) => (
                  <li key={c + i} className="flex items-center gap-2"><span className="w-5 text-right text-muted">{i + 1}.</span><span className="code">{c}</span>
                    <span className="flex-1 truncate text-ink-2">{codes.find((x) => x.canonical_code === c)?.canonical_name}</span>
                    {!ro && <button onClick={() => set((x) => { x.components.splice(i, 1); })} className="text-[13px] text-block">Remove</button>}</li>
                ))}
              </ol>
              {!ro && <CodePicker codes={codes} onPick={(c) => set((x) => { if (!x.components.includes(c)) x.components.push(c); })} label="Add component" />}
            </Card>
          )}

          {d.identity.testType === "CALCULATED" && (
            <Card title="Calculation" aside="Deterministic, versioned formula (A-26)">
              <div className="grid gap-3 sm:grid-cols-3">
                <F label="Formula name" wide><input className={inputCls} disabled={ro} value={d.calc?.name ?? ""} onChange={(e) => set((x) => { x.calc ??= { name: "", expr: "", formulaVersion: "1", inputs: [] }; x.calc.name = e.target.value; })} /></F>
                <F label="Formula version"><input className={inputCls} disabled={ro} value={d.calc?.formulaVersion ?? "1"} onChange={(e) => set((x) => { x.calc ??= { name: "", expr: "", formulaVersion: "1", inputs: [] }; x.calc.formulaVersion = e.target.value; })} /></F>
                <F label="Expression" wide><input className={inputCls} disabled={ro} value={d.calc?.expr ?? ""} onChange={(e) => set((x) => { x.calc ??= { name: "", expr: "", formulaVersion: "1", inputs: [] }; x.calc.expr = e.target.value; })} /></F>
              </div>
              <div className="mt-3 text-[13px] text-muted">Inputs: {d.calc?.inputs.map((i) => `${i.role}${i.code ? `=${i.code}` : ""}`).join(", ") || "none"}</div>
              {!ro && <CodePicker codes={codes} label="Add input test" onPick={(c) => set((x) => { x.calc ??= { name: "", expr: "", formulaVersion: "1", inputs: [] }; x.calc.inputs.push({ role: c.split("_")[0], code: c }); })} />}
            </Card>
          )}

          <Card title="Names and synonyms" aside="These make the code findable">
            <div className="flex flex-wrap gap-1.5">
              {d.synonyms.map((s, i) => (
                <span key={s + i} className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[13px]">{s}
                  {!ro && <button aria-label={`Remove ${s}`} onClick={() => set((x) => { x.synonyms.splice(i, 1); })} className="text-muted hover:text-block">×</button>}</span>
              ))}
              {!d.synonyms.length && <span className="text-[13px] text-muted">No synonyms yet.</span>}
            </div>
            {!ro && (
              <form className="mt-2.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (newSyn.trim()) { set((x) => { x.synonyms.push(newSyn.trim()); }); setNewSyn(""); } }}>
                <input value={newSyn} onChange={(e) => setNewSyn(e.target.value)} placeholder="Add a synonym, abbreviation or legacy name" className={inputCls} />
                <button className="rounded-md border border-line px-3 text-[13px]">Add</button>
              </form>
            )}
          </Card>

          <Card title="Standards mappings" aside="Suggestions start as proposed (A-23)">
            {d.mappings.length ? (
              <table className="w-full text-[13.5px]">
                <thead className="text-left text-[12.5px] text-muted"><tr><th className="pb-1.5 font-medium">Standard</th><th className="pb-1.5 font-medium">Code</th><th className="pb-1.5 font-medium">Display</th><th className="pb-1.5 font-medium">Status</th><th /></tr></thead>
                <tbody className="divide-y divide-line-2">
                  {d.mappings.map((mp, i) => (
                    <tr key={mp.system + mp.code}>
                      <td className="py-1.5 pr-2">{mp.system.replace("_", " ")}{mp.isPrimary ? <span className="ml-1 text-[12px] text-muted">primary</span> : null}</td>
                      <td className="code py-1.5 pr-2">{mp.code}</td>
                      <td className="py-1.5 pr-2 text-ink-2">{mp.display}{mp.confidence ? <span className="ml-1 text-[12px] text-muted">({Math.round(mp.confidence * 100)}% match)</span> : null}</td>
                      <td className="py-1.5 pr-2" style={{ color: mp.status === "PROPOSED" ? "var(--color-warn)" : "var(--color-reuse)" }}>{mp.status.toLowerCase()}</td>
                      <td className="py-1.5 text-right whitespace-nowrap">
                        {!ro && mp.status === "PROPOSED" && <button onClick={() => set((x) => { x.mappings[i].status = "VALIDATED"; })} className="mr-2 text-[13px] font-medium text-reuse">Accept</button>}
                        {!ro && <button onClick={() => set((x) => { x.mappings.splice(i, 1); })} className="text-[13px] text-block">Remove</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="text-[13.5px] text-muted">No mappings yet. Use &ldquo;Suggest standards&rdquo; to find LOINC and CDISC codes.</p>}
            <p className="mt-2 text-[12.5px] text-muted">UCUM and SNOMED specimen mappings are derived from the unit and specimen you choose.</p>
          </Card>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-5 lg:self-start">
          <Card title="Validation" aside={val ? <span style={{ color: CHECK_COLOR[val.overall] }} className="font-semibold">{val.overall === "PASS" ? "Ready" : val.overall === "WARNING" ? "Ready, with warnings" : `${blockers.length} blocker${blockers.length > 1 ? "s" : ""}`}</span> : null}>
            {dirty && <p className="mb-2 text-[12.5px] text-warn">Unsaved changes - save to re-run validation.</p>}
            <ul className="space-y-1.5">
              {val?.checks.filter((c) => c.status !== "PASS").map((c) => (
                <li key={c.check} className="flex gap-2 text-[13.5px]"><span className="w-4 shrink-0 text-center font-semibold" style={{ color: CHECK_COLOR[c.status] }}>{CHECK_SYM[c.status]}</span>
                  <span><b className="font-medium">{c.check}.</b> <span className="text-ink-2">{c.detail}</span></span></li>
              ))}
              {val && <li className="text-[13px] text-muted">{val.checks.filter((c) => c.status === "PASS").length} checks pass.</li>}
            </ul>
          </Card>

          {!ro && (
            <Card title="Suggest standards" aside="lookup_standard">
              <p className="text-[13px] text-ink-2">Finds LOINC and CDISC codes that match the analyte, system and scale above.</p>
              <button onClick={suggest} disabled={!!busy} className="mt-2.5 rounded-md bg-ink px-3 py-1.5 text-[13px] font-medium text-white disabled:opacity-40">{busy === "suggest" ? "Searching" : "Suggest standards"}</button>
              {sugg && (
                <ul className="mt-3 space-y-2.5">
                  {sugg.map((s) => (
                    <li key={s.system + s.code} className="rounded-md border border-line p-2.5 text-[13px]">
                      <div className="flex items-baseline justify-between gap-2"><span><span className="text-muted">{s.system.replace("_", " ")}</span> <b className="code">{s.code}</b></span>
                        <span className="font-semibold" style={{ color: s.confidence >= 0.85 ? "var(--color-reuse)" : "var(--color-warn)" }}>{Math.round(s.confidence * 100)}%</span></div>
                      <div className="mt-0.5 text-ink-2">{s.display}</div>
                      <div className="mt-0.5 text-[12px] text-muted">{s.reasons.join("; ")}{s.verified ? "" : " - code not yet verified against the release"}</div>
                      <button onClick={() => addSuggestion(s)} disabled={d.mappings.some((x) => x.system === s.system && x.code === s.code)} className="mt-1.5 text-[13px] font-medium text-teal disabled:text-muted">
                        {d.mappings.some((x) => x.system === s.system && x.code === s.code) ? "Added" : "Add as proposed"}</button>
                    </li>
                  ))}
                  {!sugg.length && <li className="text-[13px] text-muted">No matching codes in the reference set. Enter the mapping manually or leave it for the SME.</li>}
                </ul>
              )}
            </Card>
          )}

          <Card title="History">
            <ol className="space-y-2 text-[13px]">
              {history.map((h, i) => (
                <li key={i}><span className="text-muted">{new Date(h.at).toLocaleString()}</span><br />
                  <b className="font-medium">{h.action.toLowerCase().replaceAll("_", " ")}</b> by {h.who}{h.detail ? <span className="text-ink-2">: {h.detail}</span> : null}{h.meaning ? <span className="text-muted"> ({h.meaning})</span> : null}</li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function stripMeta(d: DraftInputT & { meta?: unknown }): DraftInputT {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { meta, ...rest } = d;
  return rest;
}

export function WorkflowPill({ status }: { status: string }) {
  const map: Record<string, [string, string]> = {
    DRAFT: ["Draft", "var(--color-create)"], CHANGES_REQUESTED: ["Changes requested", "var(--color-warn)"], IN_SME_REVIEW: ["In SME review", "var(--color-teal)"],
    IN_QA_REVIEW: ["In QA review", "var(--color-teal)"], PUBLISHED: ["Published", "var(--color-reuse)"], SUPERSEDED: ["Superseded", "var(--color-muted)"],
    RETIRED: ["Retired", "var(--color-block)"], WITHDRAWN: ["Withdrawn", "var(--color-muted)"],
  };
  const [label, tone] = map[status] ?? [status, "var(--color-muted)"];
  return <span className="inline-flex items-center gap-1.5 text-[13.5px]" style={{ color: tone }}><span className="h-2 w-2 rounded-full" style={{ background: tone }} aria-hidden />{label}</span>;
}

function LastChangeRequest({ history }: { history: History }) {
  const h = history.find((x) => x.kind === "approval" && x.action === "CHANGES_REQUESTED");
  if (!h) return null;
  return <div className="mt-4 rounded-md border border-warn/30 bg-warn-soft px-3.5 py-2.5 text-[14px]"><b className="font-medium">Changes requested by {h.who}:</b> {h.detail}</div>;
}

function CodePicker({ codes, onPick, label }: { codes: { canonical_code: string; canonical_name: string }[]; onPick: (c: string) => void; label: string }) {
  const [v, setV] = useState("");
  return (
    <form className="mt-2.5 flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = v.split(" ")[0]; if (codes.some((x) => x.canonical_code === c)) { onPick(c); setV(""); } }}>
      <input list="tcm-codes" value={v} onChange={(e) => setV(e.target.value)} placeholder="Type a code or name" className={inputCls} />
      <datalist id="tcm-codes">{codes.map((c) => <option key={c.canonical_code} value={`${c.canonical_code} ${c.canonical_name}`} />)}</datalist>
      <button className="whitespace-nowrap rounded-md border border-line px-3 text-[13px]">{label}</button>
    </form>
  );
}

export { StatusPill };
