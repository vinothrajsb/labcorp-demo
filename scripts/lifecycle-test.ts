// End-to-end Phase 2 lifecycle test against the database. Run on a fresh seed: npm run db:setup && npm run test:lifecycle
import "dotenv/config";
import assert from "node:assert/strict";
import { handleRequest } from "../src/lib/agent/orchestrator";
import { pool, q } from "../src/lib/db";
import { createDraft, createNewVersion, draftInputFromRequest, readDraftInput, updateDraft } from "../src/lib/drafts";
import { USERS } from "../src/lib/users";
import { validateVersion } from "../src/lib/validation";
import { retire, review, submitForReview } from "../src/lib/workflow";

const { REQUESTER, SME, QA } = USERS;
const step = (s: string) => console.log(`\n- ${s}`);
async function expectError(fn: () => Promise<unknown>, re: RegExp) {
  try { await fn(); } catch (e) { assert.match((e as Error).message, re); console.log(`  refused as expected: ${(e as Error).message}`); return; }
  throw new Error(`expected an error matching ${re}`);
}
const today = new Date().toISOString().slice(0, 10);

(async () => {
  step("Scenario C: request an analyte that is not in the catalog");
  const r = await handleRequest("We need an anti-Mullerian hormone test for a fertility study", "MOCK", REQUESTER.id);
  assert.equal(r.recommendation.action, "CREATE_NEW");

  step("Draft is pre-filled from the request with suggested standards");
  const input = await draftInputFromRequest(r.requestId);
  console.log(`  ${input.identity.code} | ${input.identity.name} | ${input.semantics.component} ${input.semantics.property} ${input.semantics.system} ${input.semantics.scale}`);
  console.log(`  suggested: ${input.mappings.map((m) => `${m.system} ${m.code} (${m.confidence})`).join(", ")}`);
  assert.equal(input.mappings.find((m) => m.system === "LOINC")?.code, "38476-8");
  const vid = await createDraft(input, REQUESTER, { sourceRequestId: r.requestId });

  step("Draft validation flags what is missing");
  let rep = await validateVersion(vid, "publish");
  console.log(`  ${rep.overall}: ${rep.checks.filter((c) => c.status !== "PASS").map((c) => c.check).join(", ")}`);
  assert.equal(rep.overall, "BLOCKER");
  await expectError(() => submitForReview(vid, REQUESTER), /blockers/);

  step("Requester sets the unit and accepts the suggested mappings");
  const d = await readDraftInput(vid);
  d.result = { ...d.result!, unitCode: "ng/mL", unitDisplay: "ng/mL" };
  d.mappings = d.mappings.map((m) => ({ ...m, status: "VALIDATED" }));
  await updateDraft(vid, d, REQUESTER);
  rep = await validateVersion(vid, "publish");
  console.log(`  ${rep.overall}: ${rep.checks.filter((c) => c.status !== "PASS").map((c) => `${c.check} (${c.status})`).join(", ") || "all pass"}`);
  assert.notEqual(rep.overall, "BLOCKER");

  step("Agent now sees the draft in progress");
  const r2 = await handleRequest("anti-Mullerian hormone", "MOCK", REQUESTER.id);
  console.log(`  ${r2.recommendation.action}: ${r2.recommendation.headline}`);

  step("Submit -> SME review (new code)");
  const s1 = await submitForReview(vid, REQUESTER);
  assert.equal(s1.status, "IN_SME_REVIEW");
  await expectError(() => review(vid, QA, { decision: "APPROVE", signatureMeaning: "x" }), /waiting for the Scientific SME/);
  await expectError(() => updateDraft(vid, d, REQUESTER), /cannot be edited/);

  step("SME approves -> QA approves -> published");
  assert.equal((await review(vid, SME, { decision: "APPROVE", comment: "Semantics and LOINC confirmed" })).status, "IN_QA_REVIEW");
  await expectError(() => review(vid, QA, { decision: "APPROVE", signatureMeaning: "I approve", effectiveFrom: "2020-01-01" }), /past/);
  const pub = await review(vid, QA, { decision: "APPROVE", signatureMeaning: "I approve this Test Code version for publication", effectiveFrom: today });
  assert.equal(pub.status, "PUBLISHED");
  const r3 = await handleRequest("AMH", "MOCK", REQUESTER.id);
  console.log(`  search "AMH": ${r3.recommendation.action} ${r3.recommendation.primaryCode}`);
  assert.equal(r3.recommendation.primaryCode, input.identity.code);

  step("Published content is immutable");
  await expectError(() => q(`UPDATE test_code_term SET term_text='hacked' WHERE test_code_version_id=$1`, [vid]), /immutable/);

  step("Non-material change: add a synonym to GLUC_SERPL -> SME bypassed -> v1.2");
  const g = await createNewVersion("GLUC_SERPL", REQUESTER, "Add synonym 'glucose level'");
  const gi = await readDraftInput(g);
  gi.synonyms.push("Glucose level test");
  await updateDraft(g, gi, REQUESTER);
  const s2 = await submitForReview(g, REQUESTER);
  console.log(`  ${s2.changeType} -> ${s2.status}, v${s2.versionNumber}`);
  assert.equal(s2.status, "IN_QA_REVIEW");
  await review(g, QA, { decision: "APPROVE", signatureMeaning: "I approve this Test Code version for publication" });
  const gv = await q(`SELECT version_number, lifecycle_status FROM test_code_version v JOIN test_code t USING (test_code_id) WHERE canonical_code='GLUC_SERPL' ORDER BY 1`);
  console.log(`  ${gv.map((x) => `v${x.version_number} ${x.lifecycle_status}`).join(", ")}`);

  step("Material change: CREAT_SERPL default unit mg/dL -> umol/L -> v3.0, SME required, changes requested, resubmitted");
  const cr = await createNewVersion("CREAT_SERPL", REQUESTER, "Switch default unit to SI");
  const ci = await readDraftInput(cr);
  ci.result = { ...ci.result!, unitCode: "umol/L", unitDisplay: "umol/L", altUnits: [{ code: "mg/dL", display: "mg/dL" }], precision: 0 };
  await updateDraft(cr, ci, REQUESTER);
  const s3 = await submitForReview(cr, REQUESTER);
  console.log(`  ${s3.changeType} (${s3.materialReasons.join("; ")}) -> ${s3.status}, v${s3.versionNumber}`);
  assert.equal(s3.changeType, "MATERIAL");
  assert.equal(s3.versionNumber, "3.0");
  await review(cr, SME, { decision: "REQUEST_CHANGES", comment: "Add a description explaining the SI switch" });
  ci.identity.description = "Creatinine; default unit switched to SI (umol/L).";
  await updateDraft(cr, ci, REQUESTER);
  await submitForReview(cr, REQUESTER);
  await review(cr, SME, { decision: "APPROVE" });
  await expectError(() => review(cr, SME, { decision: "APPROVE", signatureMeaning: "x" }), /waiting for QA/);
  await review(cr, QA, { decision: "APPROVE", signatureMeaning: "I approve this Test Code version for publication" });

  step("Retire AMYL_SERPL (QA) with replacement LIPASE_SERPL");
  await expectError(() => retire("AMYL_SERPL", REQUESTER, "x", null, "x"), /Only QA/);
  // AMYL is not-for-new-use but still PUBLISHED - retire it fully
  await retire("AMYL_SERPL", QA, "Replaced by lipase for all new and ongoing work", "LIPASE_SERPL", "I approve retirement of this Test Code");
  const r4 = await handleRequest("amylase", "MOCK", REQUESTER.id);
  console.log(`  search "amylase": ${r4.recommendation.action} -> ${r4.recommendation.primaryCode}`);

  console.log("\nLifecycle test passed.");
  await pool.end();
})().catch(async (e) => {
  console.error("FAILED:", e);
  await pool.end();
  process.exit(1);
});
