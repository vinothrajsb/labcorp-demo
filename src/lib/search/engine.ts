// Deterministic hybrid search, scoring, classification and recommendation.
// Tool: search_test_codes. The LLM is never consulted here.
import { q } from "../db";
import { STOPWORDS } from "./vocab";
import { SYSTEM_LABEL, SCALE_LABEL, normalizeText } from "../normalize";
import type { Candidate, CatalogAlert, Classification, ParsedRequest, Reason, Recommendation, ProposedDefinition } from "./types";

type Doc = {
  test_code_id: string; test_code_version_id: string; canonical_code: string; canonical_name: string; short_name: string;
  version_number: string; lifecycle_status: string; availability_status: string; test_type: string; clinical_domain: string;
  analyte_component: string | null; component_key: string | null; system_key: string | null; scale: string | null; method: string | null;
  loinc_code: string | null; loinc_status: string | null; specimen_names: string[]; units: string[]; synonyms: string[];
  replaced_by_code: string | null; replaced_by_name: string | null; global_or_local: string;
};

/** Spec section 12: weights are MVP tuning parameters, not clinical business rules. */
export const WEIGHTS = {
  explicitCode: 60,
  analyte: 35,
  analytePartial: 18,
  synonymHit: 8,
  specimen: 20,
  specimenPartial: 12,
  specimenMismatch: -20,
  scale: 10,
  scaleMismatch: -12,
  testType: 8,
  method: 8,
  methodMismatch: -4,
  unrequestedSpecialMethod: -3,
  fasting: 10,
  fastingMismatch: -6,
  status: 6,
  notForNewUse: -15,
  retired: -30,
  draft: -20,
  loinc: 4,
  text: 8,
  global: 2,
};

export async function retrieveCandidates(p: ParsedRequest, queryEmbedding?: number[] | null) {
  const retrievedBy = new Map<string, Set<string>>();
  const add = (ids: { test_code_version_id: string }[], how: string) =>
    ids.forEach((r) => (retrievedBy.get(r.test_code_version_id) ?? retrievedBy.set(r.test_code_version_id, new Set()).get(r.test_code_version_id)!).add(how));

  // A. exact code lookup (canonical, LOINC, local)
  if (p.explicitCodes.length) {
    add(await q(`SELECT sd.test_code_version_id FROM search_document sd WHERE sd.is_current AND (sd.canonical_code = ANY($1) OR sd.loinc_code = ANY($1)
      OR sd.test_code_id IN (SELECT v.test_code_id FROM local_code_mapping l JOIN test_code_version v ON v.test_code_version_id=l.test_code_version_id WHERE l.local_code = ANY($1))
      OR sd.test_code_version_id IN (SELECT test_code_version_id FROM standard_mapping WHERE code = ANY($1)))`, [p.explicitCodes]), "exact code");
  }
  // B. synonym / name hits from the parser
  if (p.termCodes.length) add(await q(`SELECT test_code_version_id FROM search_document WHERE is_current AND canonical_code = ANY($1)`, [p.termCodes]), "synonym");
  // C. analyte (component) match, incl. variants such as fasting / post-challenge
  for (const k of p.componentKeys) {
    const base = k.split("^")[0];
    add(await q(`SELECT test_code_version_id FROM search_document WHERE is_current AND (component_key = $1 OR component_key LIKE $2 OR component_key LIKE $3)`,
      [k, `${base}^%`, `${base}.%`]), "analyte");
  }
  // D. full-text (OR of meaningful tokens)
  const ftsTokens = normalizeText(p.rawText).split(" ").filter((t) => t.length > 2 && /^[a-z0-9]+$/.test(t) && !STOPWORDS.has(t));
  if (ftsTokens.length) {
    add(await q(`SELECT test_code_version_id FROM search_document WHERE is_current AND fts @@ to_tsquery('english', $1)
      ORDER BY ts_rank(fts, to_tsquery('english', $1)) DESC LIMIT 15`, [ftsTokens.join(" | ")]), "full-text");
  }
  // E. fuzzy (trigram) on synonyms - catches typos like "glucoze", "hemoglobn"
  const fuzzyText = [...p.unrecognized, ...p.matchedTerms].join(" ").trim() || normalizeText(p.rawText);
  if (fuzzyText.length >= 3) {
    add(await q(`SELECT DISTINCT sd.test_code_version_id FROM test_code_term t JOIN search_document sd ON sd.test_code_version_id = t.test_code_version_id
      WHERE sd.is_current AND word_similarity(t.normalized_term, $1) > 0.6 AND length(t.normalized_term) > 3 LIMIT 15`, [fuzzyText]), "fuzzy");
  }
  // F. semantic vector (only when embeddings exist)
  if (queryEmbedding) {
    add(await q(`SELECT test_code_version_id FROM search_document WHERE is_current AND embedding IS NOT NULL
      ORDER BY embedding <=> $1::vector LIMIT 10`, [`[${queryEmbedding.join(",")}]`]), "semantic");
  }

  const ids = [...retrievedBy.keys()];
  if (!ids.length) return { docs: [] as Doc[], retrievedBy, textRank: new Map<string, number>() };
  const docs = await q<Doc>(`SELECT sd.*, t.global_or_local, rt.canonical_code AS replaced_by_code, rt.canonical_name AS replaced_by_name
    FROM search_document sd JOIN test_code t ON t.test_code_id = sd.test_code_id
    LEFT JOIN test_code rt ON rt.test_code_id = t.replaced_by_test_code_id
    WHERE sd.test_code_version_id = ANY($1)`, [ids]);
  const ranks = ftsTokens.length
    ? await q<{ id: string; r: number }>(`SELECT test_code_version_id id, ts_rank(fts, to_tsquery('english', $2)) r FROM search_document WHERE test_code_version_id = ANY($1)`, [ids, ftsTokens.join(" | ")])
    : [];
  const maxR = Math.max(0.0001, ...ranks.map((r) => Number(r.r)));
  return { docs, retrievedBy, textRank: new Map(ranks.map((r) => [r.id, Number(r.r) / maxR])) };
}

