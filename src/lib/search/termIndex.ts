// In-memory term index built from the search projection (current versions only).
// Rebuilt on demand (cache invalidated when projection is rebuilt).
import { q } from "../db";
import { componentKey, normalizeText } from "../normalize";

export type TermEntry = { code: string; componentKey: string; component: string; systemKey: string | null; active: boolean; term: string };

type Index = { terms: Map<string, TermEntry[]>; maxNgram: number; loadedAt: number };

let cache: Index | null = null;
const TTL_MS = 60_000;

export function invalidateTermIndex() {
  cache = null;
}

export async function getTermIndex(): Promise<Index> {
  if (cache && Date.now() - cache.loadedAt < TTL_MS) return cache;
  const rows = await q<{
    canonical_code: string; canonical_name: string; short_name: string; analyte_component: string | null; system_key: string | null; availability_status: string; lifecycle_status: string; synonyms: string[];
  }>(`SELECT canonical_code, canonical_name, short_name, analyte_component, system_key, availability_status, lifecycle_status, synonyms FROM search_document WHERE is_current`);

  const terms = new Map<string, TermEntry[]>();
  let maxNgram = 1;
  const add = (raw: string, e: Omit<TermEntry, "term">) => {
    const n = normalizeText(raw);
    if (!n) return;
    const list = terms.get(n) ?? [];
    if (!list.some((x) => x.code === e.code)) list.push({ ...e, term: raw });
    terms.set(n, list);
    maxNgram = Math.max(maxNgram, n.split(" ").length);
  };
  for (const r of rows) {
    const comp = r.analyte_component ?? r.canonical_name;
    const base = { code: r.canonical_code, componentKey: componentKey(comp), component: comp, systemKey: r.system_key, active: r.availability_status === "ACTIVE" && r.lifecycle_status === "PUBLISHED" };
    add(r.canonical_name, base);
    add(r.short_name, base);
    for (const s of r.synonyms ?? []) add(s, base);
    // the bare LOINC component (e.g. "Glucose") is itself a term, but drop LOINC suffix syntax
    // only for plain components - "Glucose^post CFst" must not answer to the bare word "glucose"
    if (!/[\^.]/.test(comp) && comp.length > 2) add(comp, base);
  }
  cache = { terms, maxNgram: Math.min(maxNgram, 7), loadedAt: Date.now() };
  return cache;
}
