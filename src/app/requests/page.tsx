import { connection } from "next/server";
import { q } from "@/lib/db";

export default async function RequestsPage() {
  await connection();
  const rows = await q(`SELECT request_id, channel, requester, request_text, parse_method, recommendation, created_at,
      (results->0->>'code') AS top_code, (results->0->>'score') AS top_score
    FROM test_code_request ORDER BY created_at DESC LIMIT 100`);
  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10">
      <h1 className="text-[28px] font-semibold">Request log</h1>
      <p className="mt-1 text-[14px] text-muted">Every request is stored with how it was parsed, what was found and what was recommended - the evidence behind each recommendation.</p>
      <div className="mt-6 overflow-x-auto rounded-lg border border-line bg-panel">
        <table className="w-full text-[14px]">
          <thead className="border-b border-line text-left text-[13px] text-muted">
            <tr><th className="px-3 py-2.5 font-medium">When</th><th className="px-3 py-2.5 font-medium">Request</th><th className="px-3 py-2.5 font-medium">Channel</th><th className="px-3 py-2.5 font-medium">Parsed by</th><th className="px-3 py-2.5 font-medium">Top result</th><th className="px-3 py-2.5 font-medium">Recommendation</th></tr>
          </thead>
          <tbody className="divide-y divide-line-2">
            {rows.map((r) => (
              <tr key={r.request_id}>
                <td className="whitespace-nowrap px-3 py-2 text-[13px] text-muted">{new Date(r.created_at).toLocaleString()}</td>
                <td className="px-3 py-2">{r.request_text}</td>
                <td className="px-3 py-2 text-ink-2">{r.channel}</td>
                <td className="px-3 py-2 text-ink-2">{r.parse_method === "RULES" ? "Rules" : "Rules + AI"}</td>
                <td className="code px-3 py-2 text-[13px]">{r.top_code ? `${r.top_code} (${r.top_score}%)` : "-"}</td>
                <td className="px-3 py-2 text-ink-2">{String(r.recommendation).replaceAll("_", " ").toLowerCase()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="px-4 py-6 text-[14px] text-muted">No requests yet. Ask the catalog something to see it logged here.</p>}
      </div>
    </div>
  );
}
