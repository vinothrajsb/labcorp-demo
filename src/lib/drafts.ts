// Tool: create_draft + draft editing. Drafts are the only place master data can change.
// Published versions are immutable (DB triggers); changes go through a new DRAFT version.
import type { PoolClient } from "pg";
import { z } from "zod";
import { pool, q } from "./db";
import { SPECIMENS } from "../data/specimens";
import { normalizeText } from "./normalize";
import { rebuildSearchProjection } from "./projection";
import { invalidateTermIndex } from "./search/termIndex";
import { suggestStandards } from "./standards";
import type { User } from "./users";

// ---------------------------------------------------------------------------
// Contract
// ---------------------------------------------------------------------------
export const MappingInput = z.object({
  system: z.enum(["LOINC", "CDISC_LBTESTCD", "CDISC_LBTEST", "SNOMED_CT", "UCUM", "CPT"]),
  code: z.string().min(1).max(40),
  display: z.string().max(250).default(""),
  status: z.enum(["PROPOSED", "VALIDATED", "APPROVED", "REJECTED"]).default("VALIDATED"),
  isPrimary: z.boolean().default(false),
  context: z.enum(["ORDER", "RESULT", "SPECIMEN", "BILLING", "SUBMISSION"]).default("RESULT"),
  source: z.enum(["USER", "SUGGESTED", "CARRIED_OVER"]).default("USER"),
  confidence: z.number().nullable().optional(),
  evidence: z.string().nullable().optional(),
});

export const DraftInput = z.object({
  identity: z.object({
    code: z.string().regex(/^[A-Z0-9][A-Z0-9_]{2,39}$/, "Use 3-40 upper-case letters, digits or _"),
    name: z.string().min(3).max(200),
    short: z.string().min(1).max(80),
    description: z.string().max(2000).nullable().optional(),
    testType: z.enum(["ANALYTE", "PANEL", "CALCULATED"]),
    orderability: z.enum(["ORDERABLE", "RESULT_ONLY", "BOTH"]),
    domain: z.string().min(2).max(40),
    subcategory: z.string().max(60).nullable().optional(),
    local: z.boolean().default(false),
  }),
  semantics: z.object({
    component: z.string().min(1).max(120),
    property: z.string().max(20).nullable().optional(),
    time: z.string().max(20).nullable().optional(),
    system: z.string().min(1).max(30),
    scale: z.enum(["Qn", "Ord", "Nom", "Nar"]),
    method: z.string().max(120).nullable().optional(),
  }),
  result: z.object({
    dataType: z.enum(["QUANTITY", "CODED", "TEXT", "RATIO", "BOOLEAN"]),
    unitCode: z.string().max(30).nullable().optional(),
    unitDisplay: z.string().max(40).nullable().optional(),
    altUnits: z.array(z.object({ code: z.string(), display: z.string() })).default([]),
    precision: z.number().int().min(0).max(6).nullable().optional(),
    valueSet: z.string().max(60).nullable().optional(),
  }).nullable(),
  specimenKey: z.string().nullable(),
  synonyms: z.array(z.string().min(1).max(200)).default([]),
  mappings: z.array(MappingInput).default([]),
  components: z.array(z.string()).default([]),
  calc: z.object({
    name: z.string().min(1).max(120),
    expr: z.string().min(1),
    formulaVersion: z.string().default("1"),
    inputs: z.array(z.object({ role: z.string().min(1), code: z.string().nullable().optional(), unit: z.string().nullable().optional() })),
  }).nullable(),
  changeSummary: z.string().max(1000).nullable().optional(),
});
export type DraftInputT = z.infer<typeof DraftInput>;

export class DraftError extends Error {}

