// Seeds the SYNTHETIC Test Code Master catalog. Deterministic: same input -> same data.
// Usage: npm run db:seed  (expects an empty, migrated database; use `npm run db:setup` to reset + seed)
import "dotenv/config";
import type { PoolClient } from "pg";
import { pool } from "../src/lib/db";
import { CATALOG, type TestDef, type VersionSpec, type CalcSpec } from "../src/data/catalog";
import { SPECIMENS } from "../src/data/specimens";
import { normalizeText } from "../src/lib/normalize";
import { rebuildSearchProjection } from "../src/lib/projection";

const MISSPELLINGS = new Set(["glucoze"]);
const CDISC_VERSION = "SDTM CT 2025-09-26 (reference; verify)";
const LOINC_VERSION = "2.81";

const SME = { id: "u.sme.patel", name: "Dr. A. Patel (Scientific SME, synthetic)" };
const QA = { id: "u.qa.morgan", name: "J. Morgan (QA Approver, synthetic)" };
const AUTHOR = "u.catalog.admin";

function termType(t: string, def: TestDef): string {
  if (MISSPELLINGS.has(t.toLowerCase())) return "COMMON_MISSPELLING";
  if (/^[A-Z0-9+\-/%]{2,8}$/.test(t.replace(/\s/g, "")) && t.length <= 8) return "ABBREVIATION";
  if (/(legacy|old)/i.test(t)) return "LEGACY";
  if (/(test|level|marker|sugar|kidney|thyroid|pregnancy|bad|good)/i.test(t) && !t.includes(def.comp)) return "CONSUMER";
  return "SYNONYM";
}

function versionsOf(def: TestDef): VersionSpec[] {
  return def.versions ?? [{ v: "1.0", status: "PUBLISHED", from: "2024-01-01", change: "NEW", summary: "Initial publication." }];
}

function availabilityFor(def: TestDef, v: VersionSpec): string {
  if (v.availability) return v.availability;
  if (v.status === "PUBLISHED") return def.availability ?? "ACTIVE";
  if (v.status === "RETIRED") return "NOT_AVAILABLE_FOR_NEW_USE";
  return "INACTIVE";
}

async function insertReturning(c: PoolClient, sql: string, params: unknown[]): Promise<string> {
  const r = await c.query(sql + " RETURNING *", params);
  return Object.values(r.rows[0])[0] as string;
}

