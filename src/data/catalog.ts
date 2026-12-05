// =============================================================================
// SYNTHETIC Test Code Master catalog.
//
// - Canonical codes, local LIS codes, studies, assays and all operational values are invented.
// - Public standard codes (LOINC / CDISC / UCUM / SNOMED) are real identifiers used for realism.
//   `loincVerified: true` means the code/display was checked against a public source on 2026-12-04;
//   everything else is from domain knowledge and is flagged "TO_VERIFY" in provenance.
// - Some records contain DELIBERATE defects (see `issues`) to exercise duplicate detection,
//   validation and search edge cases. Never treat this data as validated Labcorp requirements.
// =============================================================================

export type TestType = "ANALYTE" | "PANEL" | "CALCULATED";
export type Orderability = "ORDERABLE" | "RESULT_ONLY" | "BOTH";

export type VersionSpec = {
  v: string;
  status:
    | "DRAFT"
    | "IN_SME_REVIEW"
    | "PUBLISHED"
    | "SUPERSEDED"
    | "RETIRED";
  availability?: "ACTIVE" | "NOT_AVAILABLE_FOR_NEW_USE" | "INACTIVE";
  from?: string;
  to?: string;
  change?: "NEW" | "NON_MATERIAL" | "MATERIAL" | "RETIREMENT";
  summary?: string;
  /** Per-version overrides */
  unit?: [string, string] | null;
  method?: string;
  loinc?: [string, string];
  extraSyn?: string[];
  calc?: Partial<CalcSpec>;
};

export type CalcSpec = {
  name: string;
  expr: string;
  formulaVersion: string;
  inputs: { role: string; code?: string; unit?: string }[];
  rounding?: string;
  population?: string;
};

export type TestDef = {
  code: string;
  name: string;
  short: string;
  desc?: string;
  type: TestType;
  order: Orderability;
  domain: string;
  sub?: string;
  local?: boolean;
  // observation semantics (LOINC axes)
  comp: string;
  prop?: string;
  time?: string;
  sys: string; // LOINC system: Ser/Plas, Bld, Urine, PPP ...
  scale: "Qn" | "Ord" | "Nom" | "Nar";
  method?: string;
  // standards
  loinc?: [string, string];
  loincVerified?: boolean;
  loincStatus?: "APPROVED" | "VALIDATED" | "PROPOSED";
  cdisc?: [string, string];
  cpt?: string;
  // result
  result?: "QUANTITY" | "CODED" | "TEXT" | "RATIO";
  unit?: [string, string] | null; // UCUM code, display. null = deliberately missing
  altUnits?: [string, string][];
  precision?: number;
  valueSet?: string;
  // specimen
  spec?: string | null; // key into SPECIMENS; null = deliberately missing
  syn: string[];
  components?: string[];
  calc?: CalcSpec;
  versions?: VersionSpec[];
  availability?: "ACTIVE" | "NOT_AVAILABLE_FOR_NEW_USE" | "INACTIVE";
  localCodes?: [string, string, string][]; // [sourceSystem, code, name]
  usage?: [string, string, string][]; // [usageType, consumerId, consumerName]
  issues?: string[];
  replacedBy?: string; // code to use instead (retired / not for new use)
  wrongMapping?: { system: string; code: string; display: string; status: string; note: string };
};

const MG_DL: [string, string] = ["mg/dL", "mg/dL"];
const MMOL_L: [string, string] = ["mmol/L", "mmol/L"];
const G_DL: [string, string] = ["g/dL", "g/dL"];
const U_L: [string, string] = ["U/L", "U/L"];

