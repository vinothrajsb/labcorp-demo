import { connection } from "next/server";
import { ASSUMPTIONS } from "@/data/assumptions";
import { listSettings } from "@/lib/settings";

const AREAS = ["Domain model", "Standards", "Workflow & governance", "Data & scope"] as const;

export default async function AssumptionsPage() {
  await connection();
  const settings = await listSettings();
  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      <h1 className="text-[28px] font-semibold">Assumptions for SME confirmation</h1>
      <p className="mt-2 max-w-[75ch] text-[14px] text-ink-2">
        No SME was available while building the MVP, so each open question below has a working assumption built into the app.
        All {ASSUMPTIONS.length} need confirmation. Where a setting is listed, an SME answer can be applied by changing the setting, without code changes.
      </p>
      {AREAS.map((area) => (
        <section key={area} className="mt-8">
          <h2 className="text-[17px] font-semibold">{area}</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-panel">
            <table className="w-full text-[14px]">
              <thead className="border-b border-line text-left text-[13px] text-muted">
                <tr><th className="w-16 px-3 py-2.5 font-medium">ID</th><th className="px-3 py-2.5 font-medium">Question for the SME</th><th className="px-3 py-2.5 font-medium">What the MVP assumes</th><th className="px-3 py-2.5 font-medium">If the answer differs</th></tr>
              </thead>
              <tbody className="divide-y divide-line-2 align-top">
                {ASSUMPTIONS.filter((a) => a.area === area).map((a) => {
                  const s = a.setting ? settings.filter((x) => a.setting!.split(" / ").includes(x.key)) : [];
                  return (
                    <tr key={a.id}>
                      <td className="px-3 py-3 font-semibold">{a.id}</td>
                      <td className="px-3 py-3">{a.question}</td>
                      <td className="px-3 py-3 text-ink-2">{a.assumption}
                        {s.map((x) => <div key={x.key} className="mt-1.5 text-[13px] text-muted">Setting <span className="code text-ink-2">{x.key}</span> = <b className="font-medium text-ink">{String(x.value)}</b></div>)}
                        <div className="mt-1 text-[12.5px] text-muted">Applied in: {a.where}</div>
                      </td>
                      <td className="px-3 py-3 text-ink-2">{a.impact}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
