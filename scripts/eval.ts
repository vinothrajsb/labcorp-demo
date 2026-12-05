// Runs the search evaluation set against the live database and reports pass/fail.
// Usage: npm run eval   (add --verbose to print every case)
import "dotenv/config";
import { handleRequest } from "../src/lib/agent/orchestrator";
import { pool } from "../src/lib/db";
import { EVAL } from "../src/data/searchEval";

(async () => {
  const verbose = process.argv.includes("--verbose");
  let pass = 0;
  const failures: string[] = [];
  for (const c of EVAL) {
    const r = await handleRequest(c.q, "MOCK", "eval");
    const actions = Array.isArray(c.action) ? c.action : [c.action];
    const codes = r.candidates.map((x) => x.code);
    const okAction = actions.includes(r.recommendation.action);
    const okTop = !c.top || codes[0] === c.top || r.recommendation.primaryCode === c.top;
    const okIncl = !c.includes || c.includes.every((x) => codes.includes(x) || r.recommendation.primaryCode === x || r.recommendation.options?.some((o) => o.code === x));
    const ok = okAction && okTop && okIncl;
    if (ok) pass++;
    const line = `${ok ? "PASS" : "FAIL"}  ${c.q.padEnd(62)} -> ${r.recommendation.action}${codes[0] ? ` / ${codes[0]} ${r.candidates[0].score}%` : ""}`;
    if (!ok) failures.push(`${line}\n        expected ${actions.join("|")}${c.top ? ` top=${c.top}` : ""}${c.includes ? ` includes=${c.includes.join(",")}` : ""}  (${c.note})`);
    else if (verbose) console.log(line);
  }
  failures.forEach((f) => console.log(f));
  console.log(`\n${pass}/${EVAL.length} passed (${Math.round((100 * pass) / EVAL.length)}%)`);
  await pool.end();
  process.exit(pass === EVAL.length ? 0 : 1);
})();
