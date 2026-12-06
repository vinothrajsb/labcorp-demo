# Assumptions and validation log

This log keeps decisions and assumptions visible rather than hiding them in code (spec §16). Each item says:

- **what we assumed** for the MVP
- **why** we assumed it
- **who must confirm** it



## 1. Data provenance

| Item | Status | Notes |
|---|---|---|
| All catalog records are synthetic | DECIDED | Every `test_code` row has `is_synthetic = true`. Canonical codes, LIS codes, studies, assays, kits, people and all operational values (volumes, stability, rejection criteria) are invented. |
| Public standard codes | ASSUMED | LOINC codes marked `loincVerified` in `src/data/catalog.ts` were checked against public sources on 2026-12-04. These include 2345-7, 1558-6, 2160-0, 2951-2, 2823-3, 2075-0, 2028-9, 3094-0, 17861-6, 2885-2, 1751-7, 10834-0, 1759-0, 6768-6, 1920-8, 1742-6, 1975-2, 3097-3, 718-7, 98979-8, 24323-8 and 24325-3. All others come from domain knowledge and are flagged `TO_VERIFY` in `data_provenance`. CDISC LBTESTCD values and SNOMED specimen codes are also `TO_VERIFY` against NCI EVS and the SNOMED CT US Edition. |
| Licensing | ASSUMED | LOINC is free under the Regenstrief license. SNOMED CT is free in the US via a UMLS license. CDISC CT is published by NCI EVS. Production use needs the licences in place and a recorded release version per mapping (`standard_version`). |

## 2. Questions for SME confirmation (A-01 to A-28)

There was no SME available while the MVP was built, so every open question has a working assumption built into the app. The same list appears in the app under **Assumptions for SMEs**, together with the current setting values.

Where a setting is listed, the SME's answer can be applied by changing the value in table `tcm_setting`, with no code change. A-01 to A-13 come from the spec's §16; A-14 to A-28 come from building the Phase 2 workflow.

