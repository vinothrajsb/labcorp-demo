// Test Code Orchestrator - Phase 1 is a FIXED pipeline of governed tools:
//   parse_request (rules -> LLM fallback) -> search_test_codes -> classify/recommend -> explain
// The LLM never decides matches, duplicates or the recommendation.
import { q } from "../db";
import { embed, llmEnabled, llmParse, llmSummarize } from "../llm";
import { parseRequestRules } from "../search/parser";
import { rankAndClassify, recommend, retrieveCandidates, scoreDoc } from "../search/engine";
import type { AgentResponse, ParsedRequest, TraceStep } from "../search/types";

const LLM_PARSE_THRESHOLD = 0.6;

async function timed<T>(trace: TraceStep[], tool: string, fn: () => Promise<T>, summarize: (r: T) => string): Promise<T> {
  const t0 = performance.now();
  const r = await fn();
  trace.push({ tool, ms: Math.round(performance.now() - t0), summary: summarize(r) });
  return r;
}

let embeddingsAvailable: boolean | null = null;
async function hasEmbeddings() {
  if (embeddingsAvailable === null) {
    const r = await q<{ n: number }>(`SELECT count(*)::int n FROM search_document WHERE embedding IS NOT NULL`);
    embeddingsAvailable = r[0].n > 0;
  }
  return embeddingsAvailable;
}

export async function handleRequest(text: string, channel: "UI" | "API" | "MOCK" | "ATLAS" = "UI", requester = "demo.user"): Promise<AgentResponse> {
  const trace: TraceStep[] = [];
  let llmUsed = false;
  let llmNote: string | undefined;

  // 1. parse_request - rules first
  let parsed: ParsedRequest = await timed(trace, "parse_request (rules)", () => parseRequestRules(text),
    (p) => `analyte=${p.analyte ?? "-"}, specimen=${p.specimen?.label ?? "-"}, scale=${p.scale ?? "-"}, confidence=${p.confidence}`);

  // 1b. LLM fallback only when the rules are not confident; LLM output is re-validated by the rules parser
  if (parsed.confidence < LLM_PARSE_THRESHOLD && !parsed.explicitCodes.length) {
    if (!llmEnabled()) llmNote = "Rules parser had low confidence; LLM fallback not configured.";
    else {
      const l = await timed(trace, "parse_request (LLM fallback)", () => llmParse(text), (r) => (r ? `restated: "${r.restated}"` : "no result (budget/unavailable)"));
      if (l?.restated || l?.analyte) {
        llmUsed = true;
        const phrase = [l.fasting ? "fasting" : "", l.scale ?? "", l.analyte ?? l.restated, l.specimen ?? "", l.test_type === "panel" ? "panel" : ""].join(" ");
        const re = await parseRequestRules(phrase);
        if (re.analyte) {
          parsed = { ...re, rawText: text, intent: parsed.intent, context: parsed.context, parseMethod: "RULES+LLM", confidence: Math.min(0.85, re.confidence), unrecognized: [] };
        } else {
          // LLM understood an analyte the catalog does not know -> keep it for the "create new" proposal
          parsed = { ...parsed, analyte: l.analyte, specimen: re.specimen ?? parsed.specimen, scale: re.scale ?? parsed.scale, parseMethod: "RULES+LLM" };
        }
      }
    }
  }

  // 2. search_test_codes - deterministic hybrid retrieval + scoring
  let qEmb: number[] | null = null;
  if (llmEnabled() && (await hasEmbeddings())) {
    const e = await timed(trace, "embed_query", () => embed([text]), (r) => (r ? "query embedded" : "skipped"));
    qEmb = e?.[0] ?? null;
  }
  const { docs, retrievedBy, textRank } = await timed(trace, "search_test_codes (retrieve)", () => retrieveCandidates(parsed, qEmb),
    (r) => `${r.docs.length} candidates from ${[...new Set([...r.retrievedBy.values()].flatMap((s) => [...s]))].join(", ") || "no source"}`);
  const scored = docs.map((d) => scoreDoc(d, parsed, [...(retrievedBy.get(d.test_code_version_id) ?? [])], textRank.get(d.test_code_version_id) ?? 0));
  const candidates = rankAndClassify(scored, parsed);
  trace.push({ tool: "search_test_codes (rank)", ms: 0, summary: candidates.slice(0, 3).map((c) => `${c.code} ${c.score}% ${c.classification}`).join("; ") || "no candidates" });

  // 3. recommend (deterministic)
  const { rec, alerts, proposal } = recommend(candidates, parsed);
  trace.push({ tool: "recommend", ms: 0, summary: `${rec.action}${rec.primaryCode ? ` -> ${rec.primaryCode}` : ""}` });

  const summary = templateSummary(parsed, candidates);
  const rows = await q<{ request_id: string }>(
    `INSERT INTO test_code_request (channel, requester, request_text, parsed_request, parse_method, results, recommendation)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING request_id`,
    [channel, requester, text, JSON.stringify(parsed), parsed.parseMethod,
     JSON.stringify(candidates.map((c) => ({ code: c.code, score: c.score, classification: c.classification, reasons: c.reasons }))), rec.action]);

  return {
    requestId: rows[0].request_id, parsed, candidates, recommendation: rec, alerts, summary, summarySource: "TEMPLATE", proposal, trace,
    llm: { enabled: llmEnabled(), used: llmUsed, note: llmNote },
  };
}

function templateSummary(p: ParsedRequest, cands: { classification: string }[]) {
  const n = cands.length;
  const count = (k: string) => cands.filter((c) => c.classification === k).length;
  const parts = [
    count("EXACT_MATCH") && `${count("EXACT_MATCH")} exact`,
    count("PROBABLE_DUPLICATE") && `${count("PROBABLE_DUPLICATE")} probable duplicate`,
    count("RELATED_DIFFERENT") && `${count("RELATED_DIFFERENT")} related but different`,
    count("NOT_FOR_NEW_USE") && `${count("NOT_FOR_NEW_USE")} not for new use`,
  ].filter(Boolean);
  const understood = [p.scale === "Qn" ? "quantitative" : p.scale === "Ord" ? "qualitative" : "", p.fasting ? "fasting" : "", p.analyte ?? "", p.specimen ? `in ${p.specimen.label.toLowerCase()}` : ""]
    .filter(Boolean).join(" ");
  return `${understood ? `I read this as ${understood}${p.context ? ` for a ${p.context}` : ""}. ` : ""}${n ? `${n} candidate${n === 1 ? "" : "s"} scored${parts.length ? `: ${parts.join(", ")}` : ""}.` : "Nothing in the catalog scored as a plausible match."}`;
}

/** Optional polish: LLM restates the already-made decision. Called separately so results render first. */
export async function polishSummary(requestId: string): Promise<string | null> {
  if (!llmEnabled()) return null;
  const r = await q<{ request_text: string; parsed_request: unknown; results: { code: string; score: number; classification: string }[]; recommendation: string }>(
    `SELECT request_text, parsed_request, results, recommendation FROM test_code_request WHERE request_id = $1`, [requestId]);
  if (!r[0]) return null;
  return llmSummarize({ request: r[0].request_text, recommendation: r[0].recommendation, top_results: r[0].results.slice(0, 4) });
}