// ---------------------------------------------------------------------------
// CHEMISTRY - analytes
// ---------------------------------------------------------------------------
const chemistry: TestDef[] = [
  {
    code: "GLUC_SERPL",
    name: "Glucose, Serum or Plasma",
    short: "Serum/Plasma Glucose",
    desc: "Quantitative glucose concentration in serum or plasma.",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Carbohydrate metabolism",
    comp: "Glucose", prop: "MCnc", sys: "Ser/Plas", scale: "Qn",
    loinc: ["2345-7", "Glucose [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["GLUC", "Glucose"], cpt: "82947",
    result: "QUANTITY", unit: MG_DL, altUnits: [MMOL_L], precision: 0,
    spec: "SERPL",
    syn: ["Glucose", "Blood sugar", "Blood glucose", "Serum glucose", "Plasma glucose", "GLU", "Gluc", "Random glucose", "Sugar level", "Glucoze"],
    versions: [
      { v: "1.0", status: "SUPERSEDED", from: "2024-01-01", to: "2025-06-30", change: "NEW", summary: "Initial publication." },
      { v: "1.1", status: "PUBLISHED", from: "2025-07-01", change: "NON_MATERIAL", summary: "Added consumer synonyms; no semantic change.", extraSyn: ["Sugar test"] },
    ],
    localCodes: [["LEGACY_LIS_A", "CH1032", "GLUCOSE"], ["LEGACY_LIS_B", "G-100", "GLU SERUM"]],
    usage: [
      ["STUDY", "STUDY-DM-2201", "Phase III type 2 diabetes study (synthetic)"],
      ["STUDY", "STUDY-CV-3307", "Cardiometabolic outcomes study (synthetic)"],
      ["ASSAY", "ASSAY-GLU-HEX", "Glucose hexokinase assay (synthetic)"],
      ["EXTERNAL_INTERFACE", "IF-EDC-01", "EDC export interface (synthetic)"],
    ],
  },
  {
    code: "GLUC_SP_LEGACY",
    name: "Glucose, Serum/Plasma (legacy chemistry)",
    short: "Glucose (legacy)",
    desc: "Legacy catalog entry migrated from a regional system. Semantically equivalent to GLUC_SERPL.",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Carbohydrate metabolism",
    comp: "Glucose", prop: "MCnc", sys: "Ser/Plas", scale: "Qn",
    loinc: ["2345-7", "Glucose [Mass/volume] in Serum or Plasma"], loincVerified: true, loincStatus: "VALIDATED",
    cdisc: ["GLUC", "Glucose"],
    result: "QUANTITY", unit: MG_DL, precision: 0, spec: "SERPL",
    syn: ["Glucose level", "GLU-S", "Chem glucose"],
    local: true,
    localCodes: [["REGIONAL_LIS_C", "77012", "GLUCOSE CHEM"]],
    usage: [["STUDY", "STUDY-RG-0915", "Regional observational study (synthetic)"]],
    issues: ["DELIBERATE_DUPLICATE: same LOINC + semantic key as GLUC_SERPL while both ACTIVE."],
  },
  {
    code: "GLUC_FAST_SERPL",
    name: "Glucose, Fasting, Serum or Plasma",
    short: "Fasting Glucose",
    desc: "Glucose measured after documented fasting.",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Carbohydrate metabolism",
    comp: "Glucose^post CFst", prop: "MCnc", sys: "Ser/Plas", scale: "Qn",
    loinc: ["1558-6", "Fasting glucose [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["GLUC", "Glucose"],
    result: "QUANTITY", unit: MG_DL, altUnits: [MMOL_L], precision: 0, spec: "FASTING_SERPL",
    syn: ["Fasting blood sugar", "FBS", "FBG", "Fasting plasma glucose", "FPG", "Fasting glucose"],
    usage: [["STUDY", "STUDY-DM-2201", "Phase III type 2 diabetes study (synthetic)"]],
  },
  {
    code: "GLUC_BLD",
    name: "Glucose, Whole Blood",
    short: "Whole Blood Glucose",
    desc: "Glucose in whole blood (e.g. point-of-care meter).",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Carbohydrate metabolism",
    comp: "Glucose", prop: "MCnc", sys: "Bld", scale: "Qn",
    loinc: ["2339-0", "Glucose [Mass/volume] in Blood"],
    cdisc: ["GLUC", "Glucose"],
    result: "QUANTITY", unit: MG_DL, precision: 0, spec: "EDTA",
    syn: ["Whole blood glucose", "POC glucose", "Fingerstick glucose", "Capillary glucose", "Bedside glucose"],
  },
  {
    code: "GLUC_UR",
    name: "Glucose, Urine (quantitative)",
    short: "Urine Glucose",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Carbohydrate metabolism",
    comp: "Glucose", prop: "MCnc", sys: "Urine", scale: "Qn",
    loinc: ["2350-7", "Glucose [Mass/volume] in Urine"],
    cdisc: ["GLUC", "Glucose"],
    result: "QUANTITY", unit: MG_DL, precision: 0, spec: "URINE",
    syn: ["Urine glucose", "Urine sugar", "Glucosuria quantitative", "UGLU"],
  },
  {
    code: "CREAT_SERPL",
    name: "Creatinine, Serum or Plasma",
    short: "Creatinine",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Creatinine", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Enzymatic (IDMS-traceable)",
    loinc: ["2160-0", "Creatinine [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["CREAT", "Creatinine"], cpt: "82565",
    result: "QUANTITY", unit: MG_DL, altUnits: [["umol/L", "umol/L"]], precision: 2, spec: "SERPL",
    syn: ["Creatinine", "Creat", "CRE", "Serum creatinine", "SCr", "Kidney function creatinine"],
    versions: [
      { v: "1.0", status: "SUPERSEDED", from: "2023-01-01", to: "2024-12-31", change: "NEW", summary: "Initial publication (Jaffe method).", method: "Jaffe" },
      { v: "2.0", status: "PUBLISHED", from: "2025-01-01", change: "MATERIAL", summary: "Method changed to enzymatic IDMS-traceable; precision increased to 2 decimals." },
    ],
    usage: [
      ["STUDY", "STUDY-RN-4410", "Chronic kidney disease study (synthetic)"],
      ["ASSAY", "ASSAY-CRE-ENZ", "Enzymatic creatinine assay (synthetic)"],
    ],
  },
  {
    code: "CREAT_UR",
    name: "Creatinine, Urine",
    short: "Urine Creatinine",
    type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Creatinine", prop: "MCnc", sys: "Urine", scale: "Qn",
    loinc: ["2161-8", "Creatinine [Mass/volume] in Urine"],
    cdisc: ["CREAT", "Creatinine"],
    result: "QUANTITY", unit: MG_DL, precision: 1, spec: "URINE",
    syn: ["Urine creatinine", "UCr", "Random urine creatinine"],
  },
  { code: "NA_SERPL", name: "Sodium, Serum or Plasma", short: "Sodium", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Electrolytes",
    comp: "Sodium", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2951-2", "Sodium [Moles/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["SODIUM", "Sodium"], result: "QUANTITY", unit: MMOL_L, altUnits: [["meq/L", "mEq/L"]], precision: 0, spec: "SERPL",
    syn: ["Sodium", "Na", "Na+", "Serum sodium", "Natrium"] },
  { code: "K_SERPL", name: "Potassium, Serum or Plasma", short: "Potassium", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Electrolytes",
    comp: "Potassium", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2823-3", "Potassium [Moles/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["K", "Potassium"], result: "QUANTITY", unit: MMOL_L, precision: 1, spec: "SERPL",
    syn: ["Potassium", "K", "K+", "Serum potassium", "Kalium"] },
  { code: "CL_SERPL", name: "Chloride, Serum or Plasma", short: "Chloride", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Electrolytes",
    comp: "Chloride", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2075-0", "Chloride [Moles/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["CL", "Chloride"], result: "QUANTITY", unit: MMOL_L, precision: 0, spec: "SERPL",
    syn: ["Chloride", "Cl", "Cl-", "Serum chloride"] },
  { code: "CO2_SERPL", name: "Carbon Dioxide, Total, Serum or Plasma", short: "CO2, Total", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Electrolytes",
    comp: "Carbon dioxide", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2028-9", "Carbon dioxide, total [Moles/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["BICARB", "Bicarbonate"], result: "QUANTITY", unit: MMOL_L, precision: 0, spec: "SERPL",
    syn: ["CO2", "Total CO2", "Bicarbonate", "Bicarb", "HCO3", "TCO2"] },
  { code: "BUN_SERPL", name: "Urea Nitrogen (BUN), Serum or Plasma", short: "BUN", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Urea nitrogen", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3094-0", "Urea nitrogen [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["UREAN", "Urea Nitrogen"], result: "QUANTITY", unit: MG_DL, precision: 0, spec: "SERPL",
    syn: ["BUN", "Blood urea nitrogen", "Urea nitrogen", "Urea"] },
  { code: "CA_SERPL", name: "Calcium, Total, Serum or Plasma", short: "Calcium", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Minerals",
    comp: "Calcium", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["17861-6", "Calcium [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["CA", "Calcium"], result: "QUANTITY", unit: MG_DL, altUnits: [MMOL_L], precision: 1, spec: "SERPL",
    syn: ["Calcium", "Ca", "Total calcium", "Serum calcium"] },
  { code: "CA_ION_BLD", name: "Calcium, Ionized, Whole Blood", short: "Ionized Calcium", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Minerals",
    comp: "Calcium.ionized", prop: "SCnc", sys: "Bld", scale: "Qn", loinc: ["1994-3", "Calcium.ionized [Moles/volume] in Blood"],
    cdisc: ["CAION", "Calcium, Ionized"], result: "QUANTITY", unit: MMOL_L, precision: 2, spec: "EDTA",
    syn: ["Ionized calcium", "iCa", "Free calcium", "Ca++"],
    wrongMapping: { system: "LOINC", code: "17861-6", display: "Calcium [Mass/volume] in Serum or Plasma", status: "VALIDATED",
      note: "DELIBERATE_MAPPING_ERROR: secondary LOINC points to TOTAL calcium in serum/plasma - component, property and system all disagree." },
    issues: ["DELIBERATE_MAPPING_ERROR: extra LOINC mapping to total calcium (17861-6)."] },
  { code: "MG_SERPL", name: "Magnesium, Serum or Plasma", short: "Magnesium", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Minerals",
    comp: "Magnesium", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["19123-9", "Magnesium [Mass/volume] in Serum or Plasma"],
    cdisc: ["MG", "Magnesium"], result: "QUANTITY", unit: null, precision: 1, spec: "SERPL",
    syn: ["Magnesium", "Mg", "Serum magnesium"],
    issues: ["DELIBERATE_MISSING_DATA: quantitative result with no default unit."] },
  { code: "PHOS_SERPL", name: "Phosphorus (Phosphate), Serum or Plasma", short: "Phosphorus", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Minerals",
    comp: "Phosphate", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2777-1", "Phosphate [Mass/volume] in Serum or Plasma"],
    cdisc: ["PHOS", "Phosphate"], result: "QUANTITY", unit: MG_DL, precision: 1, spec: "SERPL",
    syn: ["Phosphorus", "Phosphate", "PO4", "Inorganic phosphorus", "Phos"] },
  { code: "URATE_SERPL", name: "Uric Acid, Serum or Plasma", short: "Uric Acid", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Urate", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3084-1", "Urate [Mass/volume] in Serum or Plasma"],
    cdisc: ["URATE", "Urate"], result: "QUANTITY", unit: MG_DL, precision: 1, spec: null,
    syn: ["Uric acid", "Urate", "UA serum", "Gout test"],
    issues: ["DELIBERATE_MISSING_DATA: no specimen requirement defined."] },
  { code: "PROT_SERPL", name: "Protein, Total, Serum or Plasma", short: "Total Protein", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Proteins",
    comp: "Protein", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2885-2", "Protein [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["PROT", "Protein"], result: "QUANTITY", unit: G_DL, precision: 1, spec: "SERPL",
    syn: ["Total protein", "TP", "Serum protein"] },
  { code: "ALB_SERPL", name: "Albumin, Serum or Plasma", short: "Albumin", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Proteins",
    comp: "Albumin", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1751-7", "Albumin [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["ALB", "Albumin"], result: "QUANTITY", unit: G_DL, precision: 1, spec: "SERPL",
    syn: ["Albumin", "ALB", "Serum albumin"] },
  { code: "GLOB_SERPL", name: "Globulin, Total, Serum or Plasma (calculated)", short: "Globulin", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Proteins",
    comp: "Globulin", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["10834-0", "Globulin [Mass/volume] in Serum by calculation"], loincVerified: true,
    cdisc: ["GLOBUL", "Globulin"], result: "QUANTITY", unit: G_DL, precision: 1,
    syn: ["Globulin", "Total globulin", "Calculated globulin"],
    calc: { name: "Globulin = Total protein - Albumin", expr: "PROT - ALB", formulaVersion: "1", inputs: [{ role: "PROT", code: "PROT_SERPL", unit: "g/dL" }, { role: "ALB", code: "ALB_SERPL", unit: "g/dL" }], rounding: "1 decimal" } },
  { code: "AG_RATIO_SERPL", name: "Albumin/Globulin Ratio (calculated)", short: "A/G Ratio", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Proteins",
    comp: "Albumin/Globulin", prop: "MRto", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["1759-0", "Albumin/Globulin [Mass Ratio] in Serum or Plasma"], loincVerified: true,
    result: "RATIO", unit: ["{ratio}", "ratio"], precision: 1,
    syn: ["A/G ratio", "AG ratio", "Albumin globulin ratio"],
    calc: { name: "A/G = Albumin / (Total protein - Albumin)", expr: "ALB / (PROT - ALB)", formulaVersion: "1", inputs: [{ role: "ALB", code: "ALB_SERPL", unit: "g/dL" }, { role: "PROT", code: "PROT_SERPL", unit: "g/dL" }], rounding: "1 decimal" } },
  { code: "ALP_SERPL", name: "Alkaline Phosphatase, Serum or Plasma", short: "Alkaline Phosphatase", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Alkaline phosphatase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["6768-6", "Alkaline phosphatase [Enzymatic activity/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["ALP", "Alkaline Phosphatase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["Alkaline phosphatase", "ALP", "Alk phos", "ALKP"] },
  { code: "AST_SERPL", name: "Aspartate Aminotransferase (AST), Serum or Plasma", short: "AST", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Aspartate aminotransferase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1920-8", "Aspartate aminotransferase [Enzymatic activity/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["AST", "Aspartate Aminotransferase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["AST", "SGOT", "Aspartate transaminase", "Liver enzyme AST"] },
  { code: "ALT_SERPL", name: "Alanine Aminotransferase (ALT), Serum or Plasma", short: "ALT", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Alanine aminotransferase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1742-6", "Alanine aminotransferase [Enzymatic activity/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["ALT", "Alanine Aminotransferase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["ALT", "SGPT", "Alanine transaminase", "Liver enzyme ALT"] },
  { code: "BILI_T_SERPL", name: "Bilirubin, Total, Serum or Plasma", short: "Total Bilirubin", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Bilirubin", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1975-2", "Bilirubin.total [Mass/volume] in Serum or Plasma"], loincVerified: true,
    cdisc: ["BILI", "Bilirubin"], result: "QUANTITY", unit: MG_DL, precision: 1, spec: "SERPL",
    syn: ["Total bilirubin", "TBIL", "T. bili", "Bilirubin"] },
  { code: "BILI_D_SERPL", name: "Bilirubin, Direct, Serum or Plasma", short: "Direct Bilirubin", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Bilirubin.glucuronidated+Bilirubin.albumin bound", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1968-7", "Bilirubin.direct [Mass/volume] in Serum or Plasma"],
    cdisc: ["BILDIR", "Direct Bilirubin"], result: "QUANTITY", unit: MG_DL, precision: 1, spec: "SERPL",
    syn: ["Direct bilirubin", "DBIL", "Conjugated bilirubin"] },
  { code: "GGT_SERPL", name: "Gamma-Glutamyl Transferase, Serum or Plasma", short: "GGT", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Liver",
    comp: "Gamma glutamyl transferase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2324-2", "Gamma glutamyl transferase [Enzymatic activity/volume] in Serum or Plasma"],
    cdisc: ["GGT", "Gamma Glutamyl Transferase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["GGT", "Gamma GT", "GGTP", "Gamma-glutamyl transpeptidase"] },
  { code: "LDH_SERPL", name: "Lactate Dehydrogenase, Serum or Plasma", short: "LDH", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Enzymes",
    comp: "Lactate dehydrogenase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2532-0", "Lactate dehydrogenase [Enzymatic activity/volume] in Serum or Plasma"],
    cdisc: ["LDH", "Lactate Dehydrogenase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SER",
    syn: ["LDH", "LD", "Lactic dehydrogenase"] },
  { code: "CK_SERPL", name: "Creatine Kinase, Total, Serum or Plasma", short: "CK", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Enzymes",
    comp: "Creatine kinase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2157-6", "Creatine kinase [Enzymatic activity/volume] in Serum or Plasma"],
    cdisc: ["CK", "Creatine Kinase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["CK", "CPK", "Creatine phosphokinase", "Total CK"] },
  { code: "LIPASE_SERPL", name: "Lipase, Serum or Plasma", short: "Lipase", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Enzymes",
    comp: "Triacylglycerol lipase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3040-3", "Lipase [Enzymatic activity/volume] in Serum or Plasma"],
    cdisc: ["LIPASE", "Lipase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["Lipase", "Pancreatic lipase", "LPS"] },
  { code: "AMYL_SERPL", name: "Amylase, Serum or Plasma", short: "Amylase", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Enzymes",
    comp: "Amylase", prop: "CCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1798-8", "Amylase [Enzymatic activity/volume] in Serum or Plasma"],
    cdisc: ["AMYLASE", "Amylase"], result: "QUANTITY", unit: U_L, precision: 0, spec: "SERPL",
    syn: ["Amylase", "AMY", "Serum amylase"],
    availability: "NOT_AVAILABLE_FOR_NEW_USE",
    usage: [["STUDY", "STUDY-GI-1188", "Pancreatitis legacy study (synthetic)"]],
    replacedBy: "LIPASE_SERPL",
    issues: ["NOT_AVAILABLE_FOR_NEW_USE: kept for existing studies only; recommend Lipase for new studies."] },
  { code: "LACT_PLAS", name: "Lactate, Plasma", short: "Lactate", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Metabolic",
    comp: "Lactate", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2524-7", "Lactate [Moles/volume] in Serum or Plasma"],
    cdisc: ["LACTICAC", "Lactic Acid"], result: "QUANTITY", unit: MMOL_L, precision: 1, spec: "NAF",
    syn: ["Lactate", "Lactic acid", "Blood lactate"] },
  { code: "IRON_SERPL", name: "Iron, Serum or Plasma", short: "Iron", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Iron studies",
    comp: "Iron", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2498-4", "Iron [Mass/volume] in Serum or Plasma"],
    cdisc: ["IRON", "Iron"], result: "QUANTITY", unit: ["ug/dL", "ug/dL"], precision: 0, spec: "SER",
    syn: ["Iron", "Serum iron", "Fe"] },
  { code: "TIBC_SERPL", name: "Iron Binding Capacity, Total, Serum or Plasma", short: "TIBC", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Iron studies",
    comp: "Iron binding capacity", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2500-7", "Iron binding capacity [Mass/volume] in Serum or Plasma"],
    cdisc: ["TIBC", "Total Iron Binding Capacity"], result: "QUANTITY", unit: ["ug/dL", "ug/dL"], precision: 0, spec: "SER",
    syn: ["TIBC", "Total iron binding capacity", "Iron binding capacity"] },
  { code: "FERR_SERPL", name: "Ferritin, Serum or Plasma", short: "Ferritin", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Iron studies",
    comp: "Ferritin", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2276-4", "Ferritin [Mass/volume] in Serum or Plasma"],
    cdisc: ["FERRITIN", "Ferritin"], result: "QUANTITY", unit: ["ng/mL", "ng/mL"], precision: 0, spec: "SERPL",
    syn: ["Ferritin", "Serum ferritin", "Iron stores"] },
  { code: "B12_SERPL", name: "Vitamin B12, Serum or Plasma", short: "Vitamin B12", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Vitamins",
    comp: "Cobalamins", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2132-9", "Cobalamin (Vitamin B12) [Mass/volume] in Serum or Plasma"],
    cdisc: ["VITB12", "Vitamin B12"], result: "QUANTITY", unit: ["pg/mL", "pg/mL"], precision: 0, spec: "SER",
    syn: ["Vitamin B12", "B12", "Cobalamin", "Cyanocobalamin level"] },
  { code: "FOLATE_SERPL", name: "Folate, Serum or Plasma", short: "Folate", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Vitamins",
    comp: "Folate", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2284-8", "Folate [Mass/volume] in Serum or Plasma"],
    cdisc: ["FOLATE", "Folate"], result: "QUANTITY", unit: ["ng/mL", "ng/mL"], precision: 1, spec: "SER",
    syn: ["Folate", "Folic acid", "Serum folate"] },
  { code: "VITD25_SERPL", name: "Vitamin D, 25-Hydroxy, Serum or Plasma", short: "25-OH Vitamin D", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Vitamins",
    comp: "25-Hydroxyvitamin D2+25-Hydroxyvitamin D3", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Immunoassay",
    loinc: ["62292-8", "25-Hydroxyvitamin D2+25-Hydroxyvitamin D3 [Mass/volume] in Serum or Plasma"], loincStatus: "PROPOSED",
    cdisc: ["VITD", "Vitamin D"], result: "QUANTITY", unit: ["ng/mL", "ng/mL"], precision: 0, spec: "SER",
    syn: ["Vitamin D", "25-OH vitamin D", "25 hydroxy vitamin D", "Vit D", "Calcidiol"],
    versions: [{ v: "1.0", status: "DRAFT", change: "NEW", summary: "Draft created from request REQ-2026-0042; LOINC mapping proposed, not yet validated." }],
    issues: ["DRAFT_NEVER_PUBLISHED: exists only as DRAFT; should surface as 'in progress', not reusable."] },
  // Cardiac / inflammation
  { code: "CRP_SERPL", name: "C-Reactive Protein, Serum or Plasma", short: "CRP", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Inflammation",
    comp: "C reactive protein", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["1988-5", "C reactive protein [Mass/volume] in Serum or Plasma"],
    cdisc: ["CRP", "C Reactive Protein"], result: "QUANTITY", unit: ["mg/L", "mg/L"], precision: 1, spec: "SERPL",
    syn: ["CRP", "C-reactive protein", "Inflammation marker"] },
  { code: "HSCRP_SERPL", name: "C-Reactive Protein, High Sensitivity, Serum or Plasma", short: "hs-CRP", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Inflammation",
    comp: "C reactive protein", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "High sensitivity method",
    loinc: ["30522-7", "C reactive protein [Mass/volume] in Serum or Plasma by High sensitivity method"],
    cdisc: ["CRPHS", "C Reactive Protein, High Sensitivity"], result: "QUANTITY", unit: ["mg/L", "mg/L"], precision: 2, spec: "SERPL",
    syn: ["hs-CRP", "hsCRP", "High sensitivity CRP", "Cardiac CRP"] },
  { code: "TROPI_SERPL", name: "Troponin I, Cardiac, Serum or Plasma", short: "Troponin I", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Cardiac",
    comp: "Troponin I.cardiac", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["10839-9", "Troponin I.cardiac [Mass/volume] in Serum or Plasma"],
    cdisc: ["TROPONI", "Troponin I"], result: "QUANTITY", unit: ["ng/mL", "ng/mL"], precision: 2, spec: "SERPL",
    syn: ["Troponin I", "TnI", "cTnI", "Cardiac troponin", "Troponin"] },
  { code: "BNP_PLAS", name: "B-Type Natriuretic Peptide, Plasma", short: "BNP", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Cardiac",
    comp: "Natriuretic peptide.B", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["30934-4", "Natriuretic peptide B [Mass/volume] in Serum or Plasma"],
    cdisc: ["BNP", "Brain Natriuretic Peptide"], result: "QUANTITY", unit: ["pg/mL", "pg/mL"], precision: 0, spec: "EDTA",
    syn: ["BNP", "B-type natriuretic peptide", "Brain natriuretic peptide"] },
  { code: "NTPROBNP_SERPL", name: "NT-proBNP, Serum or Plasma", short: "NT-proBNP", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Cardiac",
    comp: "Natriuretic peptide.B prohormone N-Terminal", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["33762-6", "Natriuretic peptide.B prohormone N-Terminal [Mass/volume] in Serum or Plasma"],
    cdisc: ["BNPPRONT", "NT-proBNP"], result: "QUANTITY", unit: ["pg/mL", "pg/mL"], precision: 0, spec: "SERPL",
    syn: ["NT-proBNP", "NTproBNP", "N-terminal pro BNP", "Heart failure marker"] },
  // Lipids
  { code: "CHOL_SERPL", name: "Cholesterol, Total, Serum or Plasma", short: "Total Cholesterol", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Cholesterol", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2093-3", "Cholesterol [Mass/volume] in Serum or Plasma"],
    cdisc: ["CHOL", "Cholesterol"], result: "QUANTITY", unit: MG_DL, altUnits: [MMOL_L], precision: 0, spec: "SERPL",
    syn: ["Cholesterol", "Total cholesterol", "TC", "Chol"] },
  { code: "HDL_SERPL", name: "HDL Cholesterol, Serum or Plasma", short: "HDL Cholesterol", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Cholesterol.in HDL", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2085-9", "Cholesterol in HDL [Mass/volume] in Serum or Plasma"],
    cdisc: ["HDL", "HDL Cholesterol"], result: "QUANTITY", unit: MG_DL, precision: 0, spec: "SERPL",
    syn: ["HDL", "HDL-C", "Good cholesterol", "High density lipoprotein"] },
  { code: "TRIG_SERPL", name: "Triglycerides, Serum or Plasma", short: "Triglycerides", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Triglyceride", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2571-8", "Triglyceride [Mass/volume] in Serum or Plasma"],
    cdisc: ["TRIG", "Triglycerides"], result: "QUANTITY", unit: MG_DL, precision: 0, spec: "FASTING_SERPL",
    syn: ["Triglycerides", "TG", "Trigs", "Triglyceride"] },
  { code: "LDL_DIRECT_SERPL", name: "LDL Cholesterol, Direct, Serum or Plasma", short: "LDL Direct", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Cholesterol.in LDL", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Direct assay", loinc: ["18262-6", "Cholesterol in LDL [Mass/volume] in Serum or Plasma by Direct assay"],
    cdisc: ["LDL", "LDL Cholesterol"], result: "QUANTITY", unit: MG_DL, precision: 0, spec: "SERPL",
    syn: ["Direct LDL", "Measured LDL", "LDL-C direct"] },
  { code: "LDL_CALC_SERPL", name: "LDL Cholesterol, Calculated", short: "LDL Calculated", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Cholesterol.in LDL", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["13457-7", "Cholesterol in LDL [Mass/volume] in Serum or Plasma by calculation"],
    cdisc: ["LDL", "LDL Cholesterol"], result: "QUANTITY", unit: MG_DL, precision: 0,
    syn: ["Calculated LDL", "LDL", "Bad cholesterol", "LDL-C"],
    calc: { name: "LDL-C (Sampson/NIH equation 2)", expr: "TC/0.948 - HDL/0.971 - (TG/8.56 + TG*NONHDL/2140 - TG*TG/16100) - 9.44", formulaVersion: "2",
      inputs: [{ role: "TC", code: "CHOL_SERPL", unit: "mg/dL" }, { role: "HDL", code: "HDL_SERPL", unit: "mg/dL" }, { role: "TG", code: "TRIG_SERPL", unit: "mg/dL" }],
      rounding: "Whole number", population: "TG <= 800 mg/dL" },
    versions: [
      { v: "1.0", status: "SUPERSEDED", from: "2022-01-01", to: "2025-03-31", change: "NEW", summary: "Friedewald equation (TC - HDL - TG/5).",
        calc: { name: "LDL-C (Friedewald)", expr: "TC - HDL - TG/5", formulaVersion: "1", population: "TG < 400 mg/dL" } },
      { v: "2.0", status: "PUBLISHED", from: "2025-04-01", change: "MATERIAL", summary: "Formula changed to Sampson/NIH equation 2 (synthetic example of a material formula change)." },
    ] },
  { code: "NONHDL_SERPL", name: "Non-HDL Cholesterol (calculated)", short: "Non-HDL Cholesterol", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Lipids",
    comp: "Cholesterol.non HDL", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["43396-1", "Cholesterol non HDL [Mass/volume] in Serum or Plasma"],
    result: "QUANTITY", unit: MG_DL, precision: 0,
    syn: ["Non-HDL cholesterol", "Non HDL-C", "nHDL"],
    calc: { name: "Non-HDL = Total cholesterol - HDL", expr: "TC - HDL", formulaVersion: "1", inputs: [{ role: "TC", code: "CHOL_SERPL", unit: "mg/dL" }, { role: "HDL", code: "HDL_SERPL", unit: "mg/dL" }] } },
  // Calculated renal / electrolytes
  { code: "EGFR_CKDEPI21", name: "eGFR, Creatinine-based (CKD-EPI 2021)", short: "eGFR (CKD-EPI 2021)", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Renal",
    comp: "Glomerular filtration rate/1.73 sq M.predicted", prop: "ArVRat", sys: "Ser/Plas/Bld", scale: "Qn", method: "Creatinine-based formula (CKD-EPI 2021)",
    loinc: ["98979-8", "Glomerular filtration rate [Volume Rate/Area] in Serum, Plasma or Blood by Creatinine-based formula (CKD-EPI 2021)/1.73 sq M"], loincVerified: true,
    cdisc: ["GFRBSA", "GFR Adjusted for BSA"], result: "QUANTITY", unit: ["mL/min/{1.73_m2}", "mL/min/1.73m2"], precision: 0,
    syn: ["eGFR", "GFR", "Estimated GFR", "Kidney function estimate", "CKD-EPI", "eGFRcr", "Race-free eGFR"],
    calc: { name: "CKD-EPI 2021 creatinine equation (race-free)", expr: "142 * min(SCR/k,1)^a * max(SCR/k,1)^-1.200 * 0.9938^AGE * (SEX=='F' ? 1.012 : 1)", formulaVersion: "2021",
      inputs: [{ role: "SCR", code: "CREAT_SERPL", unit: "mg/dL" }, { role: "AGE", unit: "a" }, { role: "SEX" }], rounding: "Whole number", population: "Adults >= 18 years" },
    usage: [["STUDY", "STUDY-RN-4410", "Chronic kidney disease study (synthetic)"], ["STUDY", "STUDY-DM-2201", "Phase III type 2 diabetes study (synthetic)"]] },
  { code: "EGFR_CKDEPI09", name: "eGFR, Creatinine-based (CKD-EPI 2009, race-adjusted)", short: "eGFR (CKD-EPI 2009)", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Renal",
    comp: "Glomerular filtration rate/1.73 sq M.predicted.non black", prop: "ArVRat", sys: "Ser/Plas/Bld", scale: "Qn", method: "Creatinine-based formula (CKD-EPI)",
    loinc: ["88294-4", "Glomerular filtration rate/1.73 sq M.predicted among non-blacks [Volume Rate/Area] in Serum, Plasma or Blood by Creatinine-based formula (CKD-EPI)"],
    result: "QUANTITY", unit: ["mL/min/{1.73_m2}", "mL/min/1.73m2"], precision: 0,
    syn: ["eGFR 2009", "eGFR non-African American", "Old eGFR", "MDRD replacement eGFR"],
    calc: { name: "CKD-EPI 2009 creatinine equation (race coefficient)", expr: "141 * min(SCR/k,1)^a * max(SCR/k,1)^-1.209 * 0.993^AGE * SEXF * RACE", formulaVersion: "2009",
      inputs: [{ role: "SCR", code: "CREAT_SERPL", unit: "mg/dL" }, { role: "AGE" }, { role: "SEX" }, { role: "RACE" }] },
    versions: [
      { v: "1.0", status: "SUPERSEDED", from: "2015-01-01", to: "2022-01-31", change: "NEW", summary: "Initial publication." },
      { v: "1.1", status: "RETIRED", availability: "NOT_AVAILABLE_FOR_NEW_USE", from: "2022-02-01", to: "2022-12-31", change: "RETIREMENT", summary: "Retired: replaced by race-free CKD-EPI 2021 (EGFR_CKDEPI21). Historical results remain available." },
    ],
    usage: [["STUDY", "STUDY-RN-2015", "Legacy renal study 2015 (synthetic, closed)"]],
    replacedBy: "EGFR_CKDEPI21",
    issues: ["RETIRED_TEST: must not be recommended for new use; should point to EGFR_CKDEPI21."] },
  { code: "AGAP_SERPL", name: "Anion Gap (calculated)", short: "Anion Gap", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Electrolytes",
    comp: "Anion gap", prop: "SCnc", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["33037-3", "Anion gap in Serum or Plasma"],
    result: "QUANTITY", unit: MMOL_L, precision: 0,
    syn: ["Anion gap", "AG", "AGAP"],
    calc: { name: "Anion gap = Na - (Cl + CO2)", expr: "NA - (CL + CO2)", formulaVersion: "1", inputs: [{ role: "NA", code: "NA_SERPL", unit: "mmol/L" }, { role: "CL", code: "CL_SERPL", unit: "mmol/L" }, { role: "CO2", code: "CO2_SERPL", unit: "mmol/L" }] } },
  { code: "BUNCREAT_RATIO", name: "BUN/Creatinine Ratio (calculated)", short: "BUN/Creatinine Ratio", type: "CALCULATED", order: "RESULT_ONLY", domain: "CHEMISTRY", sub: "Renal",
    comp: "Urea nitrogen/Creatinine", prop: "MRto", sys: "Ser/Plas", scale: "Qn", method: "Calculated", loinc: ["3097-3", "Urea nitrogen/Creatinine [Mass Ratio] in Serum or Plasma"], loincVerified: true,
    result: "RATIO", unit: ["{ratio}", "ratio"], precision: 0,
    syn: ["BUN/creatinine ratio", "BUN creat ratio", "Urea creatinine ratio"],
    calc: { name: "BUN / Creatinine", expr: "BUN / SCR", formulaVersion: "1", inputs: [{ role: "BUN", code: "BUN_SERPL", unit: "mg/dL" }, { role: "SCR", code: "CREAT_SERPL", unit: "mg/dL" }] } },
  { code: "UACR_UR", name: "Albumin/Creatinine Ratio, Urine", short: "Urine ACR", type: "CALCULATED", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Albumin/Creatinine", prop: "MRto", sys: "Urine", scale: "Qn", loinc: ["9318-7", "Albumin/Creatinine [Mass Ratio] in Urine"],
    cdisc: ["ALBCREAT", "Albumin/Creatinine"], result: "RATIO", unit: ["mg/g{creat}", "mg/g creatinine"], precision: 0, spec: "URINE",
    syn: ["Urine ACR", "UACR", "Microalbumin creatinine ratio", "Albumin creatinine ratio", "ACR"],
    calc: { name: "Urine albumin / urine creatinine", expr: "UALB * 1000 / UCR", formulaVersion: "1", inputs: [{ role: "UALB", code: "MALB_UR", unit: "mg/dL" }, { role: "UCR", code: "CREAT_UR", unit: "mg/dL" }] } },
  { code: "MALB_UR", name: "Microalbumin, Urine", short: "Urine Microalbumin", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Microalbumin", prop: "MCnc", sys: "Urine", scale: "Qn", loinc: ["14957-5", "Microalbumin [Mass/volume] in Urine"],
    cdisc: ["MALB", "Microalbumin"], result: "QUANTITY", unit: MG_DL, precision: 1, spec: "URINE",
    syn: ["Microalbumin", "Urine albumin", "Urine microalbumin"] },
  { code: "PROT_UR24", name: "Protein, 24-Hour Urine", short: "24h Urine Protein", type: "ANALYTE", order: "BOTH", domain: "CHEMISTRY", sub: "Renal",
    comp: "Protein", prop: "MRat", time: "24H", sys: "Urine", scale: "Qn", loinc: ["2889-4", "Protein [Mass/time] in 24 hour Urine"],
    cdisc: ["PROT", "Protein"], result: "QUANTITY", unit: ["mg/(24.h)", "mg/24h"], precision: 0, spec: "URINE_24H",
    syn: ["24 hour urine protein", "24h protein", "Urine protein 24 hr", "Proteinuria quantitative"] },
];

// ---------------------------------------------------------------------------
// ENDOCRINOLOGY / DIABETES
// ---------------------------------------------------------------------------
const endocrine: TestDef[] = [
  { code: "HBA1C_BLD", name: "Hemoglobin A1c, Whole Blood", short: "HbA1c", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Diabetes",
    comp: "Hemoglobin A1c/Hemoglobin.total", prop: "MFr", sys: "Bld", scale: "Qn", loinc: ["4548-4", "Hemoglobin A1c/Hemoglobin.total in Blood"],
    cdisc: ["HBA1C", "Hemoglobin A1C"], result: "QUANTITY", unit: ["%", "%"], altUnits: [["mmol/mol", "mmol/mol"]], precision: 1, spec: "EDTA",
    syn: ["HbA1c", "A1c", "Hemoglobin A1c", "Glycated hemoglobin", "Glycohemoglobin", "Haemoglobin A1c", "3 month sugar test", "Average blood sugar"],
    usage: [["STUDY", "STUDY-DM-2201", "Phase III type 2 diabetes study (synthetic)"], ["KIT", "KIT-DM-SCREEN", "Diabetes screening kit (synthetic)"]] },
  { code: "INSULIN_SERPL", name: "Insulin, Serum or Plasma", short: "Insulin", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Diabetes",
    comp: "Insulin", prop: "ACnc", sys: "Ser/Plas", scale: "Qn", loinc: ["20448-7", "Insulin [Units/volume] in Serum or Plasma"],
    cdisc: ["INSULIN", "Insulin"], result: "QUANTITY", unit: ["u[IU]/mL", "uIU/mL"], precision: 1, spec: "FASTING_SERPL",
    syn: ["Insulin", "Fasting insulin", "Serum insulin"] },
  { code: "TSH_SERPL", name: "Thyroid Stimulating Hormone, Serum or Plasma", short: "TSH", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Thyroid",
    comp: "Thyrotropin", prop: "ACnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3016-3", "Thyrotropin [Units/volume] in Serum or Plasma"],
    cdisc: ["TSH", "Thyrotropin"], result: "QUANTITY", unit: ["m[IU]/L", "mIU/L"], precision: 2, spec: "SER",
    syn: ["TSH", "Thyrotropin", "Thyroid stimulating hormone", "Thyroid test"],
    versions: [
      { v: "1.0", status: "SUPERSEDED", from: "2021-01-01", to: "2023-12-31", change: "NEW", summary: "Initial publication (2nd generation assay)." },
      { v: "2.0", status: "SUPERSEDED", from: "2024-01-01", to: "2025-09-30", change: "MATERIAL", summary: "3rd generation assay; precision to 2 decimals." },
      { v: "2.1", status: "PUBLISHED", from: "2025-10-01", change: "NON_MATERIAL", summary: "Corrected description; added synonyms.", extraSyn: ["Thyroid screen"] },
    ] },
  { code: "FT4_SERPL", name: "Thyroxine, Free (Free T4), Serum or Plasma", short: "Free T4", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Thyroid",
    comp: "Thyroxine.free", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3024-7", "Thyroxine (T4) free [Mass/volume] in Serum or Plasma"],
    cdisc: ["T4FR", "Free Thyroxine"], result: "QUANTITY", unit: ["ng/dL", "ng/dL"], precision: 2, spec: "SER",
    syn: ["Free T4", "FT4", "Free thyroxine", "T4 free"] },
  { code: "T3_SERPL", name: "Triiodothyronine, Total (T3), Serum or Plasma", short: "Total T3", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Thyroid",
    comp: "Triiodothyronine", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["3053-6", "Triiodothyronine (T3) [Mass/volume] in Serum or Plasma"],
    cdisc: ["T3", "Triiodothyronine"], result: "QUANTITY", unit: ["ng/dL", "ng/dL"], precision: 0, spec: "SER",
    syn: ["T3", "Total T3", "Triiodothyronine"] },
  { code: "CORT_SERPL", name: "Cortisol, Serum or Plasma", short: "Cortisol", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Adrenal",
    comp: "Cortisol", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2143-6", "Cortisol [Mass/volume] in Serum or Plasma"],
    cdisc: ["CORTISOL", "Cortisol"], result: "QUANTITY", unit: ["ug/dL", "ug/dL"], precision: 1, spec: "SER",
    syn: ["Cortisol", "Serum cortisol", "AM cortisol", "Stress hormone"] },
  { code: "PSA_SERPL", name: "Prostate Specific Antigen, Total, Serum or Plasma", short: "PSA", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Tumor markers",
    comp: "Prostate specific Ag", prop: "MCnc", sys: "Ser/Plas", scale: "Qn", loinc: ["2857-1", "Prostate specific Ag [Mass/volume] in Serum or Plasma"],
    cdisc: ["PSA", "Prostate Specific Antigen"], result: "QUANTITY", unit: ["ng/mL", "ng/mL"], precision: 2, spec: "SER",
    syn: ["PSA", "Prostate specific antigen", "Total PSA"] },
  { code: "CA125_SERPL", name: "Cancer Antigen 125, Serum or Plasma", short: "CA-125", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Tumor markers",
    comp: "Cancer Ag 125", prop: "ACnc", sys: "Ser/Plas", scale: "Qn", loinc: ["10334-1", "Cancer Ag 125 [Units/volume] in Serum or Plasma"],
    cdisc: ["CA125", "Cancer Antigen 125"], result: "QUANTITY", unit: ["U/mL", "U/mL"], precision: 1, spec: "SER",
    syn: ["CA-125", "CA 125", "Ovarian cancer marker"],
    issues: ["AMBIGUITY_TEST: 'CA' alone means Calcium; 'CA 125' means this tumor marker."] },
  { code: "HCG_SERPL", name: "hCG, Beta Subunit, Quantitative, Serum or Plasma", short: "hCG Quantitative", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Reproductive",
    comp: "Choriogonadotropin.beta subunit", prop: "ACnc", sys: "Ser/Plas", scale: "Qn", loinc: ["21198-7", "Choriogonadotropin.beta subunit [Units/volume] in Serum or Plasma"],
    cdisc: ["HCGB", "Beta HCG"], result: "QUANTITY", unit: ["m[IU]/mL", "mIU/mL"], precision: 0, spec: "SER",
    syn: ["Beta hCG", "Quantitative hCG", "Serum pregnancy test", "bHCG"] },
  { code: "HCG_UR_QL", name: "hCG, Qualitative, Urine", short: "Urine Pregnancy Test", type: "ANALYTE", order: "BOTH", domain: "ENDOCRINOLOGY", sub: "Reproductive",
    comp: "Choriogonadotropin", prop: "PrThr", sys: "Urine", scale: "Ord", loinc: ["2106-3", "Choriogonadotropin (pregnancy test) [Presence] in Urine"],
    cdisc: ["HCG", "Choriogonadotropin"], result: "CODED", unit: undefined, valueSet: "VS_POS_NEG", spec: "URINE",
    syn: ["Urine pregnancy test", "UPT", "Urine hCG", "Pregnancy test urine"] },
];

// ---------------------------------------------------------------------------
// HEMATOLOGY / COAGULATION
// ---------------------------------------------------------------------------
const hematology: TestDef[] = [
  { code: "HGB_BLD", name: "Hemoglobin, Whole Blood", short: "Hemoglobin", type: "ANALYTE", order: "BOTH", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Hemoglobin", prop: "MCnc", sys: "Bld", scale: "Qn", loinc: ["718-7", "Hemoglobin [Mass/volume] in Blood"], loincVerified: true,
    cdisc: ["HGB", "Hemoglobin"], result: "QUANTITY", unit: G_DL, altUnits: [["g/L", "g/L"]], precision: 1, spec: "EDTA",
    syn: ["Hemoglobin", "Hgb", "Hb", "Haemoglobin"] },
  { code: "HCT_BLD", name: "Hematocrit, Whole Blood", short: "Hematocrit", type: "ANALYTE", order: "BOTH", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Hematocrit", prop: "VFr", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["4544-3", "Hematocrit [Volume Fraction] of Blood by Automated count"],
    cdisc: ["HCT", "Hematocrit"], result: "QUANTITY", unit: ["%", "%"], precision: 1, spec: "EDTA",
    syn: ["Hematocrit", "Hct", "PCV", "Packed cell volume", "Haematocrit"] },
  { code: "WBC_BLD", name: "White Blood Cell Count, Whole Blood", short: "WBC", type: "ANALYTE", order: "BOTH", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Leukocytes", prop: "NCnc", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["6690-2", "Leukocytes [#/volume] in Blood by Automated count"],
    cdisc: ["WBC", "Leukocytes"], result: "QUANTITY", unit: ["10*3/uL", "x10^3/uL"], precision: 1, spec: "EDTA",
    syn: ["WBC", "White count", "Leukocyte count", "White blood cells"] },
  { code: "RBC_BLD", name: "Red Blood Cell Count, Whole Blood", short: "RBC", type: "ANALYTE", order: "BOTH", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Erythrocytes", prop: "NCnc", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["789-8", "Erythrocytes [#/volume] in Blood by Automated count"],
    cdisc: ["RBC", "Erythrocytes"], result: "QUANTITY", unit: ["10*6/uL", "x10^6/uL"], precision: 2, spec: "EDTA",
    syn: ["RBC", "Red count", "Erythrocyte count", "Red blood cells"] },
  { code: "PLT_BLD", name: "Platelet Count, Whole Blood", short: "Platelets", type: "ANALYTE", order: "BOTH", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Platelets", prop: "NCnc", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["777-3", "Platelets [#/volume] in Blood by Automated count"],
    cdisc: ["PLAT", "Platelets"], result: "QUANTITY", unit: ["10*3/uL", "x10^3/uL"], precision: 0, spec: "EDTA",
    syn: ["Platelets", "PLT", "Platelet count", "Thrombocytes"] },
  { code: "MCV_BLD", name: "Mean Corpuscular Volume", short: "MCV", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Erythrocyte mean corpuscular volume", prop: "EntVol", sys: "RBC", scale: "Qn", method: "Automated count", loinc: ["787-2", "MCV [Entitic volume] by Automated count"],
    cdisc: ["MCV", "Ery. Mean Corpuscular Volume"], result: "QUANTITY", unit: ["fL", "fL"], precision: 1, spec: "EDTA",
    syn: ["MCV", "Mean cell volume", "Mean corpuscular volume"] },
  { code: "MCH_BLD", name: "Mean Corpuscular Hemoglobin", short: "MCH", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Erythrocyte mean corpuscular hemoglobin", prop: "EntMass", sys: "RBC", scale: "Qn", method: "Automated count", loinc: ["785-6", "MCH [Entitic mass] by Automated count"],
    cdisc: ["MCH", "Ery. Mean Corpuscular Hemoglobin"], result: "QUANTITY", unit: ["pg", "pg"], precision: 1, spec: "EDTA",
    syn: ["MCH", "Mean cell hemoglobin"] },
  { code: "MCHC_BLD", name: "Mean Corpuscular Hemoglobin Concentration", short: "MCHC", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Erythrocyte mean corpuscular hemoglobin concentration", prop: "MCnc", sys: "RBC", scale: "Qn", method: "Automated count", loinc: ["786-4", "MCHC [Mass/volume] by Automated count"],
    cdisc: ["MCHC", "Ery. Mean Corpuscular HGB Concentration"], result: "QUANTITY", unit: G_DL, precision: 1, spec: "EDTA",
    syn: ["MCHC", "Mean cell hemoglobin concentration"] },
  { code: "RDW_BLD", name: "Red Cell Distribution Width", short: "RDW", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "CBC",
    comp: "Erythrocyte distribution width", prop: "Ratio", sys: "RBC", scale: "Qn", method: "Automated count", loinc: ["788-0", "Erythrocyte distribution width [Ratio] by Automated count"],
    cdisc: ["RDW", "Erythrocytes Distribution Width"], result: "QUANTITY", unit: ["%", "%"], precision: 1, spec: "EDTA",
    syn: ["RDW", "RDW-CV", "Red cell distribution width"] },
  { code: "NEUT_PCT_BLD", name: "Neutrophils/100 Leukocytes", short: "Neutrophils %", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "Differential",
    comp: "Neutrophils/100 leukocytes", prop: "NFr", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["770-8", "Neutrophils/100 leukocytes in Blood by Automated count"],
    cdisc: ["NEUTLE", "Neutrophils/Leukocytes"], result: "QUANTITY", unit: ["%", "%"], precision: 1, spec: "EDTA",
    syn: ["Neutrophils percent", "Neut %", "Segs", "Polys"] },
  { code: "LYMPH_PCT_BLD", name: "Lymphocytes/100 Leukocytes", short: "Lymphocytes %", type: "ANALYTE", order: "RESULT_ONLY", domain: "HEMATOLOGY", sub: "Differential",
    comp: "Lymphocytes/100 leukocytes", prop: "NFr", sys: "Bld", scale: "Qn", method: "Automated count", loinc: ["736-9", "Lymphocytes/100 leukocytes in Blood by Automated count"],
    cdisc: ["LYMLE", "Lymphocytes/Leukocytes"], result: "QUANTITY", unit: ["%", "%"], precision: 1, spec: "EDTA",
    syn: ["Lymphocytes percent", "Lymph %", "Lymphs"] },
  { code: "PT_PPP", name: "Prothrombin Time", short: "PT", type: "ANALYTE", order: "BOTH", domain: "COAGULATION", sub: "Routine coagulation",
    comp: "Coagulation tissue factor induced", prop: "Time", sys: "PPP", scale: "Qn", method: "Coagulation assay", loinc: ["5902-2", "Prothrombin time (PT)"],
    cdisc: ["PT", "Prothrombin Time"], result: "QUANTITY", unit: ["s", "seconds"], precision: 1, spec: "CITRATE",
    syn: ["PT", "Prothrombin time", "Pro time", "Clotting time PT"] },
  { code: "INR_PPP", name: "INR (International Normalized Ratio)", short: "INR", type: "CALCULATED", order: "BOTH", domain: "COAGULATION", sub: "Routine coagulation",
    comp: "Coagulation tissue factor induced.INR", prop: "RelTime", sys: "PPP", scale: "Qn", method: "Coagulation assay", loinc: ["6301-6", "INR in Platelet poor plasma by Coagulation assay"],
    cdisc: ["INR", "Prothrombin Intl. Normalized Ratio"], result: "RATIO", unit: ["{INR}", "INR"], precision: 1, spec: "CITRATE",
    syn: ["INR", "International normalized ratio", "PT INR", "Warfarin monitoring"],
    calc: { name: "INR = (PT patient / PT mean normal) ^ ISI", expr: "(PT / MNPT) ^ ISI", formulaVersion: "1", inputs: [{ role: "PT", code: "PT_PPP", unit: "s" }, { role: "MNPT" }, { role: "ISI" }] } },
  { code: "APTT_PPP", name: "Activated Partial Thromboplastin Time", short: "aPTT", type: "ANALYTE", order: "BOTH", domain: "COAGULATION", sub: "Routine coagulation",
    comp: "Coagulation surface induced", prop: "Time", sys: "PPP", scale: "Qn", method: "Coagulation assay", loinc: ["3173-2", "aPTT in Blood by Coagulation assay"],
    cdisc: ["APTT", "Activated Partial Thromboplastin Time"], result: "QUANTITY", unit: ["s", "seconds"], precision: 1, spec: "CITRATE",
    syn: ["aPTT", "PTT", "Partial thromboplastin time", "Heparin monitoring"] },
  { code: "FIB_PPP", name: "Fibrinogen, Plasma", short: "Fibrinogen", type: "ANALYTE", order: "BOTH", domain: "COAGULATION", sub: "Routine coagulation",
    comp: "Fibrinogen", prop: "MCnc", sys: "PPP", scale: "Qn", method: "Coagulation assay", loinc: ["3255-7", "Fibrinogen [Mass/volume] in Platelet poor plasma by Coagulation assay"],
    cdisc: ["FIBRINO", "Fibrinogen"], result: "QUANTITY", unit: MG_DL, precision: 0, spec: "CITRATE",
    syn: ["Fibrinogen", "Clauss fibrinogen", "Factor I"] },
  { code: "DDIMER_PPP", name: "D-Dimer, Plasma", short: "D-Dimer", type: "ANALYTE", order: "BOTH", domain: "COAGULATION", sub: "Fibrinolysis",
    comp: "Fibrin D-dimer FEU", prop: "MCnc", sys: "PPP", scale: "Qn", loinc: ["48065-7", "Fibrin D-dimer FEU [Mass/volume] in Platelet poor plasma"],
    cdisc: ["DDIMER", "D-Dimer"], result: "QUANTITY", unit: ["ug/mL{FEU}", "ug/mL FEU"], precision: 2, spec: "CITRATE",
    syn: ["D-dimer", "DDimer", "Fibrin degradation", "Clot marker"] },
];

// ---------------------------------------------------------------------------
// URINALYSIS (qualitative / ordinal) and IMMUNOLOGY / MICROBIOLOGY (coded)
// ---------------------------------------------------------------------------
const urinalysis: TestDef[] = [
  { code: "UA_PH", name: "pH, Urine (test strip)", short: "Urine pH", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "pH", prop: "LsCnc", sys: "Urine", scale: "Qn", method: "Test strip", loinc: ["5803-2", "pH of Urine by Test strip"],
    cdisc: ["PH", "pH"], result: "QUANTITY", unit: ["[pH]", "pH"], precision: 1, spec: "URINE", syn: ["Urine pH", "UpH"] },
  { code: "UA_SG", name: "Specific Gravity, Urine (test strip)", short: "Urine Specific Gravity", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Specific gravity", prop: "RelDen", sys: "Urine", scale: "Qn", method: "Test strip", loinc: ["5811-5", "Specific gravity of Urine by Test strip"],
    cdisc: ["SPGRAV", "Specific Gravity"], result: "QUANTITY", unit: ["1", "(unitless)"], precision: 3, spec: "URINE", syn: ["Specific gravity", "SG", "USG"] },
  { code: "UA_PROT", name: "Protein, Urine (test strip)", short: "Urine Protein (dipstick)", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Protein", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["20454-5", "Protein [Presence] in Urine by Test strip"],
    cdisc: ["PROT", "Protein"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Urine protein dipstick", "Proteinuria", "UPRO"] },
  { code: "UA_GLUC", name: "Glucose, Urine (test strip)", short: "Urine Glucose (dipstick)", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Glucose", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["25428-4", "Glucose [Presence] in Urine by Test strip"],
    cdisc: ["GLUC", "Glucose"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Urine glucose dipstick", "Urine sugar dip", "Glucosuria"] },
  { code: "UA_KET", name: "Ketones, Urine (test strip)", short: "Urine Ketones", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Ketones", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["2514-8", "Ketones [Presence] in Urine by Test strip"],
    cdisc: ["KETONES", "Ketones"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Urine ketones", "Ketonuria", "Acetone urine"] },
  { code: "UA_BLD", name: "Blood (Hemoglobin), Urine (test strip)", short: "Urine Blood", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Hemoglobin", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["5794-3", "Hemoglobin [Presence] in Urine by Test strip"],
    cdisc: ["OCCBLD", "Occult Blood"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Urine blood", "Hematuria dipstick", "Occult blood urine"] },
  { code: "UA_LE", name: "Leukocyte Esterase, Urine (test strip)", short: "Leukocyte Esterase", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Leukocyte esterase", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["5799-2", "Leukocyte esterase [Presence] in Urine by Test strip"],
    cdisc: ["LEUKASE", "Leukocyte Esterase"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Leukocyte esterase", "LE", "Urine leukocytes"] },
  { code: "UA_NIT", name: "Nitrite, Urine (test strip)", short: "Urine Nitrite", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Nitrite", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["5802-4", "Nitrite [Presence] in Urine by Test strip"],
    cdisc: ["NITRITE", "Nitrite"], result: "CODED", valueSet: "VS_POS_NEG", spec: "URINE", syn: ["Nitrite", "Urine nitrite", "UTI nitrite"] },
  { code: "UA_BILI", name: "Bilirubin, Urine (test strip)", short: "Urine Bilirubin", type: "ANALYTE", order: "RESULT_ONLY", domain: "URINALYSIS", sub: "Dipstick",
    comp: "Bilirubin", prop: "PrThr", sys: "Urine", scale: "Ord", method: "Test strip", loinc: ["5770-3", "Bilirubin.total [Presence] in Urine by Test strip"],
    cdisc: ["BILI", "Bilirubin"], result: "CODED", valueSet: "VS_NEG_TRACE_1_4PLUS", spec: "URINE", syn: ["Urine bilirubin", "Bilirubinuria"] },
];

const immunoMicro: TestDef[] = [
  { code: "HBSAG_SER", name: "Hepatitis B Surface Antigen, Serum", short: "HBsAg", type: "ANALYTE", order: "BOTH", domain: "IMMUNOLOGY", sub: "Infectious serology",
    comp: "Hepatitis B virus surface Ag", prop: "PrThr", sys: "Ser", scale: "Ord", method: "Immunoassay", loinc: ["5196-1", "Hepatitis B virus surface Ag [Presence] in Serum by Immunoassay"],
    cdisc: ["HBSAG", "Hepatitis B Virus Surface Antigen"], result: "CODED", valueSet: "VS_REACTIVE_NONREACTIVE", spec: "SER",
    syn: ["HBsAg", "Hep B surface antigen", "Hepatitis B antigen"] },
  { code: "HCVAB_SERPL", name: "Hepatitis C Virus Antibody, Serum or Plasma", short: "HCV Antibody", type: "ANALYTE", order: "BOTH", domain: "IMMUNOLOGY", sub: "Infectious serology",
    comp: "Hepatitis C virus Ab", prop: "PrThr", sys: "Ser/Plas", scale: "Ord", method: "Immunoassay", loinc: ["13955-0", "Hepatitis C virus Ab [Presence] in Serum or Plasma by Immunoassay"],
    cdisc: ["HCAB", "Hepatitis C Virus Antibody"], result: "CODED", valueSet: "VS_REACTIVE_NONREACTIVE", spec: "SERPL",
    syn: ["HCV antibody", "Hep C antibody", "Anti-HCV"] },
  { code: "HIV12AGAB_SERPL", name: "HIV-1/2 Antigen and Antibody Screen, Serum or Plasma", short: "HIV Ag/Ab Screen", type: "ANALYTE", order: "BOTH", domain: "IMMUNOLOGY", sub: "Infectious serology",
    comp: "HIV 1+2 Ab+HIV1 p24 Ag", prop: "PrThr", sys: "Ser/Plas", scale: "Ord", method: "Immunoassay", loinc: ["56888-1", "HIV 1+2 Ab+HIV1 p24 Ag [Presence] in Serum or Plasma by Immunoassay"],
    cdisc: ["HIV12AB", "HIV-1/2 Antibody"], result: "CODED", valueSet: "VS_REACTIVE_NONREACTIVE", spec: "SERPL",
    syn: ["HIV screen", "HIV 4th generation", "HIV Ag/Ab combo", "HIV test"] },
  { code: "RF_SERPL", name: "Rheumatoid Factor, Serum or Plasma", short: "Rheumatoid Factor", type: "ANALYTE", order: "BOTH", domain: "IMMUNOLOGY", sub: "Autoimmune",
    comp: "Rheumatoid factor", prop: "ACnc", sys: "Ser/Plas", scale: "Qn", loinc: ["11572-5", "Rheumatoid factor [Units/volume] in Serum or Plasma"],
    cdisc: ["RF", "Rheumatoid Factor"], result: "QUANTITY", unit: ["[IU]/mL", "IU/mL"], precision: 0, spec: "SER",
    syn: ["Rheumatoid factor", "RF", "RA factor"] },
  { code: "UCX_UR", name: "Culture, Urine (Bacteria identified)", short: "Urine Culture", type: "ANALYTE", order: "BOTH", domain: "MICROBIOLOGY", sub: "Bacteriology",
    comp: "Bacteria identified", prop: "Prid", sys: "Urine", scale: "Nom", method: "Culture", loinc: ["630-4", "Bacteria identified in Urine by Culture"],
    cdisc: ["MICROORG", "Microorganism"], result: "CODED", valueSet: "VS_ORGANISM_SNOMED", spec: "URINE",
    syn: ["Urine culture", "UCx", "Urine C&S", "UTI culture"] },
  { code: "SARSCOV2_RNA", name: "SARS-CoV-2 RNA, Respiratory (NAA)", short: "SARS-CoV-2 PCR", type: "ANALYTE", order: "BOTH", domain: "MICROBIOLOGY", sub: "Virology",
    comp: "SARS coronavirus 2 RNA", prop: "PrThr", sys: "Respiratory", scale: "Ord", method: "NAA with probe detection", loinc: ["94500-6", "SARS-CoV-2 (COVID-19) RNA [Presence] in Respiratory system specimen by NAA with probe detection"],
    cdisc: ["SARSCOV2", "SARS-CoV-2"], result: "CODED", valueSet: "VS_DETECTED_NOTDETECTED", spec: "SWAB_NP",
    syn: ["COVID PCR", "SARS-CoV-2 PCR", "Coronavirus test", "COVID-19 RNA"] },
];

// ---------------------------------------------------------------------------
// PANELS (orderable) - components reference other codes. Nested panel allowed (max 3 levels).
// ---------------------------------------------------------------------------
const panels: TestDef[] = [
  { code: "BMP_SERPL", name: "Basic Metabolic Panel", short: "BMP", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Basic metabolic 2000 panel", sys: "Ser/Plas", scale: "Nar", loinc: ["24321-2", "Basic metabolic 2000 panel - Serum or Plasma"],
    spec: "SERPL", syn: ["BMP", "Basic metabolic panel", "Chem 7", "Chem-8", "SMA-7"],
    components: ["GLUC_SERPL", "BUN_SERPL", "CREAT_SERPL", "NA_SERPL", "K_SERPL", "CL_SERPL", "CO2_SERPL", "CA_SERPL", "EGFR_CKDEPI21", "AGAP_SERPL"] },
  { code: "CMP_SERPL", name: "Comprehensive Metabolic Panel", short: "CMP", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Comprehensive metabolic 2000 panel", sys: "Ser/Plas", scale: "Nar", loinc: ["24323-8", "Comprehensive metabolic 2000 panel - Serum or Plasma"], loincVerified: true,
    spec: "SERPL", syn: ["CMP", "Comprehensive metabolic panel", "Chem 14", "CMP-14", "Metabolic panel 14", "SMA-12"],
    components: ["GLUC_SERPL", "BUN_SERPL", "CREAT_SERPL", "BUNCREAT_RATIO", "NA_SERPL", "K_SERPL", "CL_SERPL", "CO2_SERPL", "CA_SERPL", "PROT_SERPL", "ALB_SERPL", "GLOB_SERPL", "AG_RATIO_SERPL", "BILI_T_SERPL", "ALP_SERPL", "AST_SERPL", "ALT_SERPL", "EGFR_CKDEPI21"],
    usage: [["STUDY", "STUDY-DM-2201", "Phase III type 2 diabetes study (synthetic)"], ["STUDY", "STUDY-ONC-1042", "Oncology safety study (synthetic)"], ["KIT", "KIT-SAFETY-01", "Standard safety labs kit (synthetic)"]] },
  { code: "HEPATIC_SERPL", name: "Hepatic Function Panel", short: "Hepatic Panel", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Hepatic function 2000 panel", sys: "Ser/Plas", scale: "Nar", loinc: ["24325-3", "Hepatic function 2000 panel - Serum or Plasma"], loincVerified: true,
    spec: "SERPL", syn: ["Liver panel", "LFT", "Liver function tests", "Hepatic function panel"],
    components: ["PROT_SERPL", "ALB_SERPL", "BILI_T_SERPL", "BILI_D_SERPL", "ALP_SERPL", "AST_SERPL", "ALT_SERPL"] },
  { code: "RENAL_SERPL", name: "Renal Function Panel (legacy)", short: "Renal Panel (legacy)", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Renal function 2000 panel", sys: "Ser/Plas", scale: "Nar", loinc: ["24362-6", "Renal function 2000 panel - Serum or Plasma"],
    spec: "SERPL", syn: ["Renal panel", "Kidney panel", "Renal function panel"],
    components: ["GLUC_SERPL", "BUN_SERPL", "CREAT_SERPL", "NA_SERPL", "K_SERPL", "CL_SERPL", "CO2_SERPL", "CA_SERPL", "ALB_SERPL", "PHOS_SERPL", "EGFR_CKDEPI09"],
    issues: ["PANEL_WITH_RETIRED_COMPONENT: still references retired EGFR_CKDEPI09 - validation should raise BLOCKER for new use."] },
  { code: "LIPID_SERPL", name: "Lipid Panel", short: "Lipid Panel", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Lipid 1996 panel", sys: "Ser/Plas", scale: "Nar", loinc: ["24331-1", "Lipid 1996 panel - Serum or Plasma"],
    spec: "FASTING_SERPL", syn: ["Lipid panel", "Lipid profile", "Cholesterol panel", "Fasting lipids", "Lipids"],
    components: ["CHOL_SERPL", "TRIG_SERPL", "HDL_SERPL", "LDL_CALC_SERPL", "NONHDL_SERPL"],
    usage: [["STUDY", "STUDY-CV-3307", "Cardiometabolic outcomes study (synthetic)"]] },
  { code: "IRON_PANEL_SER", name: "Iron Panel", short: "Iron Panel", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Panels",
    comp: "Iron and Iron binding capacity panel", sys: "Ser/Plas", scale: "Nar", loinc: ["50190-8", "Iron and Iron binding capacity panel - Serum or Plasma"],
    spec: "SER", syn: ["Iron panel", "Iron studies", "Anemia iron workup"],
    components: ["IRON_SERPL", "TIBC_SERPL", "FERR_SERPL"] },
  { code: "THYROID_PANEL", name: "Thyroid Panel (TSH + Free T4)", short: "Thyroid Panel", type: "PANEL", order: "ORDERABLE", domain: "ENDOCRINOLOGY", sub: "Panels",
    comp: "Thyroid panel", sys: "Ser/Plas", scale: "Nar",
    spec: "SER", syn: ["Thyroid panel", "Thyroid function tests", "TFT"],
    components: ["TSH_SERPL", "FT4_SERPL"],
    issues: ["MISSING_STANDARD: panel has no LOINC order code mapped (exemption reason not documented)."] },
  { code: "CBC_BLD", name: "Complete Blood Count", short: "CBC", type: "PANEL", order: "ORDERABLE", domain: "HEMATOLOGY", sub: "Panels",
    comp: "CBC panel", sys: "Bld", scale: "Nar", method: "Automated count", loinc: ["58410-2", "CBC panel - Blood by Automated count"],
    spec: "EDTA", syn: ["CBC", "Complete blood count", "Full blood count", "FBC", "Hemogram", "Blood count"],
    components: ["WBC_BLD", "RBC_BLD", "HGB_BLD", "HCT_BLD", "MCV_BLD", "MCH_BLD", "MCHC_BLD", "RDW_BLD", "PLT_BLD"],
    usage: [["STUDY", "STUDY-ONC-1042", "Oncology safety study (synthetic)"], ["KIT", "KIT-SAFETY-01", "Standard safety labs kit (synthetic)"]] },
  { code: "CBC_DIFF_BLD", name: "Complete Blood Count with Differential", short: "CBC w/ Diff", type: "PANEL", order: "ORDERABLE", domain: "HEMATOLOGY", sub: "Panels",
    comp: "CBC W Auto Differential panel", sys: "Bld", scale: "Nar", method: "Automated count", loinc: ["57021-8", "CBC W Auto Differential panel - Blood"],
    spec: "EDTA", syn: ["CBC with differential", "CBC w diff", "CBC/diff", "CBC and differential", "Full blood count with differential"],
    components: ["CBC_BLD", "NEUT_PCT_BLD", "LYMPH_PCT_BLD"] },
  { code: "COAG_PANEL", name: "Coagulation Panel (PT/INR, aPTT)", short: "Coag Panel", type: "PANEL", order: "ORDERABLE", domain: "COAGULATION", sub: "Panels",
    comp: "Coagulation panel", sys: "PPP", scale: "Nar",
    spec: "CITRATE", syn: ["Coag panel", "PT/PTT", "Coagulation screen", "Clotting panel"],
    components: ["PT_PPP", "INR_PPP", "APTT_PPP"] },
  { code: "UA_DIP_PANEL", name: "Urinalysis, Dipstick Panel", short: "Urinalysis (dipstick)", type: "PANEL", order: "ORDERABLE", domain: "URINALYSIS", sub: "Panels",
    comp: "Urinalysis macro (dipstick) panel", sys: "Urine", scale: "Nar", loinc: ["24357-6", "Urinalysis macro (dipstick) panel - Urine"],
    spec: "URINE", syn: ["Urinalysis", "UA", "Urine dipstick", "Urine test", "Routine urinalysis"],
    components: ["UA_PH", "UA_SG", "UA_PROT", "UA_GLUC", "UA_KET", "UA_BLD", "UA_LE", "UA_NIT", "UA_BILI"] },
  { code: "SAFETY_SCREEN", name: "Clinical Trial Safety Screen (synthetic composite)", short: "Safety Screen", type: "PANEL", order: "ORDERABLE", domain: "CHEMISTRY", sub: "Study panels",
    comp: "Safety screen panel", sys: "Ser/Plas+Bld+Urine", scale: "Nar",
    spec: "SERPL", syn: ["Safety labs", "Screening labs", "Safety panel", "Study screening panel"],
    components: ["CMP_SERPL", "CBC_DIFF_BLD", "UA_DIP_PANEL", "HBA1C_BLD"],
    usage: [["STUDY", "STUDY-ONC-1042", "Oncology safety study (synthetic)"], ["STUDY", "STUDY-IM-5520", "Immunology phase II study (synthetic)"]],
    issues: ["NESTED_PANEL: 3 levels deep (Safety Screen > CBC w/ Diff > CBC > analytes) - at the configured max."] },
  { code: "DIABETES_PANEL", name: "Diabetes Monitoring Panel", short: "Diabetes Panel", type: "PANEL", order: "ORDERABLE", domain: "ENDOCRINOLOGY", sub: "Panels",
    comp: "Diabetes tracking panel", sys: "Ser/Plas+Bld+Urine", scale: "Nar", loinc: ["55399-0", "Diabetes tracking panel"],
    spec: "SERPL", syn: ["Diabetes panel", "Diabetic monitoring", "Diabetes follow-up labs"],
    components: ["GLUC_FAST_SERPL", "HBA1C_BLD", "UACR_UR", "CREAT_SERPL", "EGFR_CKDEPI21"] },
];

// ---------------------------------------------------------------------------
// Additional coverage (compact). Specimen variants, hormones, differentials, near-duplicates.
// ---------------------------------------------------------------------------
type Mini = [code: string, name: string, short: string, domain: string, sub: string, comp: string, prop: string, sys: string,
  loinc: string, loincDisp: string, cdisc: string | null, unit: [string, string], precision: number, spec: string, syn: string[]];
const mini = (m: Mini, extra: Partial<TestDef> = {}): TestDef => ({
  code: m[0], name: m[1], short: m[2], type: "ANALYTE", order: "BOTH", domain: m[3], sub: m[4],
  comp: m[5], prop: m[6], sys: m[7], scale: "Qn", loinc: [m[8], m[9]], cdisc: m[10] ? [m[10], m[2]] : undefined,
  result: "QUANTITY", unit: m[11], precision: m[12], spec: m[13], syn: m[14], ...extra,
});

const extras: TestDef[] = [
  mini(["GLUC_CSF", "Glucose, Cerebrospinal Fluid", "CSF Glucose", "CHEMISTRY", "Body fluids", "Glucose", "MCnc", "CSF", "2342-4", "Glucose [Mass/volume] in Cerebral spinal fluid", "GLUC", MG_DL, 0, "CSF", ["CSF glucose", "Spinal fluid glucose", "Glucose CSF"]]),
  mini(["GLUC_2H_OGTT", "Glucose, 2 Hour Post 75 g Glucose Load, Serum or Plasma", "2h OGTT Glucose", "CHEMISTRY", "Carbohydrate metabolism", "Glucose^2H post 75 g glucose PO", "MCnc", "Ser/Plas", "1518-0", "Glucose [Mass/volume] in Serum or Plasma --2 hours post 75 g glucose PO", "GLUC", MG_DL, 0, "NAF", ["2 hour glucose", "OGTT 2h", "2 hour OGTT", "OGTT", "Glucose tolerance 2 hour", "Glucose tolerance test", "Post load glucose"]]),
  mini(["NA_UR", "Sodium, Urine", "Urine Sodium", "CHEMISTRY", "Electrolytes", "Sodium", "SCnc", "Urine", "2955-3", "Sodium [Moles/volume] in Urine", "SODIUM", MMOL_L, 0, "URINE", ["Urine sodium", "UNa", "Urine Na"]]),
  mini(["K_UR", "Potassium, Urine", "Urine Potassium", "CHEMISTRY", "Electrolytes", "Potassium", "SCnc", "Urine", "2828-2", "Potassium [Moles/volume] in Urine", "K", MMOL_L, 0, "URINE", ["Urine potassium", "UK", "Urine K"]]),
  mini(["K_BLD", "Potassium, Whole Blood", "Whole Blood Potassium", "CHEMISTRY", "Electrolytes", "Potassium", "SCnc", "Bld", "6298-4", "Potassium [Moles/volume] in Blood", "K", MMOL_L, 1, "EDTA", ["Blood gas potassium", "Whole blood K", "POC potassium"]]),
  mini(["OSMO_SERPL", "Osmolality, Serum or Plasma", "Serum Osmolality", "CHEMISTRY", "Electrolytes", "Osmolality", "Osmol", "Ser/Plas", "2692-2", "Osmolality of Serum or Plasma", "OSMLTY", ["mosm/kg", "mOsm/kg"], 0, "SER", ["Osmolality", "Serum osmolality", "Osmo"]]),
  mini(["PREALB_SERPL", "Prealbumin, Serum or Plasma", "Prealbumin", "CHEMISTRY", "Proteins", "Prealbumin", "MCnc", "Ser/Plas", "14338-8", "Prealbumin [Mass/volume] in Serum or Plasma", "PREALB", MG_DL, 0, "SER", ["Prealbumin", "Transthyretin", "Nutrition marker"]]),
  mini(["HAPTO_SERPL", "Haptoglobin, Serum or Plasma", "Haptoglobin", "CHEMISTRY", "Proteins", "Haptoglobin", "MCnc", "Ser/Plas", "4542-7", "Haptoglobin [Mass/volume] in Serum or Plasma", "HAPTOG", MG_DL, 0, "SER", ["Haptoglobin", "HP", "Hemolysis marker"]]),
  mini(["PCT_SERPL", "Procalcitonin, Serum or Plasma", "Procalcitonin", "CHEMISTRY", "Inflammation", "Procalcitonin", "MCnc", "Ser/Plas", "33959-8", "Procalcitonin [Mass/volume] in Serum or Plasma", "PCT", ["ng/mL", "ng/mL"], 2, "SERPL", ["Procalcitonin", "PCT", "Sepsis marker"]]),
  mini(["HSTNT_SERPL", "Troponin T, Cardiac, High Sensitivity, Serum or Plasma", "hs-Troponin T", "CHEMISTRY", "Cardiac", "Troponin T.cardiac", "MCnc", "Ser/Plas", "67151-1", "Troponin T.cardiac [Mass/volume] in Serum or Plasma by High sensitivity method", "TROPONT", ["ng/L", "ng/L"], 0, "SERPL", ["hs-TnT", "High sensitivity troponin T", "hsTnT", "Troponin T", "Troponin", "hs troponin", "High sensitivity troponin"]], { method: "High sensitivity method" }),
  mini(["LH_SERPL", "Luteinizing Hormone, Serum or Plasma", "LH", "ENDOCRINOLOGY", "Reproductive", "Lutropin", "ACnc", "Ser/Plas", "10501-5", "Lutropin [Units/volume] in Serum or Plasma", "LH", ["m[IU]/mL", "mIU/mL"], 1, "SER", ["LH", "Luteinizing hormone", "Lutropin"]]),
  mini(["FSH_SERPL", "Follicle Stimulating Hormone, Serum or Plasma", "FSH", "ENDOCRINOLOGY", "Reproductive", "Follitropin", "ACnc", "Ser/Plas", "15067-2", "Follitropin [Units/volume] in Serum or Plasma", "FSH", ["m[IU]/mL", "mIU/mL"], 1, "SER", ["FSH", "Follicle stimulating hormone", "Follitropin"]]),
  mini(["E2_SERPL", "Estradiol, Serum or Plasma", "Estradiol", "ENDOCRINOLOGY", "Reproductive", "Estradiol (E2)", "MCnc", "Ser/Plas", "2243-4", "Estradiol (E2) [Mass/volume] in Serum or Plasma", "ESTRADL", ["pg/mL", "pg/mL"], 0, "SER", ["Estradiol", "E2", "Oestradiol"]]),
  mini(["TESTO_SERPL", "Testosterone, Total, Serum or Plasma", "Testosterone", "ENDOCRINOLOGY", "Reproductive", "Testosterone", "MCnc", "Ser/Plas", "2986-8", "Testosterone [Mass/volume] in Serum or Plasma", "TESTOS", ["ng/dL", "ng/dL"], 0, "SER", ["Testosterone", "Total testosterone", "Testo"]]),
  mini(["PRL_SERPL", "Prolactin, Serum or Plasma", "Prolactin", "ENDOCRINOLOGY", "Pituitary", "Prolactin", "MCnc", "Ser/Plas", "2842-3", "Prolactin [Mass/volume] in Serum or Plasma", "PROLCTN", ["ng/mL", "ng/mL"], 1, "SER", ["Prolactin", "PRL"]]),
  mini(["RETIC_PCT_BLD", "Reticulocytes/100 Erythrocytes", "Reticulocyte %", "HEMATOLOGY", "CBC", "Reticulocytes/100 erythrocytes", "NFr", "Bld", "4679-7", "Reticulocytes/100 erythrocytes in Blood", "RETIRBC", ["%", "%"], 1, "EDTA", ["Reticulocyte count", "Retic", "Retics"]]),
  mini(["ESR_BLD", "Erythrocyte Sedimentation Rate", "ESR", "HEMATOLOGY", "Inflammation", "Erythrocyte sedimentation rate", "Vel", "Bld", "4537-7", "Erythrocyte sedimentation rate by Westergren method", "ESR", ["mm/h", "mm/hr"], 0, "EDTA", ["ESR", "Sed rate", "Sedimentation rate", "Westergren"]], { method: "Westergren" }),
  mini(["EOS_PCT_BLD", "Eosinophils/100 Leukocytes", "Eosinophils %", "HEMATOLOGY", "Differential", "Eosinophils/100 leukocytes", "NFr", "Bld", "713-8", "Eosinophils/100 leukocytes in Blood by Automated count", "EOSLE", ["%", "%"], 1, "EDTA", ["Eosinophils percent", "Eos %"]], { order: "RESULT_ONLY", method: "Automated count" }),
  mini(["MONO_PCT_BLD", "Monocytes/100 Leukocytes", "Monocytes %", "HEMATOLOGY", "Differential", "Monocytes/100 leukocytes", "NFr", "Bld", "5905-5", "Monocytes/100 leukocytes in Blood by Automated count", "MONOLE", ["%", "%"], 1, "EDTA", ["Monocytes percent", "Mono %"]], { order: "RESULT_ONLY", method: "Automated count" }),
  mini(["BASO_PCT_BLD", "Basophils/100 Leukocytes", "Basophils %", "HEMATOLOGY", "Differential", "Basophils/100 leukocytes", "NFr", "Bld", "706-2", "Basophils/100 leukocytes in Blood by Automated count", "BASOLE", ["%", "%"], 1, "EDTA", ["Basophils percent", "Baso %"]], { order: "RESULT_ONLY", method: "Automated count" }),
  mini(["NEUT_ABS_BLD", "Neutrophils, Absolute Count", "Absolute Neutrophils", "HEMATOLOGY", "Differential", "Neutrophils", "NCnc", "Bld", "751-8", "Neutrophils [#/volume] in Blood by Automated count", "NEUT", ["10*3/uL", "x10^3/uL"], 2, "EDTA", ["ANC", "Absolute neutrophil count", "Neutrophil count"]], { order: "RESULT_ONLY", method: "Automated count" }),
  mini(["HBA1C_POC_BLD", "Hemoglobin A1c, Point of Care (site)", "HbA1c POC", "ENDOCRINOLOGY", "Diabetes", "Hemoglobin A1c/Hemoglobin.total", "MFr", "Bld", "4548-4", "Hemoglobin A1c/Hemoglobin.total in Blood", "HBA1C", ["%", "%"], 1, "EDTA", ["POC A1c", "Fingerstick A1c", "Rapid HbA1c"]],
    { local: true, method: "Point-of-care immunoassay", issues: ["NEAR_DUPLICATE: same semantics as HBA1C_BLD; differs only by method (POC). Related-but-different."] }),
  mini(["CHOL_SP_DUP", "Cholesterol Total Serum (Site B)", "Cholesterol (Site B)", "CHEMISTRY", "Lipids", "Cholesterol", "MCnc", "Ser/Plas", "2093-3", "Cholesterol [Mass/volume] in Serum or Plasma", "CHOL", MG_DL, 0, "SERPL", ["Chol site B", "TCHOL"]],
    { local: true, issues: ["DELIBERATE_DUPLICATE: same semantics as CHOL_SERPL, created locally at Site B."] }),
  mini(["K_SERPL_SYNCONFLICT", "Potassium Level (legacy import)", "Potassium (legacy)", "CHEMISTRY", "Electrolytes", "Potassium", "SCnc", "Ser/Plas", "2823-3", "Potassium [Moles/volume] in Serum or Plasma", "K", MMOL_L, 1, "SERPL", ["K level", "Na"]],
    { local: true, availability: "INACTIVE", replacedBy: "K_SERPL", versions: [{ v: "1.0", status: "RETIRED", availability: "INACTIVE", from: "2019-01-01", to: "2023-06-30", change: "RETIREMENT", summary: "Legacy import retired; replaced by K_SERPL." }],
      issues: ["CONFLICTING_SYNONYM: synonym 'Na' (sodium) wrongly attached to potassium record.", "RETIRED duplicate of K_SERPL."] }),
];

export const CATALOG: TestDef[] = [...chemistry, ...endocrine, ...hematology, ...urinalysis, ...immunoMicro, ...extras, ...panels];

export const VALUE_SETS: Record<string, string[]> = {
  VS_POS_NEG: ["Positive", "Negative"],
  VS_NEG_TRACE_1_4PLUS: ["Negative", "Trace", "1+", "2+", "3+", "4+"],
  VS_REACTIVE_NONREACTIVE: ["Reactive", "Non-reactive", "Indeterminate"],
  VS_DETECTED_NOTDETECTED: ["Detected", "Not detected", "Invalid"],
  VS_ORGANISM_SNOMED: ["(SNOMED CT organism concepts)"],
};