| ID | Area | Question for the SME | MVP assumption | Setting |
|---|---|---|---|---|
| A-01 | Domain model | Is a Test Code an orderable service, an observation/result, or can it be both? | Both, flagged per code with orderability = ORDERABLE / RESULT_ONLY / BOTH (mirrors LOINC ORDER_OBS). Panels are orderable; their components are result-level codes. | - |
| A-02 | Domain model | Can one Test Code map to multiple LOINC codes? | One primary RESULT LOINC per version. Extra LOINCs need a distinct context (e.g. ORDER). Two different RESULT LOINCs block publication. | - |
| A-03 | Domain model | Which specimen requirements are global vs inherited or overridden by Assay Master? | Test Code holds the canonical specimen type and generic handling. Volumes, containers and stability are illustrative templates; site / instrument values belong to Assay Master. | - |
| A-04 | Domain model | Can a panel itself produce an independent result? | No. Panels report only through their components; panels have no result definition. | - |
| A-05 | Domain model | Are panel nesting limits configurable? | Yes, default maximum depth 3. | `max_panel_depth` |
| A-06 | Data & scope | Where do reference ranges belong? | Assay Master / Study Setup - not modelled in Test Code. | - |
| A-07 | Data & scope | Where do analytical limits (LOD/LOQ) belong? | Assay Master - not modelled. | - |
| A-08 | Domain model | What level of method specificity belongs in the Test Code vs Assay Master? | Method is part of the Test Code only when it changes what the result means (high-sensitivity troponin, direct vs calculated LDL, point-of-care). Instrument and reagent stay in Assay Master. | - |
| A-09 | Domain model | Are Test Codes globally unique across all business areas, or per catalog namespace? | Globally unique and never reused - not even after retirement or a withdrawn draft. Local (site) codes are flagged LOCAL. | - |
| A-10 | Standards | Which standard mappings are mandatory for publication? | LOINC is mandatory for orderable analytes (or a documented exemption). CDISC LBTESTCD and panel LOINC are warnings. | `require_loinc_for_orderable_analyte` |
| A-11 | Data & scope | What is the Project Atlas request structure? | Unknown. All channels use one contract: POST /api/ask { text, channel, requester }. | - |
| A-12 | Workflow & governance | How should historical study / assay references behave after a Test Code is retired? | Retired versions stay readable; availability becomes NOT_AVAILABLE_FOR_NEW_USE; a replacement code can be designated and search redirects new requests to it. | - |
| A-13 | Data & scope | Which attributes are inherited by downstream Study Setup vs copied/versioned? | Out of scope. TEST_CODE_USAGE records which version a consumer uses, for impact analysis only. | - |
| A-14 | Workflow & governance | When is scientific (SME) review required, and when can it be bypassed? | Required by default. Bypassed automatically for non-material changes (e.g. synonyms, description); new codes and material changes always go to the SME. | `sme_review_required / sme_bypass_for_non_material` |
| A-15 | Workflow & governance | What counts as a material change? | Decided by the system, not the author: any change to analyte, property, timing, specimen system, scale, method, result data type, default unit, specimen type, formula, primary LOINC or panel components. Names, synonyms, descriptions and secondary mappings are non-material. | - |
| A-16 | Workflow & governance | How are versions numbered? | Material change = next major (2.0 -> 3.0); non-material = next minor (1.1 -> 1.2). Numbers are fixed at submission. | - |
| A-17 | Workflow & governance | Segregation of duties - who may approve? | The author cannot review their own version, and SME and QA approvals must come from different people. | `allow_self_approval` |
| A-18 | Workflow & governance | Who sets the effective date, and can it be backdated? | QA sets it at approval (default today). No backdating. | `allow_backdated_effective_date` |
| A-19 | Workflow & governance | What happens to the previous version when a new one is published? | It becomes SUPERSEDED, with effective_to = the day before the new version's effective date. Existing studies keep pointing at the version they used. | - |
| A-20 | Workflow & governance | Who can retire a Test Code, and is retirement blocked while it is in use? | QA only, with a reason and e-signature. Impact (studies, assays, kits, panels, calculations) is shown as a warning but does not block. | - |
| A-21 | Workflow & governance | Can the canonical code or canonical name change after publication? | No. Both are frozen after first publication; renames happen through synonyms, or a new code if the meaning changes. | - |
| A-22 | Workflow & governance | Can a requester create a new code when the agent says one already exists? | Yes, but only with a written justification, which is stored in the audit trail. | - |
| A-23 | Standards | Who validates suggested standard mappings? | Suggestions from lookup_standard enter as PROPOSED. The author must accept them (VALIDATED); SME approval promotes them to APPROVED. Proposed mappings block submission. | - |
| A-24 | Workflow & governance | What constitutes a 21 CFR Part 11 electronic signature? | MVP records user, role, timestamp and signature meaning. There is no re-authentication at signing - required before production use. | - |
| A-25 | Workflow & governance | Should drafts be visible to other requesters? | Yes. Search shows drafts as 'in progress' so nobody creates a parallel duplicate. | - |
| A-26 | Data & scope | How are calculated-test formulas executed? | Formulas are stored as versioned expressions (TCM_EXPR_V1) and reviewed; execution belongs to a deterministic engine outside this MVP. | - |
| A-27 | Data & scope | Where do specimen operational values come from? | Drafts pick a specimen template (synthetic values). Real values come from Labcorp SOPs. | - |
| A-28 | Data & scope | How are users and roles authenticated? | Not in the MVP: a role switcher picks Requester, SME or QA. Role and segregation rules are still enforced on the server. | - |


## 3. Business-rule refinements (vs the spec's examples)

