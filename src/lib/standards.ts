// Tool: lookup_standard - deterministic standards enrichment.
// Suggests LOINC / CDISC / UCUM codes from (a) the reference terminology subset and
// (b) codes already approved in the catalog. Suggestions are PROPOSED until a person accepts them.
import { q } from "./db";
import { normalizeText, systemKey } from "./normalize";

export type Semantics = { component: string; property?: string | null; time?: string | null; system: string; scale: string; method?: string | null };
export type Suggestion = {
  system: "LOINC" | "CDISC_LBTESTCD" | "UCUM";
  code: string;
  display: string;
  confidence: number; // 0..1
  reasons: string[];
  source: "REFERENCE" | "CATALOG";
  verified: boolean;
  component?: string | null;
  property?: string | null;
  scale?: string | null;
  systemAxis?: string | null;
};

type RefRow = { system: string; code: string; display: string; component: string | null; property: string | null; system_axis: string | null; scale: string | null; synonyms: string | null; verified: boolean; source: "REFERENCE" | "CATALOG" };

const tokens = (s: string) => new Set(normalizeText(s).split(" ").filter((t) => t.length > 1));

function nameScore(target: string, names: string[]): { score: number; why: string } {
  const t = normalizeText(target);
  if (!t) return { score: 0, why: "" };
  for (const n of names) if (normalizeText(n) === t) return { score: 0.6, why: `analyte "${n}" matches` };
  const tt = tokens(target);
  let best = 0, bestName = "";
  for (const n of names) {
    const nt = tokens(n);
    const inter = [...tt].filter((x) => nt.has(x)).length;
    const j = inter / Math.max(1, new Set([...tt, ...nt]).size);
    if (j > best) { best = j; bestName = n; }
  }
  return best >= 0.5 ? { score: 0.4, why: `analyte similar to "${bestName}"` } : { score: 0, why: "" };
}

async function referenceRows(): Promise<RefRow[]> {
  const ref = await q<RefRow>(`SELECT system, code, display, component, property, system_axis, scale, synonyms, verified, 'REFERENCE' AS source FROM ref_terminology`);
  const cat = await q<RefRow>(`
    SELECT DISTINCT ON (sm.standard_system, sm.code) sm.standard_system AS system, sm.code, sm.display,
           CASE WHEN sm.standard_system = 'LOINC' THEN os.component_display END AS component,
           CASE WHEN sm.standard_system = 'LOINC' THEN os.property_code END AS property,
           CASE WHEN sm.standard_system = 'LOINC' THEN os.system_code END AS system_axis,
           CASE WHEN sm.standard_system = 'LOINC' THEN os.scale_code END AS scale,
           (SELECT string_agg(term_text, '|') FROM test_code_term tt WHERE tt.test_code_version_id = sm.test_code_version_id) AS synonyms,
           true AS verified, 'CATALOG' AS source
    FROM standard_mapping sm
    JOIN observation_semantic os ON os.test_code_version_id = sm.test_code_version_id
    JOIN search_document sd ON sd.test_code_version_id = sm.test_code_version_id AND sd.is_current AND sd.lifecycle_status = 'PUBLISHED'
    WHERE sm.mapping_status = 'APPROVED' AND ((sm.is_primary AND sm.standard_system = 'LOINC') OR sm.standard_system = 'CDISC_LBTESTCD')`);
  return [...ref, ...cat];
}

export async function suggestStandards(sem: Semantics, extraNames: string[] = []): Promise<Suggestion[]> {
  const rows = await referenceRows();
  const names = [sem.component, ...extraNames].filter(Boolean);
  const out = new Map<string, Suggestion>();

  for (const r of rows) {
    const rNames = [r.component ?? r.display, r.display, ...(r.synonyms?.split("|") ?? [])].filter(Boolean) as string[];
    let best = { score: 0, why: "" };
    for (const n of names) { const s = nameScore(n, rNames); if (s.score > best.score) best = s; }
    if (!best.score) continue;
    const reasons = [best.why];
    let conf = best.score;
    if (r.system === "LOINC") {
      if (r.system_axis && r.system_axis === sem.system) { conf += 0.25; reasons.push(`system ${r.system_axis} matches`); }
      else if (r.system_axis && systemKey(r.system_axis) === systemKey(sem.system)) { conf += 0.15; reasons.push(`system ${r.system_axis} compatible with ${sem.system}`); }
      else if (r.system_axis) { conf -= 0.3; reasons.push(`system ${r.system_axis} differs from ${sem.system}`); }
      if (r.scale && r.scale === sem.scale) { conf += 0.1; reasons.push(`scale ${r.scale} matches`); }
      else if (r.scale) { conf -= 0.2; reasons.push(`scale ${r.scale} differs`); }
      if (sem.property && r.property) {
        if (r.property === sem.property) { conf += 0.05; reasons.push(`property ${r.property} matches`); }
        else { conf -= 0.1; reasons.push(`property ${r.property} differs from ${sem.property}`); }
      }
    } else {
      conf = Math.min(0.9, conf + 0.2);
    }
    conf = Math.max(0, Math.min(1, Math.round(conf * 100) / 100));
    if (conf < 0.35) continue;
    const key = `${r.system}|${r.code}`;
    const prev = out.get(key);
    if (!prev || prev.confidence < conf) {
      out.set(key, { system: r.system as Suggestion["system"], code: r.code, display: r.display, confidence: conf, reasons, source: r.source, verified: r.verified,
        component: r.component, property: r.property, scale: r.scale, systemAxis: r.system_axis });
    }
  }
  return [...out.values()].sort((a, b) => b.confidence - a.confidence).slice(0, 8);
}

export async function isKnownUcum(code: string): Promise<boolean> {
  const r = await q(`SELECT 1 FROM ref_terminology WHERE system = 'UCUM' AND code = $1`, [code]);
  return r.length > 0;
}

export async function ucumUnits() {
  return q<{ code: string; display: string }>(`SELECT code, display FROM ref_terminology WHERE system = 'UCUM' ORDER BY display`);
}