const EDITABLE = ["DRAFT", "CHANGES_REQUESTED"];
const SCALE_DISPLAY: Record<string, string> = { Qn: "Quantitative", Ord: "Ordinal", Nom: "Nominal", Nar: "Narrative" };
const LOINC_SYSTEM_TO_SPECIMEN: Record<string, string> = { "Ser/Plas": "SERPL", Ser: "SER", Bld: "EDTA", Urine: "URINE", PPP: "CITRATE", CSF: "CSF", Respiratory: "SWAB_NP" };
const SYSTEMKEY_TO_LOINC: Record<string, string> = { SERPL: "Ser/Plas", BLD: "Bld", UR: "Urine", PPP: "PPP", CSF: "CSF", RESP: "Respiratory", SWEAT: "Sweat", SALIVA: "Saliva", STOOL: "Stool" };

async function audit(c: PoolClient, versionId: string | null, action: string, user: string, detail: { field?: string; old?: string | null; new?: string | null; reason?: string | null } = {}) {
  await c.query(`INSERT INTO audit_event (test_code_version_id, entity_name, action, field_name, old_value, new_value, reason_code, user_id, correlation_id)
    VALUES ($1,'TEST_CODE_VERSION',$2,$3,$4,$5,$6,$7,$8)`,
    [versionId, action, detail.field ?? null, detail.old ?? null, detail.new ?? null, detail.reason ?? null, user, `ui-${Date.now()}`]);
}

