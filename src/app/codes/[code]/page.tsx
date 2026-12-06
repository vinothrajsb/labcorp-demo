import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTestCode } from "@/lib/catalog";
import { validateVersion, type CheckStatus } from "@/lib/validation";
import { SpecimenTube } from "@/components/SpecimenTube";
import { StatusPill } from "@/components/StatusPill";
import { systemKey } from "@/lib/normalize";
import { CodeActions } from "@/components/CodeActions";
import { currentUser } from "@/lib/users";

/* eslint-disable @typescript-eslint/no-explicit-any */
const CHECK: Record<CheckStatus, { color: string; sym: string; label: string }> = {
  PASS: { color: "var(--color-reuse)", sym: "✓", label: "Pass" },
  WARNING: { color: "var(--color-warn)", sym: "!", label: "Warning" },
  BLOCKER: { color: "var(--color-block)", sym: "✕", label: "Blocker" },
};
const STD_LABEL: Record<string, string> = { LOINC: "LOINC", CDISC_LBTESTCD: "CDISC LBTESTCD", CDISC_LBTEST: "CDISC LBTEST", SNOMED_CT: "SNOMED CT", UCUM: "UCUM", CPT: "CPT" };
const d10 = (x: unknown) => (x ? String(x instanceof Date ? x.toISOString() : x).slice(0, 10) : "");

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-panel">
      <div className="flex items-baseline justify-between border-b border-line-2 px-5 py-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {aside && <div className="text-[13px] text-muted">{aside}</div>}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return (<><dt className="text-muted">{k}</dt><dd>{v || <span className="text-muted">-</span>}</dd></>);
}

