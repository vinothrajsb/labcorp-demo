import Link from "next/link";
import { connection } from "next/server";
import { catalogStats, listCatalog } from "@/lib/catalog";
import { SpecimenTube } from "@/components/SpecimenTube";
import { StatusPill } from "@/components/StatusPill";

const DOMAINS = ["CHEMISTRY", "ENDOCRINOLOGY", "HEMATOLOGY", "COAGULATION", "URINALYSIS", "IMMUNOLOGY", "MICROBIOLOGY"];
const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

export default async function CatalogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const [rows, stats] = await Promise.all([listCatalog({ domain: sp.domain, type: sp.type, status: sp.status, text: sp.q }), catalogStats()]);
  const link = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/catalog${u.size ? `?${u}` : ""}`;
  };
  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <h1 className="text-[28px] font-semibold">Catalog</h1>
      <p className="mt-1 text-[14px] text-muted">
        {stats.codes} test codes, {stats.versions} versions, {stats.terms} searchable names, {stats.mappings} standard mappings.
        {" "}{stats.panels} panels and {stats.calculated} calculated tests. {stats.issues} codes are retired, restricted or in draft.
      </p>

      <form className="mt-6 flex flex-wrap items-center gap-2" action="/catalog">
        <input name="q" defaultValue={sp.q} placeholder="Filter by name, code, synonym or LOINC" className="w-80 rounded-md border border-line bg-panel px-3 py-2 text-[14px] outline-none focus:border-teal" />
        {sp.domain && <input type="hidden" name="domain" value={sp.domain} />}
        {sp.type && <input type="hidden" name="type" value={sp.type} />}
        <button className="rounded-md bg-ink px-3 py-2 text-[13px] font-medium text-white">Filter</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5 text-[13px]">
        <Link href={link({ domain: undefined })} className={`rounded-full border px-3 py-1 ${!sp.domain ? "border-ink bg-ink text-white" : "border-line bg-panel"}`}>All areas</Link>
        {DOMAINS.map((d) => (
          <Link key={d} href={link({ domain: d })} className={`rounded-full border px-3 py-1 ${sp.domain === d ? "border-ink bg-ink text-white" : "border-line bg-panel"}`}>{cap(d)}</Link>
        ))}
        <span className="mx-2 border-l border-line" />
        {["ANALYTE", "PANEL", "CALCULATED"].map((t) => (
          <Link key={t} href={link({ type: sp.type === t ? undefined : t })} className={`rounded-full border px-3 py-1 ${sp.type === t ? "border-ink bg-ink text-white" : "border-line bg-panel"}`}>{cap(t)}s</Link>
        ))}
        <Link href={link({ status: sp.status ? undefined : "issues" })} className={`rounded-full border px-3 py-1 ${sp.status ? "border-warn bg-warn text-white" : "border-line bg-panel"}`}>Retired / draft / restricted</Link>
      </div>

      <div className="mt-5 overflow-x-auto rounded-lg border border-line bg-panel">
        <table className="w-full text-[14px]">
          <thead className="border-b border-line text-left text-[13px] text-muted">
            <tr><th className="w-8 px-3 py-2.5" /><th className="px-3 py-2.5 font-medium">Test</th><th className="px-3 py-2.5 font-medium">Code</th><th className="px-3 py-2.5 font-medium">Type</th><th className="px-3 py-2.5 font-medium">Specimen</th><th className="px-3 py-2.5 font-medium">LOINC</th><th className="px-3 py-2.5 font-medium">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-line-2">
            {rows.map((r) => (
              <tr key={r.canonical_code} className="hover:bg-paper">
                <td className="px-3 py-2"><SpecimenTube systemKey={r.system_key} size={24} /></td>
                <td className="px-3 py-2"><Link href={`/codes/${r.canonical_code}`} className="font-medium hover:text-teal hover:underline">{r.canonical_name}</Link></td>
                <td className="code px-3 py-2 text-[13px] text-ink-2">{r.canonical_code}</td>
                <td className="px-3 py-2 text-ink-2">{cap(r.test_type)}</td>
                <td className="px-3 py-2 text-ink-2">{r.specimen_names?.[0] ?? <span className="text-muted">inherited / none</span>}</td>
                <td className="px-3 py-2 text-ink-2">{r.loinc_code ?? <span className="text-muted">none</span>}</td>
                <td className="px-3 py-2"><StatusPill lifecycle={r.lifecycle_status} availability={r.availability_status} version={r.version_number} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="px-4 py-6 text-[14px] text-muted">No test codes match these filters. Clear a filter or try a synonym.</p>}
      </div>
    </div>
  );
}
