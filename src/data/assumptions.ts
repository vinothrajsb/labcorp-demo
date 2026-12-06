// Assumptions that need SME / customer confirmation. Shown in the app (/assumptions) and in
// ASSUMPTIONS_AND_VALIDATION.md. Where a setting exists, the SME answer can be applied as data.
export type Assumption = {
  id: string;
  area: "Domain model" | "Standards" | "Workflow & governance" | "Data & scope";
  question: string;
  assumption: string;
  impact: string; // what changes if the SME answers differently
  setting?: string; // tcm_setting key
  where: string; // where it is applied
};

export const ASSUMPTIONS: Assumption[] = [
  // ---------------- Domain model (spec section 16)
  { id: "A-01", area: "Domain model", question: "Is a Test Code an orderable service, an observation/result, or can it be both?",
    assumption: "Both, flagged per code with orderability = ORDERABLE / RESULT_ONLY / BOTH (mirrors LOINC ORDER_OBS). Panels are orderable; their components are result-level codes.",
    impact: "If order and result codes must be separate entities, split TEST_CODE into order and result masters and link them.", where: "test_code.orderability" },
  { id: "A-02", area: "Domain model", question: "Can one Test Code map to multiple LOINC codes?",
    assumption: "One primary RESULT LOINC per version. Extra LOINCs need a distinct context (e.g. ORDER). Two different RESULT LOINCs block publication.",
    impact: "Relax the 'Conflicting LOINC mappings' blocker if method- or specimen-specific LOINCs are allowed on one code.", where: "validation: Standards" },
  { id: "A-03", area: "Domain model", question: "Which specimen requirements are global vs inherited or overridden by Assay Master?",
    assumption: "Test Code holds the canonical specimen type and generic handling. Volumes, containers and stability are illustrative templates; site / instrument values belong to Assay Master.",
    impact: "Move volume and stability tables to Assay Master and keep only specimen type here.", where: "specimen templates" },
  { id: "A-04", area: "Domain model", question: "Can a panel itself produce an independent result?",
    assumption: "No. Panels report only through their components; panels have no result definition.", impact: "Allow a result definition on PANEL test codes.", where: "draft editor, validation" },
  { id: "A-05", area: "Domain model", question: "Are panel nesting limits configurable?",
    assumption: "Yes, default maximum depth 3.", impact: "Change the setting.", setting: "max_panel_depth", where: "validation: Panel" },
  { id: "A-06", area: "Data & scope", question: "Where do reference ranges belong?", assumption: "Assay Master / Study Setup - not modelled in Test Code.", impact: "Add a reference-range entity to Test Code.", where: "out of scope" },
  { id: "A-07", area: "Data & scope", question: "Where do analytical limits (LOD/LOQ) belong?", assumption: "Assay Master - not modelled.", impact: "Add analytical limits to Test Code.", where: "out of scope" },
  { id: "A-08", area: "Domain model", question: "What level of method specificity belongs in the Test Code vs Assay Master?",
    assumption: "Method is part of the Test Code only when it changes what the result means (high-sensitivity troponin, direct vs calculated LDL, point-of-care). Instrument and reagent stay in Assay Master.",
    impact: "Fewer or more method-specific Test Codes; affects duplicate detection.", where: "observation_semantic.method" },
  { id: "A-09", area: "Domain model", question: "Are Test Codes globally unique across all business areas, or per catalog namespace?",
    assumption: "Globally unique and never reused - not even after retirement or a withdrawn draft. Local (site) codes are flagged LOCAL.",
    impact: "Add a namespace column and scope uniqueness to it.", where: "DB unique constraint; withdrawn drafts keep their code" },
  { id: "A-10", area: "Standards", question: "Which standard mappings are mandatory for publication?",
    assumption: "LOINC is mandatory for orderable analytes (or a documented exemption). CDISC LBTESTCD and panel LOINC are warnings.",
    impact: "Turn the CDISC warning into a blocker for study-facing codes, or drop the LOINC rule.", setting: "require_loinc_for_orderable_analyte", where: "validation: Standards" },
  { id: "A-11", area: "Data & scope", question: "What is the Project Atlas request structure?",
    assumption: "Unknown. All channels use one contract: POST /api/ask { text, channel, requester }.", impact: "Map Atlas fields onto the contract; no architecture change expected.", where: "/api/ask" },
  { id: "A-12", area: "Workflow & governance", question: "How should historical study / assay references behave after a Test Code is retired?",
    assumption: "Retired versions stay readable; availability becomes NOT_AVAILABLE_FOR_NEW_USE; a replacement code can be designated and search redirects new requests to it.",
    impact: "Block retirement while active studies use the code, or auto-migrate references.", where: "retire workflow" },
  { id: "A-13", area: "Data & scope", question: "Which attributes are inherited by downstream Study Setup vs copied/versioned?",
    assumption: "Out of scope. TEST_CODE_USAGE records which version a consumer uses, for impact analysis only.", impact: "Define an inheritance contract with Study Setup.", where: "test_code_usage" },

  // ---------------- Phase 2 workflow
  { id: "A-14", area: "Workflow & governance", question: "When is scientific (SME) review required, and when can it be bypassed?",
    assumption: "Required by default. Bypassed automatically for non-material changes (e.g. synonyms, description); new codes and material changes always go to the SME.",
    impact: "Change either setting; e.g. require SME for every change, or make it configurable per clinical domain.", setting: "sme_review_required / sme_bypass_for_non_material", where: "submit for review" },
  { id: "A-15", area: "Workflow & governance", question: "What counts as a material change?",
    assumption: "Decided by the system, not the author: any change to analyte, property, timing, specimen system, scale, method, result data type, default unit, specimen type, formula, primary LOINC or panel components. Names, synonyms, descriptions and secondary mappings are non-material.",
    impact: "Edit the fingerprint list in workflow.ts.", where: "submit for review" },
  { id: "A-16", area: "Workflow & governance", question: "How are versions numbered?",
    assumption: "Material change = next major (2.0 -> 3.0); non-material = next minor (1.1 -> 1.2). Numbers are fixed at submission.", impact: "Change numbering rule.", where: "submit for review" },
  { id: "A-17", area: "Workflow & governance", question: "Segregation of duties - who may approve?",
    assumption: "The author cannot review their own version, and SME and QA approvals must come from different people.",
    impact: "Allow self-approval for low-risk changes.", setting: "allow_self_approval", where: "review" },
  { id: "A-18", area: "Workflow & governance", question: "Who sets the effective date, and can it be backdated?",
    assumption: "QA sets it at approval (default today). No backdating.", impact: "Allow backdated effective dates with justification.", setting: "allow_backdated_effective_date", where: "QA approval" },
  { id: "A-19", area: "Workflow & governance", question: "What happens to the previous version when a new one is published?",
    assumption: "It becomes SUPERSEDED, with effective_to = the day before the new version's effective date. Existing studies keep pointing at the version they used.",
    impact: "Allow parallel active versions (e.g. per study) instead of supersession.", where: "QA approval" },
  { id: "A-20", area: "Workflow & governance", question: "Who can retire a Test Code, and is retirement blocked while it is in use?",
    assumption: "QA only, with a reason and e-signature. Impact (studies, assays, kits, panels, calculations) is shown as a warning but does not block.",
    impact: "Block retirement while active panels or studies use the code.", where: "retire workflow" },
  { id: "A-21", area: "Workflow & governance", question: "Can the canonical code or canonical name change after publication?",
    assumption: "No. Both are frozen after first publication; renames happen through synonyms, or a new code if the meaning changes.",
    impact: "Allow controlled renames as a material change.", where: "draft editor" },
  { id: "A-22", area: "Workflow & governance", question: "Can a requester create a new code when the agent says one already exists?",
    assumption: "Yes, but only with a written justification, which is stored in the audit trail.", impact: "Block creation when an exact match exists.", where: "create draft" },
  { id: "A-23", area: "Standards", question: "Who validates suggested standard mappings?",
    assumption: "Suggestions from lookup_standard enter as PROPOSED. The author must accept them (VALIDATED); SME approval promotes them to APPROVED. Proposed mappings block submission.",
    impact: "Require a terminology specialist instead of the SME.", where: "draft editor, validation" },
  { id: "A-24", area: "Workflow & governance", question: "What constitutes a 21 CFR Part 11 electronic signature?",
    assumption: "MVP records user, role, timestamp and signature meaning. There is no re-authentication at signing - required before production use.",
    impact: "Add re-authentication (password / SSO step-up) at approval and retirement.", where: "approvals" },
  { id: "A-25", area: "Workflow & governance", question: "Should drafts be visible to other requesters?",
    assumption: "Yes. Search shows drafts as 'in progress' so nobody creates a parallel duplicate.", impact: "Hide drafts from other users.", where: "search" },
  { id: "A-26", area: "Data & scope", question: "How are calculated-test formulas executed?",
    assumption: "Formulas are stored as versioned expressions (TCM_EXPR_V1) and reviewed; execution belongs to a deterministic engine outside this MVP.",
    impact: "Choose the execution engine and expression language.", where: "calculation_definition" },
  { id: "A-27", area: "Data & scope", question: "Where do specimen operational values come from?",
    assumption: "Drafts pick a specimen template (synthetic values). Real values come from Labcorp SOPs.", impact: "Replace templates with SOP-sourced data.", where: "draft editor" },
  { id: "A-28", area: "Data & scope", question: "How are users and roles authenticated?",
    assumption: "Not in the MVP: a role switcher picks Requester, SME or QA. Role and segregation rules are still enforced on the server.", impact: "Integrate Labcorp SSO and role mapping.", where: "role switcher" },
];