async function main() {
  const c = await pool.connect();
  const headVersion = new Map<string, string>(); // code -> head version id
  const versionsByCode = new Map<string, { id: string; spec: VersionSpec }[]>();
  const stats = { codes: 0, versions: 0, terms: 0, mappings: 0, specimens: 0, panels: 0, calcs: 0, usage: 0 };

  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL tcm.seeding = 'on'"); // allow loading historical (published) versions

    // ---------- pass 1: codes, versions and version-scoped children ----------
    for (const def of CATALOG) {
      const tcId = await insertReturning(c,
        `INSERT INTO test_code (canonical_code, canonical_name, short_name, description, test_type, orderability, reportability,
          clinical_domain, subcategory, global_or_local, owning_domain, is_synthetic, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12)`,
        [def.code, def.name, def.short, def.desc ?? null, def.type, def.order, def.order !== "ORDERABLE",
         def.domain, def.sub ?? null, def.local ? "LOCAL" : "GLOBAL", def.domain, AUTHOR]);
      stats.codes++;

      const vs = versionsOf(def);
      const created: { id: string; spec: VersionSpec }[] = [];
      let prevId: string | null = null;
      const accumulatedExtra: string[] = [];

      for (const v of vs) {
        const published = ["PUBLISHED", "SUPERSEDED", "RETIRED"].includes(v.status);
        const vId = await insertReturning(c,
          `INSERT INTO test_code_version (test_code_id, version_number, lifecycle_status, availability_status, effective_from, effective_to,
            publication_date, retirement_date, previous_version_id, change_type, change_reason_code, change_summary, source_request_id,
            created_by, approved_by, approved_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [tcId, v.v, v.status, availabilityFor(def, v), v.from ?? null, v.to ?? null,
           published && v.from ? `${v.from}T09:00:00Z` : null,
           v.status === "RETIRED" && v.to ? `${v.to}T09:00:00Z` : null,
           prevId, v.change ?? "NEW", v.change === "RETIREMENT" ? "SUPERSEDED_BY_NEW_STANDARD" : null, v.summary ?? null,
           `REQ-SYN-${def.code}-${v.v}`, AUTHOR, published ? QA.id : null, published && v.from ? `${v.from}T08:00:00Z` : null]);
        stats.versions++;
        created.push({ id: vId, spec: v });

        // terms
        accumulatedExtra.push(...(v.extraSyn ?? []));
        const terms: [string, string, boolean][] = [
          [def.name, "CANONICAL", true],
          [def.short, "SHORT", false],
          ...def.syn.map((s) => [s, termType(s, def), false] as [string, string, boolean]),
          ...accumulatedExtra.map((s) => [s, termType(s, def), false] as [string, string, boolean]),
        ];
        const seen = new Set<string>();
        for (const [text, type, pref] of terms) {
          const n = normalizeText(text);
          if (seen.has(n)) continue;
          seen.add(n);
          await c.query(
            `INSERT INTO test_code_term (test_code_version_id, term_text, term_type, source_system, normalized_term, is_preferred, valid_from)
             VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [vId, text, type, type === "CANONICAL" ? "TCM" : "MANUAL", n, pref, v.from ?? null]);
          stats.terms++;
        }

        // observation semantics
        await c.query(
          `INSERT INTO observation_semantic (test_code_version_id, component_display, property_code, property_display, time_aspect_code,
            time_aspect_display, system_code, system_display, scale_code, scale_display, method_display)
           VALUES ($1,$2,$3,$3,$4,$5,$6,$6,$7,$8,$9)`,
          [vId, def.comp, def.prop ?? null, def.time ?? "Pt", def.time === "24H" ? "24 hour" : "Point in time",
           def.sys, def.scale, { Qn: "Quantitative", Ord: "Ordinal", Nom: "Nominal", Nar: "Narrative" }[def.scale],
           v.method ?? def.method ?? null]);

        // standards
        const ctx = def.type === "PANEL" ? "ORDER" : "RESULT";
        const loinc = v.loinc ?? def.loinc;
        if (loinc) {
          await c.query(
            `INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, standard_version, mapping_relationship,
              mapping_context, mapping_status, is_primary, effective_from, mapped_by, validated_by, confidence_score, evidence_reference)
             VALUES ($1,'LOINC','http://loinc.org',$2,$3,$4,'EXACT',$5,$6,true,$7,$8,$9,$10,$11)`,
            [vId, loinc[0], loinc[1], LOINC_VERSION, ctx, def.loincStatus ?? (v.status === "DRAFT" ? "PROPOSED" : "APPROVED"),
             v.from ?? null, def.loincStatus === "PROPOSED" ? "agent.test-code-orchestrator" : AUTHOR,
             def.loincStatus === "PROPOSED" ? null : SME.id, def.loincStatus === "PROPOSED" ? 0.82 : 1.0,
             def.loincVerified ? "Checked against public loinc.org / lab test menu on 2026-12-04" : "From domain knowledge - TO_VERIFY against LOINC release"]);
          stats.mappings++;
          await c.query(
            `INSERT INTO data_provenance (test_code_version_id, attribute_path, source_type, source_system, source_record_id, source_version,
              retrieved_at, validation_status, evidence_uri)
             VALUES ($1,'standard_mapping.LOINC','LOINC','loinc.org',$2,$3,'2026-12-04T00:00:00Z',$4,$5)`,
            [vId, loinc[0], LOINC_VERSION, def.loincVerified ? "VERIFIED_PUBLIC" : "TO_VERIFY", `https://loinc.org/${loinc[0]}`]);
        }
        if (def.cdisc) {
          for (const [sys, code, disp] of [["CDISC_LBTESTCD", def.cdisc[0], def.cdisc[1]], ["CDISC_LBTEST", def.cdisc[1], def.cdisc[1]]]) {
            await c.query(
              `INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, standard_version,
                mapping_context, mapping_status, effective_from, mapped_by, validated_by, confidence_score, evidence_reference)
               VALUES ($1,$2,'https://evs.nci.nih.gov/ftp1/CDISC/SDTM/',$3,$4,$5,'SUBMISSION',$6,$7,$8,$9,0.95,'NCI EVS CDISC CT - TO_VERIFY')`,
              [vId, sys, code, disp, CDISC_VERSION, v.status === "DRAFT" ? "PROPOSED" : "APPROVED", v.from ?? null, AUTHOR, v.status === "DRAFT" ? null : SME.id]);
            stats.mappings++;
          }
        }
        if (def.cpt) {
          await c.query(
            `INSERT INTO standard_mapping (test_code_version_id, standard_system, code, display, mapping_context, mapping_status, mapped_by)
             VALUES ($1,'CPT',$2,$3,'BILLING','APPROVED',$4)`, [vId, def.cpt, `CPT ${def.cpt}`, AUTHOR]);
          stats.mappings++;
        }
        if (def.wrongMapping) {
          await c.query(
            `INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, standard_version, mapping_relationship,
              mapping_context, mapping_status, is_primary, mapped_by, validated_by, confidence_score, evidence_reference)
             VALUES ($1,$2,'http://loinc.org',$3,$4,$5,'EXACT','RESULT',$6,false,'legacy.import',$7,0.40,$8)`,
            [vId, def.wrongMapping.system, def.wrongMapping.code, def.wrongMapping.display, LOINC_VERSION, def.wrongMapping.status, SME.id, def.wrongMapping.note]);
          stats.mappings++;
        }

        // result definition + units (panels have no own result)
        if (def.type !== "PANEL") {
          const unit = v.unit !== undefined ? v.unit : def.unit;
          const rdId = await insertReturning(c,
            `INSERT INTO test_result_definition (test_code_version_id, result_data_type, result_scale, default_unit_code, default_unit_display,
              decimal_precision, coded_value_set_id, interpretation_value_set, result_required)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true)`,
            [vId, def.result ?? "QUANTITY", { Qn: "Quantitative", Ord: "Ordinal", Nom: "Nominal", Nar: "Narrative" }[def.scale],
             unit?.[0] ?? null, unit?.[1] ?? null, def.precision ?? null, def.valueSet ?? null,
             def.scale === "Qn" ? "HL7_OBSERVATION_INTERPRETATION" : null]);
          if (unit) {
            const units = [unit, ...(def.altUnits ?? [])];
            for (let i = 0; i < units.length; i++) {
              await c.query(
                `INSERT INTO permitted_unit (result_definition_id, unit_code, unit_display, is_default, valid_from) VALUES ($1,$2,$3,$4,$5)`,
                [rdId, units[i][0], units[i][1], i === 0, v.from ?? null]);
            }
            await c.query(
              `INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, mapping_context, mapping_status, mapped_by)
               VALUES ($1,'UCUM','http://unitsofmeasure.org',$2,$3,'RESULT','APPROVED',$4)`, [vId, unit[0], unit[1], AUTHOR]);
            stats.mappings++;
          }
        }

        // specimen requirement (calculated tests inherit specimen from inputs -> none of their own)
        const spec = def.spec ? SPECIMENS[def.spec] : null;
        if (spec) {
          const srId = await insertReturning(c,
            `INSERT INTO specimen_requirement (test_code_version_id, specimen_type_code, specimen_type_display, loinc_system_code, container_type_code,
              container_additive_code, minimum_volume, preferred_volume, volume_unit, dead_volume, collection_instruction, patient_preparation,
              processing_instruction, collection_to_processing_limit, shipping_temperature, primary_specimen_flag, rejection_criteria, effective_from)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,0.1,$10,$11,$12,$13,$14,true,$15,$16)`,
            [vId, spec.specimen_type_code, spec.specimen_type_display, spec.loinc_system_code, spec.container_type_code,
             spec.container_additive_code ?? null, spec.minimum_volume, spec.preferred_volume, spec.volume_unit, spec.collection_instruction,
             spec.patient_preparation ?? null, spec.processing_instruction ?? null, spec.collection_to_processing_limit ?? null,
             spec.shipping_temperature, spec.rejection_criteria, v.from ?? null]);
          stats.specimens++;
          for (const st of spec.stability) {
            await c.query(
              `INSERT INTO specimen_stability_rule (specimen_requirement_id, temperature_category, minimum_temperature, maximum_temperature,
                temperature_unit, maximum_duration, duration_start_event, freeze_thaw_limit, evidence_reference, effective_from)
               VALUES ($1,$2,$3,$4,'Cel',$5,'COLLECTION',$6,'SYNTHETIC - not validated',$7)`,
              [srId, st.temperature_category, st.min, st.max, st.duration, st.freezeThaw ?? null, v.from ?? null]);
          }
          if (spec.snomed_specimen) {
            await c.query(
              `INSERT INTO standard_mapping (test_code_version_id, standard_system, standard_uri, code, display, mapping_context, mapping_status, mapped_by, evidence_reference)
               VALUES ($1,'SNOMED_CT','http://snomed.info/sct',$2,$3,'SPECIMEN','APPROVED',$4,'SNOMED CT US Edition - TO_VERIFY')`,
              [vId, spec.snomed_specimen[0], spec.snomed_specimen[1], AUTHOR]);
            stats.mappings++;
          }
          await c.query(
            `INSERT INTO data_provenance (test_code_version_id, attribute_path, source_type, transformation_rule, validation_status)
             VALUES ($1,'specimen_requirement','SYNTHETIC','Template ${spec.key}','SYNTHETIC_NOT_VALIDATED')`, [vId]);
        }

        // governance trail for anything that went through approval
        if (published) {
          for (const [role, u, meaning] of [["SCIENTIFIC_SME", SME, "Scientific review approved"], ["QA", QA, "Approved for publication"]] as const) {
            await c.query(
              `INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning, signed_at)
               VALUES ($1,$2,$3,$4,'APPROVED','Synthetic approval record',$5,$6)`,
              [vId, role, u.id, u.name, meaning, v.from ? `${v.from}T08:00:00Z` : new Date().toISOString()]);
          }
        }
        await c.query(
          `INSERT INTO audit_event (test_code_version_id, entity_name, action, new_value, reason_code, user_id, timestamp_utc, correlation_id)
           VALUES ($1,'TEST_CODE_VERSION','CREATE',$2,'SEED',$3,$4,$5)`,
          [vId, `${def.code} v${v.v} (${v.status})`, AUTHOR, v.from ? `${v.from}T07:00:00Z` : new Date().toISOString(), `seed-${def.code}`]);
        if (published) {
          await c.query(
            `INSERT INTO audit_event (test_code_version_id, entity_name, action, field_name, old_value, new_value, user_id, timestamp_utc, correlation_id)
             VALUES ($1,'TEST_CODE_VERSION','PUBLISH','lifecycle_status','APPROVED','PUBLISHED',$2,$3,$4)`,
            [vId, QA.id, `${v.from}T09:00:00Z`, `seed-${def.code}`]);
        }
        prevId = vId;
      }

      // superseded_by links
      for (let i = 0; i < created.length - 1; i++) {
        await c.query(`UPDATE test_code_version SET superseded_by_version_id=$1 WHERE test_code_version_id=$2`, [created[i + 1].id, created[i].id]);
      }
      const head = [...created].reverse().find((x) => x.spec.status === "PUBLISHED") ?? created[created.length - 1];
      headVersion.set(def.code, head.id);
      versionsByCode.set(def.code, created);

      // local codes + usage on head
      for (const [sys, code, name] of def.localCodes ?? []) {
        await c.query(
          `INSERT INTO local_code_mapping (test_code_version_id, source_system, local_code, local_name, mapping_type, effective_from)
           VALUES ($1,$2,$3,$4,'EQUIVALENT','2024-01-01')`, [head.id, sys, code, name]);
      }
      for (const [type, id, name] of def.usage ?? []) {
        await c.query(
          `INSERT INTO test_code_usage (test_code_version_id, usage_type, consumer_id, consumer_name, effective_from) VALUES ($1,$2,$3,$4,'2025-01-01')`,
          [head.id, type, id, name]);
        stats.usage++;
      }
    }

    // ---------- pass 2: panel components + calculations (need all versions to exist) ----------
    for (const def of CATALOG) {
      for (const { id: vId, spec: v } of versionsByCode.get(def.code)!) {
        if (def.components) {
          let seq = 1;
          for (const comp of def.components) {
            const compId = headVersion.get(comp);
            if (!compId) throw new Error(`Unknown panel component ${comp} in ${def.code}`);
            await c.query(
              `INSERT INTO panel_component (panel_test_code_version_id, component_test_code_version_id, sequence_number, required_flag,
                cardinality_min, cardinality_max, component_role, expansion_behavior, shared_specimen_group, effective_from)
               VALUES ($1,$2,$3,true,1,1,$4,'EXPAND',$5,$6)`,
              [vId, compId, seq++, CATALOG.find((d) => d.code === comp)?.type === "PANEL" ? "SUB_PANEL" : "MEMBER", def.spec ?? null, v.from ?? null]);
            stats.panels++;
          }
        }
        if (def.calc) {
          const calc: CalcSpec = { ...def.calc, ...(v.calc ?? {}) } as CalcSpec;
          const calcId = await insertReturning(c,
            `INSERT INTO calculation_definition (test_code_version_id, formula_name, formula_expression, formula_version, output_unit_code,
              rounding_rule, valid_population_rule, missing_input_behavior, effective_from, effective_to, validation_reference)
             VALUES ($1,$2,$3,$4,$5,$6,$7,'NO_RESULT',$8,$9,'SYNTHETIC - formula reference only')`,
            [vId, calc.name, calc.expr, calc.formulaVersion, def.unit?.[0] ?? null, calc.rounding ?? null, calc.population ?? null, v.from ?? null, v.to ?? null]);
          let seq = 1;
          for (const inp of calc.inputs) {
            await c.query(
              `INSERT INTO calculation_input (calculation_id, input_test_code_version_id, input_role, required_flag, unit_required, sequence)
               VALUES ($1,$2,$3,true,$4,$5)`, [calcId, inp.code ? headVersion.get(inp.code) ?? null : null, inp.role, inp.unit ?? null, seq++]);
          }
          stats.calcs++;
        }
      }
    }

    for (const def of CATALOG.filter((d) => d.replacedBy)) {
      await c.query(
        `UPDATE test_code SET replaced_by_test_code_id = (SELECT test_code_id FROM test_code WHERE canonical_code=$1) WHERE canonical_code=$2`,
        [def.replacedBy, def.code]);
    }

    const docs = await rebuildSearchProjection(c);
    await c.query("COMMIT");
    console.log("Seed complete:", { ...stats, searchDocuments: docs });
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
