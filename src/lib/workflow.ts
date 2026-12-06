// Review / approval / publication state machine (spec TCM-P07..P09).
//
//  DRAFT ──submit──► IN_SME_REVIEW ──SME approve──► IN_QA_REVIEW ──QA approve──► PUBLISHED
//    ▲      │  (SME bypass when rules allow)  ─────────────►┘                     │
//    │      ▼                                                                      ▼
//  CHANGES_REQUESTED ◄── SME / QA request changes                   previous PUBLISHED -> SUPERSEDED
//  PUBLISHED ──retire (QA)──► RETIRED
import type { PoolClient } from "pg";
import { pool, q } from "./db";
import { DraftError } from "./drafts";
import { rebuildSearchProjection } from "./projection";
import { invalidateTermIndex } from "./search/termIndex";
import { getSettings } from "./settings";
import type { User } from "./users";
import { validateVersion } from "./validation";

export class WorkflowError extends DraftError {}

async function audit(c: PoolClient, vid: string, action: string, user: string, d: { field?: string; old?: string | null; new?: string | null; reason?: string | null } = {}) {
  await c.query(`INSERT INTO audit_event (test_code_version_id, entity_name, action, field_name, old_value, new_value, reason_code, user_id, correlation_id)
    VALUES ($1,'TEST_CODE_VERSION',$2,$3,$4,$5,$6,$7,$8)`, [vid, action, d.field ?? null, d.old ?? null, d.new ?? null, d.reason ?? null, user, `wf-${Date.now()}`]);
}

async function lockVersion(c: PoolClient, vid: string) {
  const [v] = (await c.query(`SELECT v.*, t.canonical_code FROM test_code_version v JOIN test_code t USING (test_code_id) WHERE v.test_code_version_id=$1 FOR UPDATE OF v`, [vid])).rows;
  if (!v) throw new WorkflowError("Version not found");
  return v;
}

// ---------------------------------------------------------------------------
// Material change detection (A-15): compares what the result MEANS with the previous version.
// ---------------------------------------------------------------------------
async function fingerprint(vid: string) {
  const [r] = await q(`SELECT os.component_display, os.property_code, os.time_aspect_code, os.system_code, os.scale_code, coalesce(os.method_display,'') method,
      rd.result_data_type, coalesce(rd.default_unit_code,'') unit,
      (SELECT string_agg(specimen_type_code, ',' ORDER BY specimen_type_code) FROM specimen_requirement WHERE test_code_version_id=$1) specimen,
      (SELECT formula_expression FROM calculation_definition WHERE test_code_version_id=$1) formula,
      (SELECT code FROM standard_mapping WHERE test_code_version_id=$1 AND standard_system='LOINC' AND is_primary LIMIT 1) loinc,
      (SELECT string_agg(cv.test_code_id::text, ',' ORDER BY pc.sequence_number) FROM panel_component pc JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id WHERE pc.panel_test_code_version_id=$1) components
    FROM observation_semantic os LEFT JOIN test_result_definition rd ON rd.test_code_version_id = os.test_code_version_id WHERE os.test_code_version_id=$1`, [vid]);
  return r ?? {};
}

const FP_LABEL: Record<string, string> = {
  component_display: "analyte", property_code: "property", time_aspect_code: "timing", system_code: "specimen system", scale_code: "result scale",
  method: "method", result_data_type: "result data type", unit: "default unit", specimen: "specimen type", formula: "formula", loinc: "primary LOINC", components: "panel components",
};

export async function materialChanges(vid: string, previousVid: string | null): Promise<string[]> {
  if (!previousVid) return [];
  const [a, b] = await Promise.all([fingerprint(previousVid), fingerprint(vid)]);
  return Object.keys(FP_LABEL).filter((k) => String(a[k] ?? "") !== String(b[k] ?? "")).map((k) => `${FP_LABEL[k]}: "${a[k] ?? "-"}" -> "${b[k] ?? "-"}"`);
}