// ---------------------------------------------------------------------------
// Write all version-scoped children from the input (replace semantics)
// ---------------------------------------------------------------------------
async function writeChildren(c: PoolClient, vid: string, input: DraftInputT, user: User) {
  // delete in dependency order
  await c.query(`DELETE FROM permitted_unit WHERE result_definition_id IN (SELECT result_definition_id FROM test_result_definition WHERE test_code_version_id=$1)`, [vid]);
  await c.query(`DELETE FROM test_result_definition WHERE test_code_version_id=$1`, [vid]);
  await c.query(`DELETE FROM specimen_stability_rule WHERE specimen_requirement_id IN (SELECT specimen_requirement_id FROM specimen_requirement WHERE test_code_version_id=$1)`, [vid]);
  await c.query(`DELETE FROM specimen_requirement WHERE test_code_version_id=$1`, [vid]);
  await c.query(`DELETE FROM calculation_input WHERE calculation_id IN (SELECT calculation_id FROM calculation_definition WHERE test_code_version_id=$1)`, [vid]);
  await c.query(`DELETE FROM calculation_definition WHERE test_code_version_id=$1`, [vid]);
  for (const t of ["test_code_term", "observation_semantic", "standard_mapping"]) await c.query(`DELETE FROM ${t} WHERE test_code_version_id=$1`, [vid]);
  await c.query(`DELETE FROM panel_component WHERE panel_test_code_version_id=$1`, [vid]);
  await c.query(`DELETE FROM data_provenance WHERE test_code_version_id=$1 AND source_type IN ('RULE_SUGGESTION','AGENT_REQUEST','MANUAL')`, [vid]);

  const { identity: id, semantics: s } = input;
  // terms
  const seen = new Set<string>();
  const terms: [string, string, boolean][] = [[id.name, "CANONICAL", true], [id.short, "SHORT", false], ...input.synonyms.map((x) => [x, "SYNONYM", false] as [string, string, boolean])];
  for (const [text, type, pref] of terms) {
    const n = normalizeText(text);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    await c.query(`INSERT INTO test_code_term (test_code_version_id, term_text, term_type, source_system, normalized_term, is_preferred) VALUES ($1,$2,$3,'TCM',$4,$5)`,
      [vid, text, /^[A-Z0-9+\-/%]{2,8}$/.test(text) && type === "SYNONYM" ? "ABBREVIATION" : type, n, pref]);
  }
  // semantics
  await c.query(`INSERT INTO observation_semantic (test_code_version_id, component_display, property_code, property_display, time_aspect_code, time_aspect_display,
      system_code, system_display, scale_code, scale_display, method_display) VALUES ($1,$2,$3,$3,$4,$5,$6,$6,$7,$8,$9)`,
    [vid, s.component, s.property ?? null, s.time ?? "Pt", s.time === "24H" ? "24 hour" : "Point in time", s.system, s.scale, SCALE_DISPLAY[s.scale], s.method ?? null]);
  // result
  if (id.testType !== "PANEL" && input.result) {
    const r = input.result;
    const rd = await c.query(`INSERT INTO test_result_definition (test_code_version_id, result_data_type, result_scale, default_unit_code, default_unit_display, decimal_precision, coded_value_set_id, result_required)
      VALUES ($1,$2,$3,$4,$5,$6,$7,true) RETURNING result_definition_id`,
      [vid, r.dataType, { Qn: "Quantitative", Ord: "Ordinal", Nom: "Nominal", Nar: "Narrative" }[s.scale], r.unitCode || null, r.unitDisplay || r.unitCode || null, r.precision ?? null, r.valueSet || null]);
    const units = [...(r.unitCode ? [{ code: r.unitCode, display: r.unitDisplay || r.unitCode }] : []), ...r.altUnits.filter((u) => u.code && u.code !== r.unitCode)];
    for (let i = 0; i < units.length; i++) {
      await c.query(`INSERT INTO permitted_unit (result_definition_id, unit_code, unit_display, is_default) VALUES ($1,$2,$3,$4)`, [rd.rows[0].result_definition_id, units[i].code, units[i].display, i === 0]);
    }
    if (r.unitCode) await c.query(`INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, mapping_context, mapping_status, mapped_by)
      VALUES ($1,'UCUM','http://unitsofmeasure.org',$2,$3,'RESULT','VALIDATED',$4)`, [vid, r.unitCode, r.unitDisplay || r.unitCode, user.id]);
  }
  // specimen (template-based; operational values are synthetic templates - assumption A-27)
  const spec = input.specimenKey ? SPECIMENS[input.specimenKey] : null;
  if (spec) {
    const sr = await c.query(`INSERT INTO specimen_requirement (test_code_version_id, specimen_type_code, specimen_type_display, loinc_system_code, container_type_code,
        container_additive_code, minimum_volume, preferred_volume, volume_unit, collection_instruction, patient_preparation, processing_instruction,
        collection_to_processing_limit, shipping_temperature, primary_specimen_flag, rejection_criteria)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,true,$15) RETURNING specimen_requirement_id`,
      [vid, spec.specimen_type_code, spec.specimen_type_display, spec.loinc_system_code, spec.container_type_code, spec.container_additive_code ?? null,
       spec.minimum_volume, spec.preferred_volume, spec.volume_unit, spec.collection_instruction, spec.patient_preparation ?? null, spec.processing_instruction ?? null,
       spec.collection_to_processing_limit ?? null, spec.shipping_temperature, spec.rejection_criteria]);
    for (const st of spec.stability) {
      await c.query(`INSERT INTO specimen_stability_rule (specimen_requirement_id, temperature_category, minimum_temperature, maximum_temperature, temperature_unit,
          maximum_duration, duration_start_event, freeze_thaw_limit, evidence_reference) VALUES ($1,$2,$3,$4,'Cel',$5,'COLLECTION',$6,'SYNTHETIC template - not validated')`,
        [sr.rows[0].specimen_requirement_id, st.temperature_category, st.min, st.max, st.duration, st.freezeThaw ?? null]);
    }
    if (spec.snomed_specimen) await c.query(`INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, mapping_context, mapping_status, mapped_by)
      VALUES ($1,'SNOMED_CT','http://snomed.info/sct',$2,$3,'SPECIMEN','VALIDATED',$4)`, [vid, spec.snomed_specimen[0], spec.snomed_specimen[1], user.id]);
  }
  // other mappings
  for (const m of input.mappings.filter((x) => x.system !== "UCUM")) {
    await c.query(`INSERT INTO standard_mapping (test_code_version_id, standard_system, code, display, standard_version, mapping_relationship, mapping_context, mapping_status,
        is_primary, mapped_by, confidence_score, evidence_reference)
      VALUES ($1,$2,$3,$4,$5,'EXACT',$6,$7,$8,$9,$10,$11)`,
      [vid, m.system, m.code, m.display || m.code, m.system === "LOINC" ? "2.81" : null, m.context, m.status, m.isPrimary,
       m.source === "SUGGESTED" ? "tool.lookup_standard" : user.id, m.confidence ?? null, m.evidence ?? null]);
    if (m.source === "SUGGESTED") await c.query(`INSERT INTO data_provenance (test_code_version_id, attribute_path, source_type, source_system, source_record_id,
        proposed_by_agent, confidence_score, validation_status, retrieved_at) VALUES ($1,$2,'RULE_SUGGESTION','lookup_standard',$3,'test-code-orchestrator',$4,$5,now())`,
      [vid, `standard_mapping.${m.system}`, m.code, m.confidence ?? null, m.status === "PROPOSED" ? "AWAITING_ACCEPTANCE" : "ACCEPTED_BY_USER"]);
  }
  // panel components -> head version of each component code
  let seq = 1;
  for (const code of input.components) {
    const [head] = await c.query(`SELECT test_code_version_id FROM search_document WHERE canonical_code=$1 AND is_current`, [code]).then((r) => r.rows);
    if (!head) throw new DraftError(`Unknown panel component ${code}`);
    await c.query(`INSERT INTO panel_component (panel_test_code_version_id, component_test_code_version_id, sequence_number, required_flag, component_role, expansion_behavior)
      VALUES ($1,$2,$3,true,$4,'EXPAND')`, [vid, head.test_code_version_id, seq++, "MEMBER"]);
  }
  // calculation
  if (input.calc && id.testType === "CALCULATED") {
    const cd = await c.query(`INSERT INTO calculation_definition (test_code_version_id, formula_name, formula_expression, formula_version, output_unit_code, missing_input_behavior)
      VALUES ($1,$2,$3,$4,$5,'NO_RESULT') RETURNING calculation_id`, [vid, input.calc.name, input.calc.expr, input.calc.formulaVersion, input.result?.unitCode ?? null]);
    let n = 1;
    for (const inp of input.calc.inputs) {
      const head = inp.code ? (await c.query(`SELECT test_code_version_id FROM search_document WHERE canonical_code=$1 AND is_current`, [inp.code])).rows[0] : null;
      if (inp.code && !head) throw new DraftError(`Unknown calculation input ${inp.code}`);
      await c.query(`INSERT INTO calculation_input (calculation_id, input_test_code_version_id, input_role, required_flag, unit_required, sequence) VALUES ($1,$2,$3,true,$4,$5)`,
        [cd.rows[0].calculation_id, head?.test_code_version_id ?? null, inp.role, inp.unit ?? null, n++]);
    }
  }
}