function maxPossible(p: ParsedRequest) {
  let m = (p.explicitCodes.length ? WEIGHTS.explicitCode : WEIGHTS.analyte) + WEIGHTS.synonymHit + WEIGHTS.status + WEIGHTS.loinc + WEIGHTS.text + WEIGHTS.global;
  if (p.specimen) m += WEIGHTS.specimen;
  if (p.scale) m += WEIGHTS.scale;
  if (p.testType) m += WEIGHTS.testType;
  if (p.method) m += WEIGHTS.method;
  if (p.fasting) m += WEIGHTS.fasting;
  return m;
}

const SPECIAL_METHOD = /(point-of-care|high sensitivity|direct)/i;

export function scoreDoc(d: Doc, p: ParsedRequest, retrievedBy: string[], textRank: number): Candidate {
  const reasons: Reason[] = [];
  let raw = 0;
  const compKey = d.component_key ?? "";
  const base = compKey.split("^")[0].split(".")[0];
  const reqKeys = p.componentKeys;
  let analyteMatch: "exact" | "partial" | "none" | "n/a" = reqKeys.length ? "none" : "n/a";

  const explicit = p.explicitCodes.some((c) => c === d.canonical_code || c === d.loinc_code) || retrievedBy.includes("exact code");
  if (explicit) {
    raw += WEIGHTS.explicitCode;
    analyteMatch = "exact";
    reasons.push({ key: "code", label: "Code", status: "match", detail: `Exact code match (${p.explicitCodes.join(", ")})` });
  }
  if (!explicit && reqKeys.length) {
    if (reqKeys.includes(compKey)) {
      analyteMatch = "exact";
      raw += WEIGHTS.analyte;
      reasons.push({ key: "analyte", label: "Analyte", status: "match", detail: `${d.analyte_component} matched` });
    } else if (reqKeys.some((k) => k.split("^")[0].split(".")[0] === base)) {
      analyteMatch = "partial";
      raw += WEIGHTS.analytePartial;
      reasons.push({ key: "analyte", label: "Analyte", status: "partial", detail: `Same analyte, different variant (${d.analyte_component})` });
    } else {
      reasons.push({ key: "analyte", label: "Analyte", status: "mismatch", detail: `${d.analyte_component ?? d.canonical_name} - not the requested analyte` });
    }
  }
  const synHit = p.termCodes.includes(d.canonical_code);
  if (synHit) {
    raw += WEIGHTS.synonymHit;
    const term = p.matchedTerms.find((t) => (d.synonyms ?? []).some((s) => normalizeText(s) === t)) ?? p.matchedTerms[0];
    if (term) reasons.push({ key: "synonym", label: "Name/synonym", status: "match", detail: `"${term}" is a registered name or synonym` });
  }

  // specimen
  if (p.specimen) {
    if (d.system_key === p.specimen.systemKey) {
      raw += WEIGHTS.specimen;
      reasons.push({ key: "specimen", label: "Specimen", status: "match", detail: `${SYSTEM_LABEL[d.system_key] ?? d.system_key} matched` });
    } else if (d.system_key === "SERPLBLD" && ["SERPL", "BLD"].includes(p.specimen.systemKey)) {
      raw += WEIGHTS.specimenPartial;
      reasons.push({ key: "specimen", label: "Specimen", status: "partial", detail: `Accepts serum, plasma or blood` });
    } else if (d.test_type === "PANEL" && (d.system_key ?? "").includes("+")) {
      reasons.push({ key: "specimen", label: "Specimen", status: "info", detail: `Multi-specimen panel` });
    } else {
      raw += WEIGHTS.specimenMismatch;
      reasons.push({ key: "specimen", label: "Specimen", status: "mismatch", detail: `${SYSTEM_LABEL[d.system_key ?? ""] ?? d.system_key ?? "unknown"} (requested ${p.specimen.label})` });
    }
  } else if (d.system_key) {
    reasons.push({ key: "specimen", label: "Specimen", status: "info", detail: `${SYSTEM_LABEL[d.system_key] ?? d.system_key} (not specified in request)` });
  }

  // scale
  if (p.scale && d.scale && d.scale !== "Nar") {
    if (d.scale === p.scale) {
      raw += WEIGHTS.scale;
      reasons.push({ key: "scale", label: "Result type", status: "match", detail: `${SCALE_LABEL[d.scale]} matched` });
    } else {
      raw += WEIGHTS.scaleMismatch;
      reasons.push({ key: "scale", label: "Result type", status: "mismatch", detail: `${SCALE_LABEL[d.scale]} (requested ${SCALE_LABEL[p.scale]})` });
    }
  }
  if (p.testType) {
    const ok = d.test_type === p.testType;
    raw += ok ? WEIGHTS.testType : -WEIGHTS.testType;
    reasons.push({ key: "type", label: "Test type", status: ok ? "match" : "mismatch", detail: `${d.test_type.toLowerCase()}${ok ? "" : ` (requested ${p.testType.toLowerCase()})`}` });
  }
  // method
  if (p.method) {
    const ok = (d.method ?? "").toLowerCase().includes(p.method.toLowerCase().split(" ")[0]);
    raw += ok ? WEIGHTS.method : WEIGHTS.methodMismatch;
    reasons.push({ key: "method", label: "Method", status: ok ? "match" : "mismatch", detail: ok ? `${d.method}` : `${d.method ?? "unspecified"} (requested ${p.method})` });
  } else if (d.method && SPECIAL_METHOD.test(d.method)) {
    raw += WEIGHTS.unrequestedSpecialMethod;
    reasons.push({ key: "method", label: "Method", status: "info", detail: `Method-specific: ${d.method}` });
  }
  // fasting / challenge
  const isFasting = compKey.includes("cfst");
  const isChallenge = compKey.includes("post") && !isFasting;
  if (p.fasting) {
    raw += isFasting ? WEIGHTS.fasting : WEIGHTS.fastingMismatch;
    if (analyteMatch !== "none") reasons.push({ key: "fasting", label: "Fasting", status: isFasting ? "match" : "mismatch", detail: isFasting ? "Fasting specimen" : "Not a fasting test" });
  } else if (isFasting || isChallenge) {
    raw += WEIGHTS.fastingMismatch;
    reasons.push({ key: "fasting", label: "Timing", status: "info", detail: isFasting ? "Fasting-specific variant" : "Post-challenge variant" });
  }

  // lifecycle
  if (d.lifecycle_status === "PUBLISHED" && d.availability_status === "ACTIVE") {
    raw += WEIGHTS.status;
    reasons.push({ key: "status", label: "Status", status: "match", detail: `Active, published v${d.version_number}` });
  } else if (d.lifecycle_status === "DRAFT") {
    raw += WEIGHTS.draft;
    reasons.push({ key: "status", label: "Status", status: "warn", detail: `Draft v${d.version_number} - not yet approved` });
  } else if (d.lifecycle_status === "RETIRED" || d.availability_status === "INACTIVE") {
    raw += WEIGHTS.retired;
    reasons.push({ key: "status", label: "Status", status: "warn", detail: `Retired${d.replaced_by_code ? ` - use ${d.replaced_by_code}` : ""}` });
  } else if (d.availability_status === "NOT_AVAILABLE_FOR_NEW_USE") {
    raw += WEIGHTS.notForNewUse;
    reasons.push({ key: "status", label: "Status", status: "warn", detail: `Not available for new studies${d.replaced_by_code ? ` - use ${d.replaced_by_code}` : ""}` });
  }

  // standards
  if (d.loinc_code) {
    const approved = d.loinc_status === "APPROVED" || d.loinc_status === "VALIDATED";
    if (approved) raw += WEIGHTS.loinc;
    reasons.push({ key: "loinc", label: "LOINC", status: approved ? "match" : "warn", detail: `${d.loinc_code}${approved ? "" : ` (${d.loinc_status?.toLowerCase()})`}` });
  } else if (d.test_type !== "PANEL") {
    reasons.push({ key: "loinc", label: "LOINC", status: "warn", detail: "No LOINC mapping" });
  }
  raw += Math.round(WEIGHTS.text * textRank);
  if (d.global_or_local === "GLOBAL") raw += WEIGHTS.global;
  else reasons.push({ key: "scope", label: "Scope", status: "info", detail: "Local (site-specific) code" });

  let score = Math.round((100 * raw) / maxPossible(p));
  if (analyteMatch === "none") score = Math.min(score, 35);
  score = Math.max(0, Math.min(100, score));

  return {
    testCodeId: d.test_code_id, versionId: d.test_code_version_id, code: d.canonical_code, name: d.canonical_name, shortName: d.short_name,
    version: d.version_number, lifecycle: d.lifecycle_status, availability: d.availability_status, testType: d.test_type, domain: d.clinical_domain,
    component: d.analyte_component, systemKey: d.system_key, scale: d.scale, method: d.method, loinc: d.loinc_code, loincStatus: d.loinc_status,
    specimens: d.specimen_names ?? [], units: d.units ?? [], score, rawScore: raw, classification: "WEAK_MATCH", reasons, retrievedBy,
    replacedBy: d.replaced_by_code ? { code: d.replaced_by_code, name: d.replaced_by_name ?? "" } : null,
    // stash for classification
    ...({ _analyte: analyteMatch, _syn: d.synonyms ?? [] } as object),
  } as Candidate;
}

