import { z } from "zod";

// ---------- Tool contract: parse_request ----------
export const ParsedRequestSchema = z.object({
  rawText: z.string(),
  intent: z.enum(["FIND", "CREATE"]),
  analyte: z.string().nullable(), // display analyte, e.g. "Glucose"
  componentKeys: z.array(z.string()), // normalized component keys from the catalog vocabulary
  matchedTerms: z.array(z.string()), // phrases recognized in the text
  termCodes: z.array(z.string()), // canonical codes whose synonyms matched
  specimen: z.object({ systemKey: z.string(), label: z.string(), phrase: z.string() }).nullable(),
  scale: z.enum(["Qn", "Ord", "Nom"]).nullable(),
  testType: z.enum(["ANALYTE", "PANEL", "CALCULATED"]).nullable(),
  method: z.string().nullable(),
  fasting: z.boolean(),
  explicitCodes: z.array(z.string()), // canonical / LOINC / local codes typed by the user
  context: z.string().nullable(), // e.g. "clinical study"
  unrecognized: z.array(z.string()),
  conflicts: z.array(z.object({ phrase: z.string(), codes: z.array(z.string()) })).default([]),
  confidence: z.number(), // 0..1
  parseMethod: z.enum(["RULES", "LLM", "RULES+LLM"]),
});
export type ParsedRequest = z.infer<typeof ParsedRequestSchema>;

export type ReasonStatus = "match" | "partial" | "mismatch" | "info" | "warn";
export type Reason = { key: string; label: string; status: ReasonStatus; detail: string };

export type Classification =
  | "EXACT_MATCH"
  | "PROBABLE_DUPLICATE"
  | "RELATED_DIFFERENT"
  | "NOT_FOR_NEW_USE"
  | "WEAK_MATCH";

export type Candidate = {
  testCodeId: string;
  versionId: string;
  code: string;
  name: string;
  shortName: string;
  version: string;
  lifecycle: string;
  availability: string;
  testType: string;
  domain: string;
  component: string | null;
  systemKey: string | null;
  scale: string | null;
  method: string | null;
  loinc: string | null;
  loincStatus: string | null;
  specimens: string[];
  units: string[];
  score: number; // 0..100
  rawScore: number;
  classification: Classification;
  reasons: Reason[];
  retrievedBy: string[];
  duplicateOf?: string;
  replacedBy?: { code: string; name: string } | null;
};

export type Recommendation = {
  action: "REUSE" | "DUPLICATE_WARNING" | "CHOOSE_VARIANT" | "USE_REPLACEMENT" | "CREATE_NEW" | "CLARIFY";
  headline: string;
  detail: string;
  primaryCode?: string;
  options?: { code: string; label: string }[];
};

export type CatalogAlert = { type: "DUPLICATE_IN_CATALOG" | "MAPPING_ISSUE" | "DRAFT_IN_PROGRESS" | "CONFLICTING_SYNONYM"; message: string; codes: string[] };

export type TraceStep = { tool: string; ms: number; summary: string };

export type ProposedDefinition = {
  suggestedCode: string;
  suggestedName: string;
  component: string | null;
  specimen: string | null;
  scale: string | null;
  testType: string;
  nextSteps: string[];
};

export type AgentResponse = {
  requestId: string;
  parsed: ParsedRequest;
  candidates: Candidate[];
  recommendation: Recommendation;
  alerts: CatalogAlert[];
  summary: string;
  summarySource: "TEMPLATE" | "LLM";
  proposal?: ProposedDefinition;
  trace: TraceStep[];
  llm: { enabled: boolean; used: boolean; note?: string };
};
