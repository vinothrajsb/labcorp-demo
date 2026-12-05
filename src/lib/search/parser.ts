// Deterministic request parser (tool: parse_request). No LLM involved.
import { normalizeText } from "../normalize";
import type { ParsedRequest } from "./types";
import { getTermIndex, type TermEntry } from "./termIndex";
import {
  CONTEXT_PHRASES, CREATE_PHRASES, METHOD_PHRASES, SCALE_PHRASES, SPECIMEN_PHRASES, STOPWORDS, TYPE_PHRASES,
} from "./vocab";

const COMMON_SHORT_WORDS = new Set(["a", "an", "i", "in", "is", "it", "on", "or", "to", "we", "me", "my", "pt", "hs", "do", "be", "as", "at", "by", "if", "no", "so", "up", "us", "le", "ag", "tp", "sg", "ua", "ca", "na", "hp", "ld", "tc", "tg", "ac", "ph"]);

function findPhrase(tokens: string[], used: boolean[], phrase: string): number {
  const p = phrase.split(" ");
  for (let i = 0; i + p.length <= tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < p.length; j++) if (used[i + j] || tokens[i + j] !== p[j]) { ok = false; break; }
    if (ok) return i;
  }
  return -1;
}

function mark(used: boolean[], start: number, len: number) {
  for (let j = 0; j < len; j++) used[start + j] = true;
}

/** Short tokens (<=2 chars, or common words) only count as analyte abbreviations when typed in capitals, e.g. "PT", "K", "Na". */
function shortTokenAllowed(original: string, token: string): boolean {
  if (token.length >= 2 && !COMMON_SHORT_WORDS.has(token)) return true;
  const re = new RegExp(`(^|[^A-Za-z])(${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})([^A-Za-z]|$)`, "i");
  const m = original.match(re);
  if (!m) return false;
  const typed = m[2];
  return typed[0] === typed[0].toUpperCase() && /[A-Z]/.test(typed);
}

