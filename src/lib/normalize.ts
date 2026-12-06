// Shared, deterministic normalization used by the seed, the search projection and the parser.

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/haemo/g, "hemo")
    .replace(/oestr/g, "estr")
    .replace(/\bw\/\s*/g, "with ")
    .replace(/\bw\s+(?=diff)/g, "with ")
    .replace(/[^a-z0-9+%./\s-]/g, " ")
    .replace(/\.(?=\s|$)/g, " ")
    .replace(/[-/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Specimen-system grouping used for semantic duplicate keys. */
export function systemKey(loincSystem: string): string {
  const s = loincSystem.toLowerCase();
  if (s === "ser/plas/bld") return "SERPLBLD";
  if (s === "ser/plas" || s === "ser" || s === "plas") return "SERPL";
  if (s === "bld" || s === "rbc" || s === "bld/plt") return "BLD";
  if (s.includes("urine")) return "UR";
  if (s === "ppp") return "PPP";
  if (s === "csf") return "CSF";
  if (s.includes("respiratory")) return "RESP";
  return s.toUpperCase().replace(/[^A-Z+]/g, "");
}

export const SYSTEM_LABEL: Record<string, string> = {
  SERPL: "Serum/Plasma",
  SERPLBLD: "Serum/Plasma/Blood",
  BLD: "Whole blood",
  UR: "Urine",
  PPP: "Plasma (citrate)",
  CSF: "CSF",
  RESP: "Respiratory swab",
  SWEAT: "Sweat",
  SALIVA: "Saliva",
  STOOL: "Stool",
};

/** LOINC component key: lower-case, keeps "^" (challenge/timing) and "." (sub-part) separators. */
export function componentKey(component: string): string {
  return component.toLowerCase().replace(/\s+/g, " ").trim();
}

export const SCALE_LABEL: Record<string, string> = {
  Qn: "Quantitative",
  Ord: "Qualitative (ordinal)",
  Nom: "Nominal",
  Nar: "Narrative / panel",
};