function classify(cands: Candidate[], p: ParsedRequest) {
  for (const c of cands) {
    const a = (c as unknown as { _analyte: string })._analyte;
    const hasMismatch = c.reasons.some((r) => r.status === "mismatch");
    let cls: Classification;
    if (a === "none") cls = "WEAK_MATCH";
    else if (c.lifecycle === "DRAFT" || c.lifecycle === "RETIRED" || c.availability !== "ACTIVE") cls = "NOT_FOR_NEW_USE";
    else if ((a === "exact" || a === "n/a") && !hasMismatch && c.score >= 55) cls = "EXACT_MATCH";
    else if (a === "exact" || a === "partial") cls = "RELATED_DIFFERENT";
    else cls = "WEAK_MATCH";
    // unrequested variant (fasting / POC / challenge) is related, not exact, when a plain version exists
    const uniqueSynonym = p.termCodes.length === 1 && p.termCodes[0] === c.code;
    if (cls === "EXACT_MATCH" && !uniqueSynonym && c.reasons.some((r) => (r.key === "fasting" || r.key === "method") && r.status === "info")) cls = "RELATED_DIFFERENT";
    c.classification = cls;
  }
  // duplicates: same semantic key + method as the best exact match
  const exact = cands.filter((c) => c.classification === "EXACT_MATCH");
  const seen = new Map<string, Candidate>();
  for (const c of exact) {
    const key = `${c.component}|${c.systemKey}|${c.scale}|${c.method ?? ""}`;
    const first = seen.get(key);
    if (first) { c.classification = "PROBABLE_DUPLICATE"; c.duplicateOf = first.code; }
    else seen.set(key, c);
  }
  // also flag retired/local copies of the top exact match
  void p;
}