- **Specimen and stability rule mandatory, with exemptions.** Calculated tests (eGFR, LDL-calc, anion gap) inherit specimen from their inputs and are exempt. Panels carry the specimen at panel level.
- **Material vs non-material change.** Every change to a published version creates a new version. `change_type` records NON_MATERIAL (e.g. a synonym added), MATERIAL (method, unit, formula, specimen) or RETIREMENT. Who decides "material" is OPEN (proposed: the SME at review).
- **Canonical code convention.** `{ANALYTE}_{SPECIMEN}`, upper case, for example `GLUC_SERPL` and `GLUC_UR`. This resolves the spec's inconsistent `GLUC_SER` / `GLUC_SERPL` examples in favour of `GLUC_SERPL`.

## 4. Corrections to the provided ERD image

- SPECIMEN_REQUIREMENT references **TEST_CODE_VERSION** (the image draws it from TEST_CODE).
- CALCULATION_DEFINITION references **TEST_CODE_VERSION**, 0..1 (the image links it to PANEL_COMPONENT).
- Fields present in the spec text but missing from the image were added back: `superseded_by_version_id`, `effective_to` on PANEL_COMPONENT and SPECIMEN_STABILITY_RULE, `reason_code` on AUDIT_EVENT, and `source_record_id`, `effective_at_source`, `validation_status` and `evidence_uri` on DATA_PROVENANCE.

## 5. Deliberate deviations / additions

| Addition | Why |
|---|---|
| `test_code.replaced_by_test_code_id` | Code-level successor link for retired / restricted codes. The spec only has `replacement_code` on STANDARD_MAPPING. |
| `test_code_request` | Request log: stores the evidence behind each recommendation (spec §22, step 10). |
| `llm_usage` | App-side daily token cap. |
| `search_document` | The denormalized search projection required by spec §12. |
| `audit_event` append-only trigger | Immutable audit trail. |
| Immutability triggers on published versions and their children | Spec: "published versions are immutable". The database itself refuses edits. |
| `tcm_setting` | Configurable workflow rules, each linked to its assumption ID. |
| `ref_terminology` | Reference subset used by `lookup_standard`. |
| `WITHDRAWN` lifecycle status | Discarded drafts are kept, not deleted, so the audit trail stays intact and the code stays reserved (A-09). |
| `schema_migrations` | Tracked migrations, so existing databases (e.g. Render) upgrade in place. |

## 6. Deliberate defects in the synthetic data

These exist so that search, duplicate detection and validation have something real to catch:

| Code | Defect |
|---|---|
| GLUC_SP_LEGACY, CHOL_SP_DUP | Active duplicates of GLUC_SERPL / CHOL_SERPL |
| HBA1C_POC_BLD | Near-duplicate differing only by method (related, not a duplicate) |
| CA_ION_BLD | Extra LOINC mapping to *total* calcium (conflicting mapping → BLOCKER) |
| MG_SERPL | Quantitative result with no unit (BLOCKER) |
| URATE_SERPL | No specimen requirement (BLOCKER) |
| RENAL_SERPL | Panel containing a retired component (BLOCKER) |
| THYROID_PANEL, SAFETY_SCREEN | Panel without LOINC (WARNING) |
| K_SERPL_SYNCONFLICT | Retired legacy record whose synonym "Na" (sodium) conflicts |
| EGFR_CKDEPI09 | Retired, replaced by EGFR_CKDEPI21 (race-free 2021 equation) |
| AMYL_SERPL | Not available for new use; replacement LIPASE_SERPL |
| VITD25_SERPL | Draft only, with a proposed (unvalidated) LOINC mapping |

## 7. Known MVP limitations

- Search weights were tuned against the same synthetic catalog the 66-case evaluation runs on. Real-data evaluation is needed before trusting the percentages.
- No authentication; the role (requester / SME / QA) is not enforced.
- Electronic signatures record the user, role, time and signature meaning, but there is no re-authentication at signing (A-24). This is required before production.
- Standards suggestions use a small reference subset (`ref_terminology`) plus the codes already approved in the catalog, not a full LOINC / CDISC release.
