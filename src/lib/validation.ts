// Tool: validate_test_code - deterministic validation (spec TCM-P06). No LLM.
import { q } from "./db";
import { getSettings } from "./settings";
import { isKnownUcum } from "./standards";

export type CheckStatus = "PASS" | "WARNING" | "BLOCKER";
export type Check = { group: string; check: string; status: CheckStatus; detail: string };
export type ValidationReport = { versionId: string; code: string; version: string; overall: CheckStatus; checks: Check[] };

/** mode "draft": guidance while editing. mode "publish": the gate used at submit and QA approval. */
export async function validateVersion(versionId: string, mode: "draft" | "publish" = "draft"): Promise<ValidationReport> {
  const settings = await getSettings();
  const MAX_PANEL_DEPTH = settings.max_panel_depth;
  const [v] = await q(`SELECT v.*, t.canonical_code, t.canonical_name, t.short_name, t.test_type, t.orderability
    FROM test_code_version v JOIN test_code t USING (test_code_id) WHERE v.test_code_version_id = $1`, [versionId]);
  if (!v) throw new Error("version not found");
  const checks: Check[] = [];
  const add = (group: string, check: string, status: CheckStatus, detail: string) => checks.push({ group, check, status, detail });

  const [sem] = await q(`SELECT * FROM observation_semantic WHERE test_code_version_id=$1`, [versionId]);
  const rd = await q(`SELECT * FROM test_result_definition WHERE test_code_version_id=$1`, [versionId]);
  const maps = await q(`SELECT * FROM standard_mapping WHERE test_code_version_id=$1`, [versionId]);
  const specs = await q(`SELECT sr.*, (SELECT count(*)::int FROM specimen_stability_rule s WHERE s.specimen_requirement_id = sr.specimen_requirement_id) AS n_stab
    FROM specimen_requirement sr WHERE test_code_version_id=$1`, [versionId]);

  // ---------------- Completeness ----------------
  const missing = ["canonical_code", "canonical_name", "short_name"].filter((f) => !v[f]);
  if (!/^[A-Z0-9][A-Z0-9_]{2,39}$/.test(v.canonical_code)) add("Completeness", "Canonical code format", "BLOCKER", "Use 3-40 upper-case letters, digits or _");
  add("Completeness", "Required identity fields", missing.length ? "BLOCKER" : "PASS", missing.length ? `Missing: ${missing.join(", ")}` : "Code, name and short name present");
  add("Completeness", "Observation semantics", sem?.component_display && sem?.system_code && sem?.scale_code ? "PASS" : "BLOCKER",
    sem ? `${sem.component_display} | ${sem.system_code} | ${sem.scale_code}` : "No observation semantics defined");

  if (v.test_type !== "PANEL") {
    if (!rd.length) add("Completeness", "Result definition", "BLOCKER", "No result definition");
    else {
      add("Completeness", "Result definition", "PASS", `${rd[0].result_data_type} / ${rd[0].result_scale}`);
      if (rd[0].result_data_type === "QUANTITY" && !rd[0].default_unit_code) add("Completeness", "Required units", "BLOCKER", "Quantitative result has no default unit");
      else if (rd[0].result_data_type === "QUANTITY") {
        const known = await isKnownUcum(rd[0].default_unit_code);
        add("Completeness", "Required units", known ? "PASS" : "WARNING", `Default unit ${rd[0].default_unit_display} (UCUM ${rd[0].default_unit_code})${known ? "" : " - not in the UCUM reference list, check the code"}`);
      }
      if (rd[0].result_data_type === "CODED" && !rd[0].coded_value_set_id) add("Completeness", "Coded value set", "BLOCKER", "Coded result without value set");
    }
  }

  // Specimen rule: analytes need their own; calculated tests inherit from inputs; panels at panel level
  if (v.test_type === "CALCULATED") {
    add("Completeness", "Specimen requirements", "PASS", specs.length ? "Own specimen defined" : "Exempt - calculated test inherits specimen from its inputs");
  } else if (!specs.length) {
    add("Completeness", "Specimen requirements", "BLOCKER", "No specimen requirement (mandatory for analytes and panels)");
  } else {
    add("Completeness", "Specimen requirements", "PASS", specs.map((s) => s.specimen_type_display).join(", "));
    const noStab = specs.filter((s) => s.n_stab === 0);
    add("Completeness", "Stability rule", noStab.length ? "BLOCKER" : "PASS", noStab.length ? "At least one stability rule is required" : `${specs.reduce((a, s) => a + s.n_stab, 0)} stability rule(s)`);
  }

  // ---------------- Standards ----------------
  const loincs = maps.filter((m) => m.standard_system === "LOINC" && m.mapping_status !== "REJECTED" && m.mapping_status !== "DEPRECATED");
  const primary = loincs.find((m) => m.is_primary);
  const exemption = maps.find((m) => m.exemption_reason);
  if (!primary) {
    const isOrderableAnalyte = settings.require_loinc_for_orderable_analyte && v.test_type !== "PANEL" && v.orderability !== "RESULT_ONLY";
    add("Standards", "LOINC mapping", exemption ? "WARNING" : isOrderableAnalyte ? "BLOCKER" : "WARNING",
      exemption ? `Exemption: ${exemption.exemption_reason}` : `No LOINC mapping${isOrderableAnalyte ? " - required for orderable analytes" : ""} and no documented exemption`);
  } else {
    add("Standards", "LOINC mapping", ["APPROVED", "VALIDATED"].includes(primary.mapping_status) ? "PASS" : "WARNING",
      `${primary.code} ${primary.display} (${primary.mapping_status.toLowerCase()}, LOINC ${primary.standard_version ?? "?"})`);
  }
  const proposed = maps.filter((m) => m.mapping_status === "PROPOSED");
  if (proposed.length) add("Standards", "Suggested mappings accepted", mode === "publish" ? "BLOCKER" : "WARNING",
    `${proposed.map((m) => `${m.standard_system} ${m.code}`).join(", ")} still only proposed - accept or remove (A-23)`);
  const distinct = [...new Set(loincs.map((m) => m.code))];
  if (distinct.length > 1) add("Standards", "Conflicting LOINC mappings", "BLOCKER", `Multiple RESULT LOINC codes: ${distinct.join(", ")} - verify component/system agree with the Test Code semantics`);
  const cdisc = maps.find((m) => m.standard_system === "CDISC_LBTESTCD");
  if (v.test_type !== "PANEL") add("Standards", "CDISC LBTESTCD", cdisc ? (["APPROVED", "VALIDATED"].includes(cdisc.mapping_status) ? "PASS" : "WARNING") : "WARNING", cdisc ? `${cdisc.code} (${cdisc.mapping_status.toLowerCase()})` : "No CDISC SDTM LB mapping (needed for study submissions)");

  // ---------------- Catalog integrity ----------------
  if (sem) {
    const dup = await q(`SELECT sd.canonical_code FROM search_document sd JOIN observation_semantic os ON os.test_code_version_id = sd.test_code_version_id
      WHERE sd.is_current AND sd.availability_status='ACTIVE' AND sd.test_code_id <> $1 AND os.component_display = $2 AND os.system_code = $3
        AND os.scale_code = $4 AND coalesce(os.method_display,'') = coalesce($5,'')`,
      [v.test_code_id, sem.component_display, sem.system_code, sem.scale_code, sem.method_display]);
    add("Catalog integrity", "Potential duplicate", dup.length ? "WARNING" : "PASS", dup.length ? `Same semantics as active ${dup.map((d) => d.canonical_code).join(", ")}` : "No active code with identical semantics");
  }
  const conflicts = await q(`SELECT t.term_text, sd.canonical_code FROM test_code_term t
      JOIN test_code_term o ON o.normalized_term = t.normalized_term AND o.test_code_version_id <> t.test_code_version_id
      JOIN search_document sd ON sd.test_code_version_id = o.test_code_version_id AND sd.is_current
      JOIN observation_semantic os1 ON os1.test_code_version_id = t.test_code_version_id
      JOIN observation_semantic os2 ON os2.test_code_version_id = o.test_code_version_id
    WHERE t.test_code_version_id = $1 AND os1.component_display <> os2.component_display AND t.term_type <> 'CANONICAL' LIMIT 5`, [versionId]);
  add("Catalog integrity", "Conflicting synonyms", conflicts.length ? "WARNING" : "PASS",
    conflicts.length ? conflicts.map((c) => `"${c.term_text}" also on ${c.canonical_code}`).join("; ") : "No synonym used by a different analyte");

  // ---------------- Panel ----------------
  if (v.test_type === "PANEL") {
    const comps = await q(`SELECT pc.*, cv.lifecycle_status, cv.availability_status, t.canonical_code, t.test_type
      FROM panel_component pc JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id JOIN test_code t ON t.test_code_id = cv.test_code_id
      WHERE pc.panel_test_code_version_id = $1`, [versionId]);
    add("Panel", "At least one component", comps.length ? "PASS" : "BLOCKER", `${comps.length} component(s)`);
    add("Panel", "No self-reference", comps.some((c) => c.component_test_code_version_id === versionId) ? "BLOCKER" : "PASS", "Panel does not contain itself");
    const inactive = comps.filter((c) => c.lifecycle_status !== "PUBLISHED" || c.availability_status !== "ACTIVE");
    add("Panel", "Valid active component versions", inactive.length ? "BLOCKER" : "PASS",
      inactive.length ? `Not active: ${inactive.map((c) => `${c.canonical_code} (${c.lifecycle_status.toLowerCase()})`).join(", ")}` : "All components published and active");
    const depth = await panelDepth(versionId, new Set());
    add("Panel", "Nesting depth / cycles", depth === -1 ? "BLOCKER" : depth > MAX_PANEL_DEPTH ? "BLOCKER" : "PASS", depth === -1 ? "Circular reference detected" : `Depth ${depth} (max ${MAX_PANEL_DEPTH})`);
  }

  // ---------------- Calculated ----------------
  if (v.test_type === "CALCULATED") {
    const [calc] = await q(`SELECT * FROM calculation_definition WHERE test_code_version_id=$1`, [versionId]);
    if (!calc) add("Calculated test", "Formula", "BLOCKER", "Calculated test has no formula");
    else {
      add("Calculated test", "Deterministic, versioned formula", "PASS", `${calc.formula_name} (formula v${calc.formula_version})`);
      add("Calculated test", "Output unit", calc.output_unit_code ? "PASS" : "BLOCKER", calc.output_unit_code ?? "Missing output unit");
      const inputs = await q(`SELECT ci.*, cv.lifecycle_status, cv.availability_status, t.canonical_code FROM calculation_input ci
        LEFT JOIN test_code_version cv ON cv.test_code_version_id = ci.input_test_code_version_id LEFT JOIN test_code t ON t.test_code_id = cv.test_code_id
        WHERE ci.calculation_id = $1 ORDER BY sequence`, [calc.calculation_id]);
      const bad = inputs.filter((i) => i.input_test_code_version_id && (i.lifecycle_status !== "PUBLISHED" || i.availability_status !== "ACTIVE"));
      add("Calculated test", "Valid inputs", bad.length ? "BLOCKER" : "PASS",
        inputs.map((i) => (i.canonical_code ? `${i.input_role}=${i.canonical_code}` : `${i.input_role} (demographic/constant)`)).join(", "));
      add("Calculated test", "Missing-input behavior", calc.missing_input_behavior ? "PASS" : "WARNING", calc.missing_input_behavior ?? "Not defined");
    }
  }

  // ---------------- Lifecycle ----------------
  if (["PUBLISHED", "SUPERSEDED", "RETIRED"].includes(v.lifecycle_status)) {
    add("Lifecycle", "Effective dating", v.effective_from ? "PASS" : "BLOCKER", v.effective_from ? `Effective from ${String(v.effective_from).slice(0, 10)}` : "Published without effective date");
    const ap = await q(`SELECT approval_role FROM approval WHERE test_code_version_id=$1 AND action IN ('APPROVED','BYPASSED')`, [versionId]);
    add("Lifecycle", "QA approval recorded", ap.some((a) => a.approval_role === "QA") ? "PASS" : "BLOCKER", ap.length ? ap.map((a) => a.approval_role).join(" + ") : "No approval record");
  }
  if (v.availability_status !== "ACTIVE" && ["PUBLISHED", "RETIRED"].includes(v.lifecycle_status)) add("Lifecycle", "Available for new use", "WARNING", `Availability: ${v.availability_status.replaceAll("_", " ").toLowerCase()}`);

  const overall: CheckStatus = checks.some((c) => c.status === "BLOCKER") ? "BLOCKER" : checks.some((c) => c.status === "WARNING") ? "WARNING" : "PASS";
  return { versionId, code: v.canonical_code, version: v.version_number, overall, checks };
}

async function panelDepth(versionId: string, path: Set<string>): Promise<number> {
  if (path.has(versionId)) return -1;
  const kids = await q<{ id: string }>(`SELECT component_test_code_version_id id FROM panel_component WHERE panel_test_code_version_id=$1`, [versionId]);
  if (!kids.length) return 0;
  const next = new Set(path).add(versionId);
  let max = 0;
  for (const k of kids) {
    const d = await panelDepth(k.id, next);
    if (d === -1) return -1;
    max = Math.max(max, d);
  }
  return max + 1;
}