export async function parseRequestRules(text: string): Promise<ParsedRequest> {
  const index = await getTermIndex();
  const norm = normalizeText(text);
  const tokens = norm.split(" ").filter(Boolean);
  const used = tokens.map(() => false);

  // 0. explicit codes (canonical codes, LOINC codes, local codes)
  const explicitCodes: string[] = [];
  for (const m of text.matchAll(/\b\d{1,6}-\d\b/g)) explicitCodes.push(m[0]);
  for (const m of text.matchAll(/\b[A-Z][A-Z0-9]*_[A-Z0-9_]+\b/g)) explicitCodes.push(m[0]);
  for (const m of text.matchAll(/\b[A-Z]{1,3}-?\d{3,6}\b/g)) explicitCodes.push(m[0]);
  explicitCodes.forEach((c) => {
    const i = findPhrase(tokens, used, normalizeText(c));
    if (i >= 0) mark(used, i, normalizeText(c).split(" ").length);
  });

  // 1. intent + context (do not consume tokens that may also be analyte words)
  const intent = CREATE_PHRASES.some((p) => ` ${norm} `.includes(` ${p} `)) ? "CREATE" : "FIND";
  let context: string | null = null;
  for (const [p, c] of CONTEXT_PHRASES) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0) {
      context = c;
      mark(used, i, p.split(" ").length);
      // "... for a fertility study" - the words qualifying the study are context, not part of the test
      const f = tokens.lastIndexOf("for", i);
      if (f >= 0 && i - f <= 4) { mark(used, f, i - f); context = tokens.slice(f + 1, i).filter((t) => !STOPWORDS.has(t)).concat(c.split(" ").slice(-1)).join(" ") || c; }
      break;
    }
  }

  // 2. analyte terms from the catalog vocabulary: longest n-gram first
  const hits: { phrase: string; entries: TermEntry[] }[] = [];
  for (let n = Math.min(index.maxNgram, tokens.length); n >= 1; n--) {
    for (let i = 0; i + n <= tokens.length; i++) {
      if (used.slice(i, i + n).some(Boolean)) continue;
      const phrase = tokens.slice(i, i + n).join(" ");
      if (n === 1 && (STOPWORDS.has(phrase) || !shortTokenAllowed(text, phrase))) continue;
      // specimen / scale words alone are not analytes
      if (n === 1 && SPECIMEN_PHRASES.some(([p]) => p === phrase)) continue;
      const entries = index.terms.get(phrase);
      if (entries?.length) {
        hits.push({ phrase, entries });
        mark(used, i, n);
      }
    }
  }

  // 2b. typo tolerance: unrecognized words (or word pairs) within a small edit distance of a catalog term
  if (!hits.length) {
    const keys = [...index.terms.keys()];
    for (const n of [2, 1]) {
      for (let i = 0; i + n <= tokens.length; i++) {
        if (used.slice(i, i + n).some(Boolean)) continue;
        const phrase = tokens.slice(i, i + n).join(" ");
        if (phrase.length < 5 || STOPWORDS.has(phrase)) continue;
        const maxD = phrase.length < 7 ? 1 : 2;
        let best: string | null = null, bestD = maxD + 1;
        for (const k of keys) {
          if (Math.abs(k.length - phrase.length) > maxD) continue;
          const d = editDistance(phrase, k);
          if (d < bestD) { best = k; bestD = d; }
        }
        if (best) { hits.push({ phrase: best, entries: index.terms.get(best)! }); mark(used, i, n); }
      }
    }
  }

  // 3. specimen, scale, type, method, fasting on what's left
  let specimen: ParsedRequest["specimen"] = null;
  for (const [p, key, label] of SPECIMEN_PHRASES) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0) { specimen = { systemKey: key, label, phrase: p }; mark(used, i, p.split(" ").length); break; }
  }
  // specimen words inside a specimen-specific name ("serum/plasma glucose", "whole blood glucose") count -
  // but only when the matched record really has that specimen ("blood sugar" is not a whole-blood test).
  if (!specimen) {
    outer: for (const h of hits) {
      for (const [p, key, label] of SPECIMEN_PHRASES) {
        if (` ${h.phrase} `.includes(` ${p} `) && h.entries.every((e) => e.systemKey === key)) { specimen = { systemKey: key, label, phrase: p }; break outer; }
      }
    }
  }
  // "serum/plasma" style requests produce two hits; consume the partner word too
  for (const p of ["plasma", "serum"]) { const i = findPhrase(tokens, used, p); if (i >= 0 && specimen?.systemKey === "SERPL") mark(used, i, 1); }

  let scale: ParsedRequest["scale"] = null;
  for (const [p, s] of SCALE_PHRASES) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0) { scale = s; mark(used, i, p.split(" ").length); break; }
  }
  let testType: ParsedRequest["testType"] = null;
  for (const [p, t] of TYPE_PHRASES) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0) { testType = t; mark(used, i, p.split(" ").length); break; }
  }
  let method: string | null = null;
  for (const [p, m] of METHOD_PHRASES) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0 && (p.length > 2 || shortTokenAllowed(text, p))) { method = m; mark(used, i, p.split(" ").length); break; }
  }
  let fasting = false;
  for (const p of ["fasting", "fasted", "npo"]) {
    const i = findPhrase(tokens, used, p);
    if (i >= 0) { fasting = true; mark(used, i, 1); }
  }
  if (hits.some((h) => h.entries.every((e) => e.componentKey.includes("cfst")))) fasting = true;

  // analyte resolution. If a phrase is registered on active AND inactive records, the inactive records'
  // analytes are ignored (they are typically conflicting legacy synonyms) - but those records stay visible.
  const conflicts: { phrase: string; codes: string[] }[] = [];
  let componentKeys = [...new Set(hits.flatMap((h) => {
    const active = h.entries.filter((e) => e.active);
    const use = active.length ? active : h.entries;
    const comps = new Set(use.map((e) => e.componentKey));
    const ignored = h.entries.filter((e) => !use.includes(e) && !comps.has(e.componentKey));
    if (ignored.length) conflicts.push({ phrase: h.phrase, codes: ignored.map((e) => e.code) });
    return use.map((e) => e.componentKey);
  }))];
  // a qualified variant ("2 hour OGTT") beats the bare analyte word ("glucose") it qualifies
  const qualified = componentKeys.filter((k) => k.includes("^"));
  componentKeys = componentKeys.filter((k) => !qualified.some((q) => q.split("^")[0] === k));
  const termCodes = [...new Set(hits.flatMap((h) => h.entries.filter((e) => componentKeys.includes(e.componentKey) || !e.active).map((e) => e.code)))];
  const primary = hits.sort((a, b) => b.phrase.length - a.phrase.length)[0];
  const primaryComps = primary ? new Set(primary.entries.filter((e) => e.active).map((e) => e.componentKey)) : new Set();
  const analyte = !primary ? null
    : primaryComps.size > 1 ? primary.phrase.replace(/\b\w/g, (m) => m.toUpperCase())
    : primary.entries.find((e) => e.active)?.component.split("^")[0] ?? primary.entries[0].component.split("^")[0];

  const unrecognized = tokens.filter((t, i) => !used[i] && !STOPWORDS.has(t) && t.length > 1);

  let confidence = 0.2;
  if (explicitCodes.length) confidence = 0.95;
  else if (analyte) confidence = Math.min(0.97, 0.75 + (specimen ? 0.1 : 0) + (scale ? 0.05 : 0) + (unrecognized.length ? 0 : 0.07));
  else if (unrecognized.length) confidence = 0.35;

  return {
    rawText: text,
    intent,
    analyte,
    componentKeys,
    matchedTerms: hits.map((h) => h.phrase),
    termCodes,
    specimen,
    scale,
    testType,
    method,
    fasting,
    explicitCodes: [...new Set(explicitCodes)],
    context,
    unrecognized,
    conflicts,
    confidence: Math.round(confidence * 100) / 100,
    parseMethod: "RULES",
  };
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