const ORDER: Record<Classification, number> = { EXACT_MATCH: 0, PROBABLE_DUPLICATE: 1, RELATED_DIFFERENT: 2, NOT_FOR_NEW_USE: 3, WEAK_MATCH: 4 };

export function rankAndClassify(cands: Candidate[], p: ParsedRequest): Candidate[] {
  const pref = (c: Candidate) => (c.systemKey === "SERPL" ? 0 : c.systemKey === "BLD" ? 1 : c.systemKey === "UR" ? 2 : 3) + (c.scale === "Qn" ? 0 : 0.5);
  cands.sort((a, b) => b.score - a.score || pref(a) - pref(b) || a.code.localeCompare(b.code));
  classify(cands, p);
  const hasAnalyteHits = cands.some((c) => c.classification !== "WEAK_MATCH");
  return cands
    .filter((c) => (hasAnalyteHits ? c.classification !== "WEAK_MATCH" : c.score >= 20))
    .sort((a, b) => (a.score >= 50 && b.score >= 50 ? ORDER[a.classification] - ORDER[b.classification] : 0) || b.score - a.score || pref(a) - pref(b))
    .slice(0, 8);
}

export function recommend(cands: Candidate[], p: ParsedRequest): { rec: Recommendation; alerts: CatalogAlert[]; proposal?: ProposedDefinition } {
  const alerts: CatalogAlert[] = [];
  const exact = cands.filter((c) => c.classification === "EXACT_MATCH");
  const dups = cands.filter((c) => c.classification === "PROBABLE_DUPLICATE");
  const analyteHits = cands.filter((c) => c.reasons.some((r) => (r.key === "analyte" || r.key === "code") && r.status !== "mismatch"));

  for (const cf of p.conflicts ?? []) alerts.push({ type: "CONFLICTING_SYNONYM", message: `"${cf.phrase}" is also registered as a synonym on ${cf.codes.join(", ")} (inactive record, different analyte). Synonym should be cleaned up.`, codes: cf.codes });
  for (const d of dups) alerts.push({ type: "DUPLICATE_IN_CATALOG", message: `${d.code} looks like a duplicate of ${d.duplicateOf} (same analyte, specimen and result type). Candidate for catalog clean-up.`, codes: [d.code, d.duplicateOf!] });
  for (const c of analyteHits.filter((c) => c.lifecycle === "DRAFT")) alerts.push({ type: "DRAFT_IN_PROGRESS", message: `${c.code} v${c.version} is a draft in progress - coordinate before creating anything new.`, codes: [c.code] });
  for (const c of cands.slice(0, 4)) if (c.loincStatus === "PROPOSED") alerts.push({ type: "MAPPING_ISSUE", message: `${c.code}: LOINC ${c.loinc} is only proposed, not validated.`, codes: [c.code] });

  const proposal = (): ProposedDefinition => {
    const analyte = p.analyte ?? (p.unrecognized.join(" ") || "New analyte");
    const sys = p.specimen?.systemKey ?? "SERPL";
    const code = `${analyte.replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).map((w) => w.slice(0, 4).toUpperCase()).join("").slice(0, 10)}_${sys}`;
    return {
      suggestedCode: code,
      suggestedName: `${analyte.replace(/\b\w/g, (m) => m.toUpperCase())}, ${p.specimen?.label ?? "Serum/Plasma (assumed)"}`,
      component: analyte, specimen: p.specimen?.label ?? null, scale: p.scale ? SCALE_LABEL[p.scale] : null,
      testType: p.testType ?? "ANALYTE",
      nextSteps: [
        "Confirm analyte, specimen and result type with the requester",
        "Start a draft: the definition is pre-filled and lookup_standard proposes LOINC / CDISC codes",
        "Accept or correct the proposed mappings, set the unit and resolve validation blockers",
        "Submit for SME review, then QA approval and publication",
      ],
    };
  };

  if (!cands.length || (!analyteHits.length && !p.explicitCodes.length)) {
    // "did you mean": an unrecognized, non-generic word appears in a candidate's name or synonyms
    const GENERIC = new Set(["anti", "human", "hormone", "protein", "antigen", "antibody", "factor", "function", "count", "total", "free", "level", "panel", "serum", "blood", "acid", "test", "screen", "marker"]);
    const words = p.unrecognized.filter((w) => w.length >= 4 && !GENERIC.has(w));
    const dym = cands.filter((c) => words.some((w) => new RegExp(`\\b${w}`, "i").test(`${c.name} ${c.shortName} ${(c as unknown as { _syn: string[] })._syn?.join(" ") ?? ""}`)));
    if (dym.length && !p.analyte) {
      return { rec: { action: "CLARIFY", headline: "Did you mean one of these?", detail: `"${words.join(" ")}" is broader than a single test. Pick the test you need, or describe the analyte and specimen.`,
        options: dym.slice(0, 6).map((c) => ({ code: c.code, label: `${c.shortName} - ${c.name}` })) }, alerts };
    }
    if (!p.analyte && !p.unrecognized.length) {
      return { rec: { action: "CLARIFY", headline: "Tell me which test you need", detail: "I couldn't find an analyte or test name in the request. Try e.g. 'quantitative serum glucose'." }, alerts };
    }
    return { rec: { action: "CREATE_NEW", headline: "No suitable existing Test Code - recommend creating a new one", detail: `Nothing in the catalog measures "${p.analyte ?? p.unrecognized.join(" ")}". A new Test Code definition is proposed below.` }, alerts, proposal: proposal() };
  }

  if (exact.length) {
    const top = exact[0];
    // variant choice: analyte given but no specimen, and active variants exist across specimens
    const variants = cands.filter((c) => (c as unknown as { _analyte: string })._analyte === "exact" && c.availability === "ACTIVE" && c.lifecycle === "PUBLISHED" && c.classification !== "PROBABLE_DUPLICATE");
    const systems = new Set(variants.map((c) => `${c.systemKey}|${c.component}`));
    const uniqueTerm = new Set(p.termCodes.filter((code) => cands.find((c) => c.code === code && c.availability === "ACTIVE"))).size === 1;
    if (!p.specimen && !p.explicitCodes.length && !uniqueTerm && systems.size > 1 && p.intent === "FIND") {
      return { rec: { action: "CHOOSE_VARIANT", headline: `${p.analyte ?? "This analyte"} exists in ${systems.size} variants - which one do you need?`, detail: `Best general match is ${top.code}. Specify the specimen to narrow it down.`, primaryCode: top.code,
        options: variants.slice(0, 6).map((c) => ({ code: c.code, label: `${c.shortName} - ${c.specimens[0] ?? SYSTEM_LABEL[c.systemKey ?? ""] ?? ""}` })) }, alerts };
    }
    if (p.intent === "CREATE") {
      return { rec: { action: "DUPLICATE_WARNING", headline: `Don't create a new code - ${top.code} already exists`, detail: `${top.name} (v${top.version}) matches the request at ${top.score}%. Creating a new code would duplicate it. Reuse ${top.code} instead.`, primaryCode: top.code }, alerts };
    }
    return { rec: { action: "REUSE", headline: `Reuse ${top.code}`, detail: `${top.name} (v${top.version}) matches the request at ${top.score}%.`, primaryCode: top.code }, alerts };
  }

  const retired = analyteHits.find((c) => c.classification === "NOT_FOR_NEW_USE" && c.replacedBy);
  if (retired) {
    return { rec: { action: "USE_REPLACEMENT", headline: `${retired.code} is not available for new use - use ${retired.replacedBy!.code}`, detail: `${retired.name} is ${retired.lifecycle === "RETIRED" ? "retired" : "restricted to existing studies"}. The designated replacement is ${retired.replacedBy!.code} (${retired.replacedBy!.name}).`, primaryCode: retired.replacedBy!.code }, alerts };
  }
  const draft = analyteHits.find((c) => c.lifecycle === "DRAFT");
  if (draft) {
    return { rec: { action: "CLARIFY", headline: `A draft already exists: ${draft.code}`, detail: `${draft.name} is in DRAFT. Join that request rather than creating a parallel one.`, primaryCode: draft.code }, alerts };
  }
  return { rec: { action: "CREATE_NEW", headline: "No exact match - related tests exist, but none fit", detail: `The analyte exists in the catalog but not with the requested specimen/result type. Review the related codes; if none fit, create a new Test Code.` }, alerts, proposal: proposal() };
}
