# Assumptions and validation log

This log keeps decisions and assumptions visible rather than hiding them in code (spec §16). Each item says:

- **what we assumed** for the MVP
- **why** we assumed it
- **who must confirm** it

Status values: `ASSUMED` (MVP default, needs customer confirmation), `DECIDED` (design decision within MVP scope), `OPEN`.

## 1. Data provenance

| Item | Status | Notes |
|---|---|---|
| All catalog records are synthetic | DECIDED | Every `test_code` row has `is_synthetic = true`. Canonical codes, LIS codes, studies, assays, kits, people and all operational values (volumes, stability, rejection criteria) are invented. |
| Public standard codes | ASSUMED | LOINC codes marked `loincVerified` in `src/data/catalog.ts` were checked against public sources on 2026-12-04. These include 2345-7, 1558-6, 2160-0, 2951-2, 2823-3, 2075-0, 2028-9, 3094-0, 17861-6, 2885-2, 1751-7, 10834-0, 1759-0, 6768-6, 1920-8, 1742-6, 1975-2, 3097-3, 718-7, 98979-8, 24323-8 and 24325-3. All others come from domain knowledge and are flagged `TO_VERIFY` in `data_provenance`. CDISC LBTESTCD values and SNOMED specimen codes are also `TO_VERIFY` against NCI EVS and the SNOMED CT US Edition. |
| Licensing | ASSUMED | LOINC is free under the Regenstrief license. SNOMED CT is free in the US via a UMLS license. CDISC CT is published by NCI EVS. Production use needs the licences in place and a recorded release version per mapping (`standard_version`). |

## 2. Domain questions (spec §16) and MVP defaults

| # | Question | MVP default | Status |
|---|---|---|---|
| 1 | Is a Test Code an orderable service, an observation, or both? | **Both, flagged per code** via `orderability` (ORDERABLE / RESULT_ONLY / BOTH). This mirrors LOINC `ORDER_OBS` (Order / Observation / Both). Labcorp's public test menu also separates order codes from result codes. Panels are orderable; their components are result-level codes. | ASSUMED |
| 2 | Can one Test Code map to multiple LOINCs? | Yes, but only **one primary RESULT LOINC per version**. Extra LOINC mappings need a context (ORDER / RESULT). Two different RESULT LOINCs are a **validation BLOCKER** (see CA_ION_BLD). | ASSUMED |
| 3 | Specimen requirements: global vs Assay Master | The global Test Code holds the **canonical specimen type** and generic handling. Site- or instrument-specific volumes and stability belong to Assay Master (out of scope). | ASSUMED |
| 4 | Can a panel produce its own result? | No. Panels report through their components. | ASSUMED |
| 5 | Are panel nesting limits configurable? | Yes. `MAX_PANEL_DEPTH = 3` in `validation.ts`. SAFETY_SCREEN exercises depth 3. | ASSUMED |
| 6 | Where do reference ranges belong? | Assay Master / Study Setup (per spec default). Not modelled. | DECIDED |
| 7 | Where do LOD/LOQ belong? | Assay Master (per spec default). Not modelled. | DECIDED |
| 8 | Method specificity in Test Code vs Assay Master | Method is part of the Test Code **only when it changes what the result means** (e.g. high-sensitivity troponin, direct vs calculated LDL, point-of-care). Instrument and reagent details stay in Assay Master. | ASSUMED |
| 9 | Global uniqueness of codes | `canonical_code` is unique across the whole catalog and **never reused**, even after retirement (DB unique constraint). Local (site) codes are flagged `global_or_local = LOCAL`. | ASSUMED |
| 10 | Which mappings are mandatory for publication? | LOINC for orderable analytes (BLOCKER if missing and no documented exemption). Missing CDISC LBTESTCD is a WARNING. Panel LOINC is a WARNING. | ASSUMED |
| 11 | Atlas request structure | Not available. Every channel uses one contract, `POST /api/ask { text, channel: UI/API/ATLAS/MOCK, requester }`, so Atlas plugs in without architecture change. | OPEN |
| 12 | Historical references after retirement | Retired versions stay readable. Availability becomes `NOT_AVAILABLE_FOR_NEW_USE` or `INACTIVE`. `replaced_by_test_code_id` points new requests to the successor. | ASSUMED |
| 13 | What Study Setup inherits vs copies | Out of scope. `test_code_usage` records which version a study uses, for impact analysis. | OPEN |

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
- Draft creation, the approval workflow, standards enrichment and versioning UI are Phase 2+. The schema and audit tables already support them.