async function refreshSearch(c: PoolClient) {
  await rebuildSearchProjection(c);
  invalidateTermIndex();
}

// ---------------------------------------------------------------------------
// Read a version back into the editor contract
// ---------------------------------------------------------------------------
export async function readDraftInput(versionId: string): Promise<DraftInputT & { meta: Record<string, unknown> }> {
  const [v] = await q(`SELECT v.*, t.* FROM test_code_version v JOIN test_code t USING (test_code_id) WHERE v.test_code_version_id=$1`, [versionId]);
  if (!v) throw new DraftError("Version not found");
  const [s] = await q(`SELECT * FROM observation_semantic WHERE test_code_version_id=$1`, [versionId]);
  const [rd] = await q(`SELECT * FROM test_result_definition WHERE test_code_version_id=$1`, [versionId]);
  const units = rd ? await q(`SELECT unit_code code, unit_display display, is_default FROM permitted_unit WHERE result_definition_id=$1 ORDER BY is_default DESC`, [rd.result_definition_id]) : [];
  const [sr] = await q(`SELECT * FROM specimen_requirement WHERE test_code_version_id=$1 LIMIT 1`, [versionId]);
  const terms = await q<{ term_text: string; term_type: string }>(`SELECT term_text, term_type FROM test_code_term WHERE test_code_version_id=$1 ORDER BY term_text`, [versionId]);
  const maps = await q(`SELECT * FROM standard_mapping WHERE test_code_version_id=$1 AND standard_system NOT IN ('UCUM','SNOMED_CT') ORDER BY is_primary DESC, standard_system`, [versionId]);
  const comps = await q<{ code: string }>(`SELECT t.canonical_code code FROM panel_component pc JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id
    JOIN test_code t ON t.test_code_id = cv.test_code_id WHERE pc.panel_test_code_version_id=$1 ORDER BY sequence_number`, [versionId]);
  const [calc] = await q(`SELECT * FROM calculation_definition WHERE test_code_version_id=$1`, [versionId]);
  const calcInputs = calc ? await q(`SELECT ci.input_role role, t.canonical_code code, ci.unit_required unit FROM calculation_input ci
    LEFT JOIN test_code_version iv ON iv.test_code_version_id = ci.input_test_code_version_id LEFT JOIN test_code t ON t.test_code_id = iv.test_code_id
    WHERE ci.calculation_id=$1 ORDER BY ci.sequence`, [calc.calculation_id]) : [];
  const specimenKey = sr ? Object.values(SPECIMENS).find((x) => x.specimen_type_display === sr.specimen_type_display)?.key ?? null : null;

  return {
    identity: { code: v.canonical_code, name: v.canonical_name, short: v.short_name, description: v.description, testType: v.test_type, orderability: v.orderability,
      domain: v.clinical_domain, subcategory: v.subcategory, local: v.global_or_local === "LOCAL" },
    semantics: { component: s?.component_display ?? "", property: s?.property_code ?? null, time: s?.time_aspect_code ?? "Pt", system: s?.system_code ?? "", scale: s?.scale_code ?? "Qn", method: s?.method_display ?? null },
    result: rd ? { dataType: rd.result_data_type, unitCode: rd.default_unit_code, unitDisplay: rd.default_unit_display,
      altUnits: units.filter((u) => !u.is_default).map((u) => ({ code: u.code, display: u.display })), precision: rd.decimal_precision, valueSet: rd.coded_value_set_id } : null,
    specimenKey,
    synonyms: terms.filter((t) => !["CANONICAL", "SHORT"].includes(t.term_type)).map((t) => t.term_text),
    mappings: maps.map((m) => ({ system: m.standard_system, code: m.code, display: m.display ?? "", status: m.mapping_status, isPrimary: m.is_primary, context: m.mapping_context,
      source: m.mapped_by === "tool.lookup_standard" ? "SUGGESTED" : "USER", confidence: m.confidence_score ? Number(m.confidence_score) : null, evidence: m.evidence_reference })),
    components: comps.map((x) => x.code),
    calc: calc ? { name: calc.formula_name, expr: calc.formula_expression, formulaVersion: calc.formula_version, inputs: calcInputs.map((i) => ({ role: i.role, code: i.code, unit: i.unit })) } : null,
    changeSummary: v.change_summary,
    meta: { versionId, testCodeId: v.test_code_id, version: v.version_number, status: v.lifecycle_status, availability: v.availability_status, createdBy: v.created_by,
      previousVersionId: v.previous_version_id, changeType: v.change_type, smeReviewRequired: v.sme_review_required, submittedBy: v.submitted_by,
      materialReasons: v.material_change_reasons ?? [], hasPublished: false },
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------
export async function createDraft(input: DraftInputT, user: User, opts: { sourceRequestId?: string; justification?: string | null } = {}) {
  const parsed = DraftInput.parse(input);
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const exists = await c.query(`SELECT 1 FROM test_code WHERE canonical_code=$1`, [parsed.identity.code]);
    if (exists.rowCount) throw new DraftError(`Code ${parsed.identity.code} already exists. Codes are never reused - pick another code or create a new version of the existing one.`);
    const id = parsed.identity;
    const tc = await c.query(`INSERT INTO test_code (canonical_code, canonical_name, short_name, description, test_type, orderability, reportability, clinical_domain, subcategory,
        global_or_local, owning_domain, is_synthetic, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$8,true,$11) RETURNING test_code_id`,
      [id.code, id.name, id.short, id.description ?? null, id.testType, id.orderability, id.orderability !== "ORDERABLE", id.domain, id.subcategory ?? null, id.local ? "LOCAL" : "GLOBAL", user.id]);
    const v = await c.query(`INSERT INTO test_code_version (test_code_id, version_number, lifecycle_status, availability_status, change_type, change_summary, source_request_id, created_by)
      VALUES ($1,'1.0','DRAFT','INACTIVE','NEW',$2,$3,$4) RETURNING test_code_version_id`,
      [tc.rows[0].test_code_id, parsed.changeSummary ?? "New Test Code", opts.sourceRequestId ?? null, user.id]);
    const vid = v.rows[0].test_code_version_id;
    await writeChildren(c, vid, parsed, user);
    await audit(c, vid, "CREATE_DRAFT", user.id, { new: `${id.code} v1.0`, reason: opts.justification ? "DUPLICATE_OVERRIDE" : opts.sourceRequestId ? "FROM_REQUEST" : "MANUAL" });
    if (opts.justification) await audit(c, vid, "DUPLICATE_OVERRIDE_JUSTIFICATION", user.id, { new: opts.justification, reason: "DUPLICATE_OVERRIDE" });
    if (opts.sourceRequestId) await c.query(`INSERT INTO data_provenance (test_code_version_id, attribute_path, source_type, source_record_id, proposed_by_agent, validation_status, retrieved_at)
      VALUES ($1,'test_code','AGENT_REQUEST',$2,'test-code-orchestrator','DRAFTED_FROM_REQUEST',now())`, [vid, opts.sourceRequestId]);
    await refreshSearch(c);
    await c.query("COMMIT");
    return vid as string;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Builds a pre-filled draft from an agent request that ended in CREATE_NEW / DUPLICATE_WARNING. */
export async function draftInputFromRequest(requestId: string): Promise<DraftInputT> {
  const [r] = await q<{ request_text: string; parsed_request: { analyte: string | null; unrecognized: string[]; specimen: { systemKey: string; label: string } | null; scale: string | null; testType: string | null; matchedTerms: string[] } }>(
    `SELECT request_text, parsed_request FROM test_code_request WHERE request_id=$1`, [requestId]);
  if (!r) throw new DraftError("Request not found");
  const p = r.parsed_request;
  const analyteText = p.analyte ?? (p.unrecognized.join(" ") || "New analyte");
  const sysKey = p.specimen?.systemKey ?? "SERPL";
  const loincSystem = SYSTEMKEY_TO_LOINC[sysKey] ?? "Ser/Plas";
  const scale = (p.scale ?? "Qn") as "Qn" | "Ord" | "Nom";
  const sugg = await suggestStandards({ component: analyteText, system: loincSystem, scale }, p.matchedTerms ?? []);
  const loinc = sugg.find((s) => s.system === "LOINC" && s.confidence >= 0.85);
  const cdisc = sugg.find((s) => s.system === "CDISC_LBTESTCD" && s.confidence >= 0.6);
  const titled = analyteText.replace(/\b\w/g, (m) => m.toUpperCase()).replace(/^Anti /, "Anti-");
  const abbr = (await q<{ synonyms: string | null }>(`SELECT synonyms FROM ref_terminology WHERE system='LOINC' AND code=$1`, [loinc?.code ?? ""]))[0]?.synonyms
    ?.split("|").find((x) => /^[A-Z][A-Z0-9]{1,5}$/.test(x));
  const codeBase = (abbr ?? analyteText.split(/\s+/).map((w) => w.slice(0, 4)).join("")).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const specLabel = { SERPL: "Serum or Plasma", BLD: "Whole Blood", UR: "Urine", CSF: "Cerebrospinal Fluid", SWEAT: "Sweat" }[sysKey] ?? p.specimen?.label ?? "Serum or Plasma";
  let code = `${codeBase}_${sysKey}`;
  for (let i = 2; (await q(`SELECT 1 FROM test_code WHERE canonical_code=$1`, [code])).length; i++) code = `${codeBase}_${sysKey}${i}`;
  return {
    identity: { code, name: `${titled}${abbr ? ` (${abbr})` : ""}, ${specLabel}`, short: abbr ?? titled.slice(0, 40), description: `Drafted from request: "${r.request_text}"`,
      testType: (p.testType as "ANALYTE" | "PANEL" | "CALCULATED") ?? "ANALYTE", orderability: "BOTH", domain: "CHEMISTRY", subcategory: null, local: false },
    semantics: { component: loinc?.component ?? titled, property: loinc?.property ?? null, time: "Pt", system: loinc?.systemAxis ?? loincSystem, scale, method: null },
    result: { dataType: scale === "Qn" ? "QUANTITY" : "CODED", unitCode: null, unitDisplay: null, altUnits: [], precision: scale === "Qn" ? 2 : null, valueSet: scale === "Qn" ? null : "VS_POS_NEG" },
    specimenKey: LOINC_SYSTEM_TO_SPECIMEN[loincSystem] ?? null,
    synonyms: [...new Set([analyteText, ...(abbr ? [abbr] : [])])],
    mappings: [
      ...(loinc ? [{ system: "LOINC" as const, code: loinc.code, display: loinc.display, status: "PROPOSED" as const, isPrimary: true, context: "RESULT" as const, source: "SUGGESTED" as const, confidence: loinc.confidence, evidence: loinc.reasons.join("; ") }] : []),
      ...(cdisc ? [{ system: "CDISC_LBTESTCD" as const, code: cdisc.code, display: cdisc.display, status: "PROPOSED" as const, isPrimary: false, context: "SUBMISSION" as const, source: "SUGGESTED" as const, confidence: cdisc.confidence, evidence: cdisc.reasons.join("; ") }] : []),
    ],
    components: [],
    calc: null,
    changeSummary: "New Test Code drafted from an agent request",
  };
}

// ---------------------------------------------------------------------------
// New version of a published code (copy of the head version, as DRAFT)
// ---------------------------------------------------------------------------
export async function createNewVersion(code: string, user: User, summary: string) {
  const [head] = await q(`SELECT v.test_code_version_id, v.version_number, v.test_code_id FROM test_code_version v JOIN test_code t USING (test_code_id)
    WHERE t.canonical_code=$1 AND v.lifecycle_status='PUBLISHED' ORDER BY string_to_array(v.version_number,'.')::int[] DESC LIMIT 1`, [code]);
  if (!head) throw new DraftError(`${code} has no published version to change`);
  const open = await q(`SELECT version_number FROM test_code_version WHERE test_code_id=$1 AND lifecycle_status IN ('DRAFT','CHANGES_REQUESTED','IN_SME_REVIEW','IN_QA_REVIEW')`, [head.test_code_id]);
  if (open.length) throw new DraftError(`${code} already has version ${open[0].version_number} in progress - continue that one instead.`);
  const input = await readDraftInput(head.test_code_version_id);
  const [maj, min] = head.version_number.split(".").map(Number);
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const v = await c.query(`INSERT INTO test_code_version (test_code_id, version_number, lifecycle_status, availability_status, previous_version_id, change_type, change_summary, created_by)
      VALUES ($1,$2,'DRAFT','INACTIVE',$3,'NON_MATERIAL',$4,$5) RETURNING test_code_version_id`,
      [head.test_code_id, `${maj}.${min + 1}`, head.test_code_version_id, summary || "Change to published version", user.id]);
    const vid = v.rows[0].test_code_version_id;
    await writeChildren(c, vid, { ...input, mappings: input.mappings.map((m) => ({ ...m, source: "CARRIED_OVER" as const })) }, user);
    await audit(c, vid, "CREATE_NEW_VERSION", user.id, { old: `v${head.version_number}`, new: `v${maj}.${min + 1} (draft)` });
    await c.query("COMMIT");
    return vid as string;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

// ---------------------------------------------------------------------------
// Update / discard
// ---------------------------------------------------------------------------
export async function updateDraft(versionId: string, input: DraftInputT, user: User) {
  const parsed = DraftInput.parse(input);
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const [v] = (await c.query(`SELECT v.*, t.canonical_code, (SELECT count(*)::int FROM test_code_version x WHERE x.test_code_id = v.test_code_id AND x.lifecycle_status IN ('PUBLISHED','SUPERSEDED','RETIRED')) AS n_pub
      FROM test_code_version v JOIN test_code t USING (test_code_id) WHERE v.test_code_version_id=$1 FOR UPDATE`, [versionId])).rows;
    if (!v) throw new DraftError("Version not found");
    if (!EDITABLE.includes(v.lifecycle_status)) throw new DraftError(`Version is ${v.lifecycle_status.toLowerCase().replaceAll("_", " ")} and cannot be edited`);
    if (user.role !== "REQUESTER") throw new DraftError("Only the requester / catalog admin edits drafts. Reviewers request changes instead.");
    const id = parsed.identity;
    if (v.n_pub > 0) {
      // A-21: canonical code and name are frozen after first publication
      if (id.code !== v.canonical_code) throw new DraftError("The canonical code cannot change after first publication");
      await c.query(`UPDATE test_code SET short_name=$2, description=$3, orderability=$4, subcategory=$5 WHERE test_code_id=$1`,
        [v.test_code_id, id.short, id.description ?? null, id.orderability, id.subcategory ?? null]);
    } else {
      if (id.code !== v.canonical_code && (await c.query(`SELECT 1 FROM test_code WHERE canonical_code=$1`, [id.code])).rowCount) throw new DraftError(`Code ${id.code} already exists`);
      await c.query(`UPDATE test_code SET canonical_code=$2, canonical_name=$3, short_name=$4, description=$5, test_type=$6, orderability=$7, reportability=$8, clinical_domain=$9,
          subcategory=$10, global_or_local=$11 WHERE test_code_id=$1`,
        [v.test_code_id, id.code, id.name, id.short, id.description ?? null, id.testType, id.orderability, id.orderability !== "ORDERABLE", id.domain, id.subcategory ?? null, id.local ? "LOCAL" : "GLOBAL"]);
    }
    await c.query(`UPDATE test_code_version SET change_summary=$2 WHERE test_code_version_id=$1`, [versionId, parsed.changeSummary ?? v.change_summary]);
    await writeChildren(c, versionId, parsed, user);
    await audit(c, versionId, "UPDATE_DRAFT", user.id, { new: "Draft saved" });
    await refreshSearch(c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Discarded drafts are kept as WITHDRAWN (audit trail intact); their code stays reserved (codes are never reused). */
export async function discardDraft(versionId: string, user: User, reason: string) {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const [v] = (await c.query(`SELECT * FROM test_code_version WHERE test_code_version_id=$1 FOR UPDATE`, [versionId])).rows;
    if (!v) throw new DraftError("Version not found");
    if (!EDITABLE.includes(v.lifecycle_status)) throw new DraftError("Only drafts can be withdrawn");
    if (user.role !== "REQUESTER") throw new DraftError("Only the requester / catalog admin can withdraw a draft");
    await c.query(`UPDATE test_code_version SET lifecycle_status='WITHDRAWN', availability_status='INACTIVE' WHERE test_code_version_id=$1`, [versionId]);
    await audit(c, versionId, "WITHDRAW_DRAFT", user.id, { field: "lifecycle_status", old: v.lifecycle_status, new: "WITHDRAWN", reason: reason || null });
    await refreshSearch(c);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