export default async function CodePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ version?: string }> }) {
  await connection();
  const { code } = await params;
  const { version } = await searchParams;
  const d = await getTestCode(code, version);
  if (!d) notFound();
  const { tc, current: v, semantic: s } = d;
  const val = await validateVersion(v.test_code_version_id);
  const user = await currentUser();
  const open = d.versions.find((x: any) => ["DRAFT", "CHANGES_REQUESTED", "IN_SME_REVIEW", "IN_QA_REVIEW"].includes(x.lifecycle_status));
  const hasPublished = d.versions.some((x: any) => x.lifecycle_status === "PUBLISHED");
  const sys = s?.system_code ? systemKey(s.system_code) : null;
  const rd: any = d.results[0];
  const groups = [...new Set(val.checks.map((c) => c.group))];

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-8">
      <Link href="/catalog" className="text-[13px] text-teal hover:underline">Catalog</Link>
      <header className="mt-3 flex gap-5">
        <SpecimenTube systemKey={sys} size={64} />
        <div className="min-w-0">
          <h1 className="text-[28px] font-semibold leading-tight">{tc.canonical_name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-2">
            <span className="code">{tc.canonical_code}</span>
            <StatusPill lifecycle={v.lifecycle_status} availability={v.availability_status} version={v.version_number} />
            <span>{tc.test_type.charAt(0) + tc.test_type.slice(1).toLowerCase()}, {tc.orderability === "BOTH" ? "orderable and reportable" : tc.orderability === "ORDERABLE" ? "orderable" : "result only"}</span>
            <span>{tc.global_or_local === "LOCAL" ? "Local (site) code" : "Global code"}</span>
          </div>
          {tc.description && <p className="mt-2 max-w-[70ch] text-[14px] text-ink-2">{tc.description}</p>}
        </div>
      </header>

      <CodeActions code={tc.canonical_code} role={user.role} published={hasPublished}
        openDraft={open ? { versionId: open.test_code_version_id, version: open.version_number, status: open.lifecycle_status } : null} />

      {tc.replaced_by_code && (
        <div className="mt-5 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 text-[14px]">
          Not for new use. Use <Link href={`/codes/${tc.replaced_by_code}`} className="code text-teal hover:underline">{tc.replaced_by_code}</Link> ({tc.replaced_by_name}) instead.
        </div>
      )}
      {d.versions.filter((x: any) => x.lifecycle_status !== "WITHDRAWN").length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">Version</span>
          {d.versions.filter((x: any) => x.lifecycle_status !== "WITHDRAWN").map((x: any) => (
            <Link key={x.version_number} href={["DRAFT", "CHANGES_REQUESTED", "IN_SME_REVIEW", "IN_QA_REVIEW"].includes(x.lifecycle_status) ? `/drafts/${x.test_code_version_id}` : `/codes/${tc.canonical_code}?version=${x.version_number}`}
              className={`rounded-md border px-2.5 py-1 ${x.version_number === v.version_number ? "border-ink bg-ink text-white" : "border-line bg-panel hover:border-teal"}`}>
              v{x.version_number} <span className="opacity-70">{x.lifecycle_status.toLowerCase()}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="mt-6 grid gap-5">
        <Section title="Validation" aside={<span style={{ color: CHECK[val.overall].color }} className="font-semibold">{val.overall === "PASS" ? "All checks pass" : val.overall === "WARNING" ? "Passes with warnings" : "Blocked"}</span>}>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g}>
                <h3 className="text-[13px] font-medium text-muted">{g}</h3>
                <ul className="mt-1.5 space-y-1.5">
                  {val.checks.filter((c) => c.group === g).map((c) => (
                    <li key={c.check} className="flex gap-2 text-[14px]">
                      <span className="w-4 shrink-0 text-center font-semibold" style={{ color: CHECK[c.status].color }} aria-label={CHECK[c.status].label}>{CHECK[c.status].sym}</span>
                      <span><span className="font-medium">{c.check}.</span> <span className="text-ink-2">{c.detail}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <div className="grid gap-5 md:grid-cols-2">
          <Section title="What it measures" aside="LOINC-style axes">
            <dl className="grid grid-cols-[max-content_1fr] gap-x-5 gap-y-1.5 text-[14px]">
              <Field k="Component" v={s?.component_display} />
              <Field k="Property" v={s?.property_code} />
              <Field k="Time" v={s?.time_aspect_display} />
              <Field k="System" v={s?.system_display} />
              <Field k="Scale" v={s?.scale_display} />
              <Field k="Method" v={s?.method_display} />
            </dl>
          </Section>
          <Section title="Result">
            {rd ? (
              <dl className="grid grid-cols-[max-content_1fr] gap-x-5 gap-y-1.5 text-[14px]">
                <Field k="Data type" v={rd.result_data_type.toLowerCase()} />
                <Field k="Default unit" v={rd.default_unit_display ? `${rd.default_unit_display} (UCUM ${rd.default_unit_code})` : <span className="text-block">missing</span>} />
                <Field k="Permitted units" v={(rd.units as any[]).map((u) => u.unit_display).join(", ")} />
                <Field k="Decimals" v={rd.decimal_precision?.toString()} />
                <Field k="Value set" v={rd.coded_value_set_id} />
              </dl>
            ) : <p className="text-[14px] text-muted">Panels report through their components.</p>}
          </Section>
        </div>

        <Section title="Names and synonyms" aside={`${d.terms.length} searchable terms`}>
          <div className="flex flex-wrap gap-1.5">
            {d.terms.map((t: any) => (
              <span key={t.term_text} className={`rounded border px-2 py-0.5 text-[13px] ${t.is_preferred ? "border-ink font-medium" : "border-line text-ink-2"}`} title={t.term_type.toLowerCase().replaceAll("_", " ")}>
                {t.term_text} <span className="text-[11.5px] text-muted">{t.term_type.toLowerCase().replaceAll("_", " ")}</span>
              </span>
            ))}
          </div>
        </Section>

        <Section title="Standards mappings">
          <table className="w-full text-[14px]">
            <thead className="text-left text-[13px] text-muted"><tr><th className="pb-2 font-medium">Standard</th><th className="pb-2 font-medium">Code</th><th className="pb-2 font-medium">Display</th><th className="pb-2 font-medium">Context</th><th className="pb-2 font-medium">Status</th></tr></thead>
            <tbody className="divide-y divide-line-2">
              {d.mappings.map((m: any) => (
                <tr key={m.mapping_id}>
                  <td className="py-1.5 pr-3">{STD_LABEL[m.standard_system] ?? m.standard_system}{m.is_primary ? <span className="ml-1 text-[12px] text-muted">primary</span> : null}</td>
                  <td className="code py-1.5 pr-3">{m.code}</td>
                  <td className="py-1.5 pr-3 text-ink-2">{m.display}{m.evidence_reference?.startsWith("DELIBERATE") ? <div className="text-[12.5px] text-block">{m.evidence_reference}</div> : null}</td>
                  <td className="py-1.5 pr-3 text-ink-2">{m.mapping_context.toLowerCase()}</td>
                  <td className="py-1.5" style={{ color: m.mapping_status === "APPROVED" ? "var(--color-reuse)" : "var(--color-warn)" }}>{m.mapping_status.toLowerCase()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.mappings.length && <p className="text-[14px] text-muted">No mappings yet.</p>}
        </Section>

        {d.specimens.map((sp: any) => (
          <Section key={sp.specimen_requirement_id} title="Specimen" aside="Synthetic values - not validated requirements">
            <div className="flex gap-5">
              <SpecimenTube systemKey={sys} size={52} />
              <div className="grid flex-1 gap-5 md:grid-cols-2">
                <dl className="grid grid-cols-[max-content_1fr] gap-x-5 gap-y-1.5 text-[14px]">
                  <Field k="Specimen" v={sp.specimen_type_display} />
                  <Field k="Container" v={`${sp.container_type_code.replaceAll("_", " ").toLowerCase()}${sp.container_additive_code ? `, ${sp.container_additive_code.replaceAll("_", " ").toLowerCase()}` : ""}`} />
                  <Field k="Volume" v={`${sp.preferred_volume} ${sp.volume_unit} preferred, ${sp.minimum_volume} ${sp.volume_unit} minimum`} />
                  <Field k="Patient prep" v={sp.patient_preparation} />
                  <Field k="Collection" v={sp.collection_instruction} />
                  <Field k="Rejection" v={sp.rejection_criteria} />
                </dl>
                <div>
                  <h3 className="text-[13px] font-medium text-muted">Stability</h3>
                  <ul className="mt-1.5 space-y-1 text-[14px]">
                    {(sp.stability as any[]).map((st) => (
                      <li key={st.stability_rule_id}>{st.temperature_category.replace("_", " ").toLowerCase()} ({st.minimum_temperature} to {st.maximum_temperature} °C): <b className="font-medium">{st.maximum_duration}</b>{st.freeze_thaw_limit ? `, ${st.freeze_thaw_limit} freeze-thaw` : ""}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </Section>
        ))}

        {(d.components.length > 0 || d.usedInPanels.length > 0 || d.calc) && (
          <div className="grid gap-5 md:grid-cols-2">
            {d.components.length > 0 && (
              <Section title="Panel components" aside={`${d.components.length} in order`}>
                <ol className="space-y-1 text-[14px]" style={{ listStyle: "decimal", paddingLeft: "1.25rem" }}>
                  {d.components.map((c: any) => (
                    <li key={c.canonical_code}>
                      <Link href={`/codes/${c.canonical_code}`} className="hover:text-teal hover:underline">{c.canonical_name}</Link>{" "}
                      <span className="code text-[12.5px] text-muted">{c.canonical_code}</span>
                      {c.test_type === "PANEL" && <span className="ml-1 text-[12.5px] text-muted">sub-panel</span>}
                      {(c.lifecycle_status !== "PUBLISHED" || c.availability_status !== "ACTIVE") && <span className="ml-1 text-[12.5px] text-block">{c.lifecycle_status.toLowerCase()}</span>}
                    </li>
                  ))}
                </ol>
              </Section>
            )}
            {d.calc && (
              <Section title="Calculation" aside={`Formula v${d.calc.formula_version}`}>
                <div className="text-[14px] font-medium">{d.calc.formula_name}</div>
                <pre className="mt-2 overflow-x-auto rounded bg-paper px-3 py-2 text-[13px] text-ink-2">{d.calc.formula_expression}</pre>
                <div className="mt-2 text-[13px] text-ink-2">
                  Inputs: {(d.calc.inputs as any[]).map((i, n) => (
                    <span key={n}>{n ? ", " : ""}{i.code ? <Link className="code text-teal hover:underline" href={`/codes/${i.code}`}>{i.code}</Link> : <span>{i.role.toLowerCase()}</span>}</span>
                  ))}
                </div>
                <div className="mt-1 text-[13px] text-muted">Runs in a deterministic engine. AI may suggest a formula but never computes regulated results. Missing input: {d.calc.missing_input_behavior.toLowerCase().replaceAll("_", " ")}.</div>
              </Section>
            )}
            {d.usedInPanels.length > 0 && (
              <Section title="Included in panels">
                <ul className="space-y-1 text-[14px]">
                  {d.usedInPanels.map((p: any) => <li key={p.canonical_code}><Link href={`/codes/${p.canonical_code}`} className="hover:text-teal hover:underline">{p.canonical_name}</Link> <span className="code text-[12.5px] text-muted">{p.canonical_code}</span></li>)}
                </ul>
              </Section>
            )}
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <Section title="Version history">
            <ol className="space-y-3 text-[14px]">
              {d.versions.map((x: any) => (
                <li key={x.version_number} className="border-l-2 pl-3" style={{ borderColor: x.lifecycle_status === "PUBLISHED" ? "var(--color-reuse)" : "var(--color-line)" }}>
                  <div className="flex flex-wrap items-center gap-2"><b className="font-semibold">v{x.version_number}</b><StatusPill lifecycle={x.lifecycle_status} availability={x.availability_status} />
                    <span className="text-[13px] text-muted">{d10(x.effective_from)}{x.effective_to ? ` to ${d10(x.effective_to)}` : x.effective_from ? " onward" : ""}</span></div>
                  <div className="text-ink-2">{x.change_summary}{x.change_type && x.change_type !== "NEW" ? <span className="text-muted"> ({x.change_type.toLowerCase().replace("_", "-")} change)</span> : null}</div>
                </li>
              ))}
            </ol>
          </Section>
          <Section title="Where it is used" aside="Impact of a change or retirement">
            {d.usage.length ? (
              <ul className="space-y-1 text-[14px]">
                {d.usage.map((u: any) => <li key={u.usage_id}><span className="text-muted">{u.usage_type.toLowerCase().replace("_", " ")}</span> {u.consumer_name} <span className="code text-[12.5px] text-muted">{u.consumer_id}</span></li>)}
              </ul>
            ) : <p className="text-[14px] text-muted">No recorded studies, assays, kits or interfaces.</p>}
            {d.localCodes.length > 0 && (
              <>
                <h3 className="mt-4 text-[13px] font-medium text-muted">Local / legacy codes</h3>
                <ul className="mt-1 space-y-1 text-[14px]">{d.localCodes.map((l: any) => <li key={l.local_mapping_id}><span className="code">{l.local_code}</span> {l.local_name} <span className="text-muted">({l.source_system})</span></li>)}</ul>
              </>
            )}
          </Section>
        </div>

        <Section title="Governance and audit" aside="21 CFR Part 11 style trail (synthetic)">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-[13px] font-medium text-muted">Approvals for v{v.version_number}</h3>
              {d.approvals.length ? (
                <ul className="mt-1.5 space-y-1 text-[14px]">{d.approvals.map((a: any) => <li key={a.approval_id}>{a.user_name}: <b className="font-medium">{a.action.toLowerCase()}</b> <span className="text-muted">({a.signature_meaning}, {d10(a.signed_at)})</span></li>)}</ul>
              ) : <p className="mt-1.5 text-[14px] text-muted">Not yet approved.</p>}
              <h3 className="mt-4 text-[13px] font-medium text-muted">Provenance</h3>
              <ul className="mt-1.5 space-y-1 text-[14px]">{d.provenance.map((p: any) => <li key={p.provenance_id}>{p.attribute_path}: {p.source_type.toLowerCase()} <span className="text-muted">({p.validation_status.toLowerCase().replaceAll("_", " ")})</span></li>)}</ul>
            </div>
            <div>
              <h3 className="text-[13px] font-medium text-muted">Recent audit events</h3>
              <ul className="mt-1.5 space-y-1 text-[14px]">{d.audit.map((a: any) => <li key={a.audit_id}><span className="text-muted">{d10(a.timestamp_utc)}</span> v{a.version_number} {a.action.toLowerCase()}{a.new_value ? `: ${a.new_value}` : ""} <span className="text-muted">by {a.user_id}</span></li>)}</ul>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
