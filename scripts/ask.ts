// Usage: npx tsx scripts/ask.ts "I need a quantitative serum glucose test"
import "dotenv/config";
import { handleRequest } from "../src/lib/agent/orchestrator";
import { pool } from "../src/lib/db";

(async () => {
  for (const text of process.argv.slice(2)) {
    const r = await handleRequest(text, "API");
    console.log(`\n=== ${text}`);
    console.log(`parsed: analyte=${r.parsed.analyte} keys=${r.parsed.componentKeys.join("|")} spec=${r.parsed.specimen?.label ?? "-"} scale=${r.parsed.scale ?? "-"} intent=${r.parsed.intent} conf=${r.parsed.confidence} terms=${r.parsed.matchedTerms.join(",")} unrec=${r.parsed.unrecognized.join(",")}`);
    console.log(`REC: ${r.recommendation.action} | ${r.recommendation.headline}`);
    for (const c of r.candidates) console.log(`  ${String(c.score).padStart(3)}% ${c.classification.padEnd(18)} ${c.code.padEnd(18)} ${c.reasons.map((x) => `${x.status === "match" ? "+" : x.status === "mismatch" ? "x" : x.status === "warn" ? "!" : x.status === "partial" ? "~" : "i"}${x.key}`).join(" ")}`);
    for (const a of r.alerts) console.log(`  ALERT ${a.type}: ${a.message}`);
  }
  await pool.end();
})();