// ---------------------------------------------------------------------------
// Submit for review
// ---------------------------------------------------------------------------
export async function submitForReview(vid: string, user: User) {
  if (user.role !== "REQUESTER") throw new WorkflowError("Only the requester / catalog admin submits drafts for review");
  const settings = await getSettings();
  const report = await validateVersion(vid, "publish");
  if (report.overall === "BLOCKER") throw new WorkflowError(`Resolve the blockers before submitting: ${report.checks.filter((x) => x.status === "BLOCKER").map((x) => x.check).join(", ")}`);

  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const v = await lockVersion(c, vid);
    if (!["DRAFT", "CHANGES_REQUESTED"].includes(v.lifecycle_status)) throw new WorkflowError(`Version is already ${v.lifecycle_status.toLowerCase().replaceAll("_", " ")}`);

    // material vs non-material is decided by the system, not the author (A-15) and drives numbering (A-16)
    const reasons = await materialChanges(vid, v.previous_version_id);
    let changeType = v.change_type;
    let versionNumber = v.version_number;
    if (v.previous_version_id) {
      changeType = reasons.length ? "MATERIAL" : "NON_MATERIAL";
      const [prev] = (await c.query(`SELECT version_number FROM test_code_version WHERE test_code_version_id=$1`, [v.previous_version_id])).rows;
      const [maj, min] = prev.version_number.split(".").map(Number);
      versionNumber = changeType === "MATERIAL" ? `${maj + 1}.0` : `${maj}.${min + 1}`;
    }
    const smeRequired = settings.sme_review_required && !(settings.sme_bypass_for_non_material && changeType === "NON_MATERIAL");
    const next = smeRequired ? "IN_SME_REVIEW" : "IN_QA_REVIEW";
    await c.query(`UPDATE test_code_version SET lifecycle_status=$2, change_type=$3, version_number=$4, sme_review_required=$5, submitted_at=now(), submitted_by=$6,
        material_change_reasons=$7 WHERE test_code_version_id=$1`,
      [vid, next, changeType, versionNumber, smeRequired, user.id, reasons]);
    await audit(c, vid, "SUBMIT_FOR_REVIEW", user.id, { field: "lifecycle_status", old: v.lifecycle_status, new: next, reason: changeType });
    if (!smeRequired) {
      await c.query(`INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning)
        VALUES ($1,'SCIENTIFIC_SME','system','Workflow rules','BYPASSED',$2,'Scientific review not required')`,
        [vid, settings.sme_review_required ? "Non-material change - SME review bypassed by configuration (A-14)" : "SME review disabled by configuration (A-14)"]);
    }
    await c.query("COMMIT");
    return { status: next, changeType, versionNumber, materialReasons: reasons };
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

// ---------------------------------------------------------------------------
// SME / QA decisions
// ---------------------------------------------------------------------------
export type Decision = { decision: "APPROVE" | "REQUEST_CHANGES"; comment?: string; effectiveFrom?: string; signatureMeaning?: string };

export async function review(vid: string, user: User, d: Decision) {
  const settings = await getSettings();
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const v = await lockVersion(c, vid);
    const stage = v.lifecycle_status;
    if (stage === "IN_SME_REVIEW" && user.role !== "SME") throw new WorkflowError("This version is waiting for the Scientific SME");
    if (stage === "IN_QA_REVIEW" && user.role !== "QA") throw new WorkflowError("This version is waiting for QA");
    if (!["IN_SME_REVIEW", "IN_QA_REVIEW"].includes(stage)) throw new WorkflowError("This version is not in review");
    if (!settings.allow_self_approval) {
      if (v.created_by === user.id || v.submitted_by === user.id) throw new WorkflowError("Segregation of duties: the author cannot review their own version (A-17)");
      if (stage === "IN_QA_REVIEW") {
        const sme = (await c.query(`SELECT 1 FROM approval WHERE test_code_version_id=$1 AND approval_role='SCIENTIFIC_SME' AND user_id=$2 AND action='APPROVED' AND signed_at > $3`, [vid, user.id, v.submitted_at])).rowCount;
        if (sme) throw new WorkflowError("Segregation of duties: SME and QA approvals must come from different people (A-17)");
      }
    }
    const role = stage === "IN_SME_REVIEW" ? "SCIENTIFIC_SME" : "QA";

    if (d.decision === "REQUEST_CHANGES") {
      if (!d.comment?.trim()) throw new WorkflowError("Say what needs to change");
      await c.query(`INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning) VALUES ($1,$2,$3,$4,'CHANGES_REQUESTED',$5,'Changes requested')`,
        [vid, role, user.id, user.name, d.comment]);
      await c.query(`UPDATE test_code_version SET lifecycle_status='CHANGES_REQUESTED' WHERE test_code_version_id=$1`, [vid]);
      await audit(c, vid, "REQUEST_CHANGES", user.id, { field: "lifecycle_status", old: stage, new: "CHANGES_REQUESTED", reason: d.comment });
      await c.query("COMMIT");
      return { status: "CHANGES_REQUESTED" };
    }

    if (stage === "IN_SME_REVIEW") {
      // SME approval also confirms proposed/validated standard mappings (A-23)
      await c.query(`UPDATE standard_mapping SET mapping_status='APPROVED', validated_by=$2 WHERE test_code_version_id=$1 AND mapping_status='VALIDATED'`, [vid, user.id]);
      await c.query(`INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning) VALUES ($1,'SCIENTIFIC_SME',$2,$3,'APPROVED',$4,'Scientific content reviewed and approved')`,
        [vid, user.id, user.name, d.comment ?? null]);
      await c.query(`UPDATE test_code_version SET lifecycle_status='IN_QA_REVIEW' WHERE test_code_version_id=$1`, [vid]);
      await audit(c, vid, "SME_APPROVE", user.id, { field: "lifecycle_status", old: stage, new: "IN_QA_REVIEW" });
      await c.query("COMMIT");
      return { status: "IN_QA_REVIEW" };
    }

    // ---- QA approval = publication (TCM-P08)
    if (!d.signatureMeaning) throw new WorkflowError("QA approval needs an electronic signature meaning");
    const today = new Date().toISOString().slice(0, 10);
    const earliest = new Date(Date.now() - 864e5).toISOString().slice(0, 10); // tolerate the reviewer's time zone
    const eff = d.effectiveFrom || today;
    if (!settings.allow_backdated_effective_date && eff < earliest) throw new WorkflowError("Effective date cannot be in the past (A-18)");
    await c.query("COMMIT"); // release lock while validating with fresh reads
    const report = await validateVersion(vid, "publish");
    if (report.overall === "BLOCKER") throw new WorkflowError(`Cannot publish - blockers: ${report.checks.filter((x) => x.status === "BLOCKER").map((x) => x.check).join(", ")}`);

    await c.query("BEGIN");
    const v2 = await lockVersion(c, vid);
    if (v2.lifecycle_status !== "IN_QA_REVIEW") throw new WorkflowError("Version changed while publishing - reload");
    await c.query(`UPDATE standard_mapping SET mapping_status='APPROVED', validated_by=coalesce(validated_by,$2) WHERE test_code_version_id=$1 AND mapping_status='VALIDATED'`, [vid, user.id]);
    await c.query(`INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning) VALUES ($1,'QA',$2,$3,'APPROVED',$4,$5)`,
      [vid, user.id, user.name, d.comment ?? null, d.signatureMeaning]);
    // supersede the previous published version (A-19)
    const prev = (await c.query(`SELECT test_code_version_id, version_number FROM test_code_version WHERE test_code_id=$1 AND lifecycle_status='PUBLISHED' AND test_code_version_id<>$2`, [v2.test_code_id, vid])).rows;
    for (const p of prev) {
      await c.query(`UPDATE test_code_version SET lifecycle_status='SUPERSEDED', availability_status='INACTIVE', effective_to=($2::date - 1), superseded_by_version_id=$3 WHERE test_code_version_id=$1`, [p.test_code_version_id, eff, vid]);
      await audit(c, p.test_code_version_id, "SUPERSEDE", user.id, { field: "lifecycle_status", old: "PUBLISHED", new: "SUPERSEDED", reason: `by v${v2.version_number}` });
    }
    await c.query(`UPDATE test_code_version SET lifecycle_status='PUBLISHED', availability_status='ACTIVE', effective_from=$2, publication_date=now(), approved_by=$3, approved_at=now()
      WHERE test_code_version_id=$1`, [vid, eff, user.id]);
    await audit(c, vid, "PUBLISH", user.id, { field: "lifecycle_status", old: "IN_QA_REVIEW", new: "PUBLISHED", reason: d.signatureMeaning });
    await rebuildSearchProjection(c);
    await c.query("COMMIT");
    invalidateTermIndex();
    return { status: "PUBLISHED", effectiveFrom: eff, superseded: prev.map((p) => p.version_number) };
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// ---------------------------------------------------------------------------
// Impact analysis + retirement (TCM-P09, A-20)
// ---------------------------------------------------------------------------
export async function impactAnalysis(code: string) {
  const usage = await q(`SELECT u.usage_type, u.consumer_id, u.consumer_name, v.version_number FROM test_code_usage u JOIN test_code_version v ON v.test_code_version_id = u.test_code_version_id
    JOIN test_code t ON t.test_code_id = v.test_code_id WHERE t.canonical_code=$1 AND (u.effective_to IS NULL OR u.effective_to >= current_date) ORDER BY u.usage_type, u.consumer_id`, [code]);
  const panels = await q(`SELECT DISTINCT pt.canonical_code, pt.canonical_name FROM panel_component pc
    JOIN test_code_version pv ON pv.test_code_version_id = pc.panel_test_code_version_id AND pv.lifecycle_status='PUBLISHED' AND pv.availability_status='ACTIVE'
    JOIN test_code pt ON pt.test_code_id = pv.test_code_id
    JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id JOIN test_code ct ON ct.test_code_id = cv.test_code_id
    WHERE ct.canonical_code=$1 ORDER BY 1`, [code]);
  const calcs = await q(`SELECT DISTINCT t.canonical_code, t.canonical_name FROM calculation_input ci
    JOIN calculation_definition cd ON cd.calculation_id = ci.calculation_id
    JOIN test_code_version v ON v.test_code_version_id = cd.test_code_version_id AND v.lifecycle_status='PUBLISHED' AND v.availability_status='ACTIVE'
    JOIN test_code t ON t.test_code_id = v.test_code_id
    JOIN test_code_version iv ON iv.test_code_version_id = ci.input_test_code_version_id JOIN test_code it ON it.test_code_id = iv.test_code_id
    WHERE it.canonical_code=$1 ORDER BY 1`, [code]);
  return { usage, panels, calcs };
}

export async function retire(code: string, user: User, reason: string, replacementCode: string | null, signatureMeaning: string) {
  if (user.role !== "QA") throw new WorkflowError("Only QA can retire a Test Code (A-20)");
  if (!reason.trim()) throw new WorkflowError("Give a reason for retirement");
  if (!signatureMeaning) throw new WorkflowError("Retirement needs an electronic signature meaning");
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const [v] = (await c.query(`SELECT v.*, t.test_code_id FROM test_code_version v JOIN test_code t USING (test_code_id)
      WHERE t.canonical_code=$1 AND v.lifecycle_status='PUBLISHED' FOR UPDATE OF v`, [code])).rows;
    if (!v) throw new WorkflowError(`${code} has no published version to retire`);
    let replacementId: string | null = null;
    if (replacementCode) {
      const [r] = (await c.query(`SELECT test_code_id FROM search_document WHERE canonical_code=$1 AND is_current AND lifecycle_status='PUBLISHED' AND availability_status='ACTIVE'`, [replacementCode])).rows;
      if (!r) throw new WorkflowError(`Replacement ${replacementCode} must be an active published code`);
      if (r.test_code_id === v.test_code_id) throw new WorkflowError("A code cannot replace itself");
      replacementId = r.test_code_id;
    }
    await c.query(`UPDATE test_code_version SET lifecycle_status='RETIRED', availability_status='NOT_AVAILABLE_FOR_NEW_USE', retirement_date=now(), effective_to=current_date WHERE test_code_version_id=$1`, [v.test_code_version_id]);
    await c.query(`UPDATE test_code SET replaced_by_test_code_id=$2 WHERE test_code_id=$1`, [v.test_code_id, replacementId]);
    await c.query(`INSERT INTO approval (test_code_version_id, approval_role, user_id, user_name, action, comments, signature_meaning) VALUES ($1,'QA',$2,$3,'RETIRED',$4,$5)`,
      [v.test_code_version_id, user.id, user.name, reason, signatureMeaning]);
    await audit(c, v.test_code_version_id, "RETIRE", user.id, { field: "lifecycle_status", old: "PUBLISHED", new: "RETIRED", reason: `${reason}${replacementCode ? ` | replaced by ${replacementCode}` : ""}` });
    await rebuildSearchProjection(c);
    await c.query("COMMIT");
    invalidateTermIndex();
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Work queues for the current role. */
export async function workQueue() {
  const rows = await q(`SELECT v.test_code_version_id, v.version_number, v.lifecycle_status, v.change_type, v.created_by, v.submitted_at, v.created_at, v.change_summary,
      v.sme_review_required, t.canonical_code, t.canonical_name, t.test_type,
      (SELECT comments FROM approval a WHERE a.test_code_version_id = v.test_code_version_id AND a.action='CHANGES_REQUESTED' ORDER BY signed_at DESC LIMIT 1) AS last_change_request
    FROM test_code_version v JOIN test_code t USING (test_code_id)
    WHERE v.lifecycle_status IN ('DRAFT','CHANGES_REQUESTED','IN_SME_REVIEW','IN_QA_REVIEW') ORDER BY coalesce(v.submitted_at, v.created_at) DESC`);
  const recent = await q(`SELECT v.test_code_version_id, v.version_number, v.lifecycle_status, v.approved_at, v.retirement_date, t.canonical_code, t.canonical_name
    FROM test_code_version v JOIN test_code t USING (test_code_id)
    WHERE (v.lifecycle_status='PUBLISHED' AND v.approved_at > now() - interval '30 days')
       OR (v.lifecycle_status='RETIRED' AND v.retirement_date > now() - interval '30 days')
    ORDER BY greatest(v.approved_at, v.retirement_date) DESC NULLS LAST LIMIT 20`);
  return { open: rows, recent };
}
