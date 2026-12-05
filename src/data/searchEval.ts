// Search evaluation set (artifact #19). Each case states the expected recommendation and, where relevant,
// the code that must rank first (`top`) or appear in the results (`includes`).
// Run with: npm run eval
export type EvalCase = { q: string; action: string | string[]; top?: string; includes?: string[]; note: string };

export const EVAL: EvalCase[] = [
  // --- Demo scenarios
  { q: "I need a quantitative serum/plasma glucose test for a clinical study.", action: "REUSE", top: "GLUC_SERPL", note: "Scenario A - exact existing" },
  { q: "Create a blood sugar test using serum.", action: "DUPLICATE_WARNING", top: "GLUC_SERPL", note: "Scenario B - synonym near-duplicate" },
  { q: "We need an anti-Mullerian hormone test for a fertility study", action: "CREATE_NEW", note: "Scenario C - analyte not in catalog" },
  // --- Exact names / synonyms / abbreviations
  { q: "serum creatinine", action: "REUSE", top: "CREAT_SERPL", note: "synonym" },
  { q: "SCr", action: "REUSE", top: "CREAT_SERPL", note: "abbreviation" },
  { q: "HbA1c", action: "REUSE", top: "HBA1C_BLD", note: "abbreviation" },
  { q: "glycated hemoglobin", action: "REUSE", top: "HBA1C_BLD", note: "synonym" },
  { q: "the 3 month sugar test", action: "REUSE", top: "HBA1C_BLD", note: "consumer wording" },
  { q: "TSH", action: "REUSE", top: "TSH_SERPL", note: "abbreviation" },
  { q: "free T4", action: "REUSE", top: "FT4_SERPL", note: "synonym" },
  { q: "BUN", action: "REUSE", top: "BUN_SERPL", note: "abbreviation" },
  { q: "blood urea nitrogen", action: "REUSE", top: "BUN_SERPL", note: "'blood' is part of the name, not the specimen" },
  { q: "SGPT", action: "REUSE", top: "ALT_SERPL", note: "legacy name" },
  { q: "alk phos", action: "REUSE", top: "ALP_SERPL", note: "slang" },
  { q: "PT INR", action: "REUSE", top: "INR_PPP", note: "coag" },
  { q: "aPTT for heparin monitoring", action: "REUSE", top: "APTT_PPP", note: "coag" },
  { q: "D-dimer", action: "REUSE", top: "DDIMER_PPP", note: "hyphenated" },
  { q: "NT-proBNP", action: "REUSE", top: "NTPROBNP_SERPL", note: "hyphenated" },
  { q: "BNP", action: "REUSE", top: "BNP_PLAS", note: "abbreviation" },
  { q: "CA 125", action: "REUSE", top: "CA125_SERPL", note: "ambiguity with calcium" },
  { q: "total calcium in serum", action: "REUSE", top: "CA_SERPL", note: "calcium" },
  { q: "ionized calcium", action: "REUSE", top: "CA_ION_BLD", note: "distinct analyte" },
  { q: "urine pregnancy test", action: "REUSE", top: "HCG_UR_QL", note: "qualitative urine" },
  { q: "quantitative beta hCG", action: "REUSE", top: "HCG_SERPL", note: "quantitative serum" },
  { q: "covid pcr", action: "REUSE", top: "SARSCOV2_RNA", note: "micro" },
  { q: "urine culture", action: "REUSE", top: "UCX_UR", note: "micro" },
  { q: "HIV 4th generation screen", action: "REUSE", top: "HIV12AGAB_SERPL", note: "serology" },
  { q: "sed rate", action: "REUSE", top: "ESR_BLD", note: "slang" },
  // --- Panels
  { q: "comprehensive metabolic panel", action: "REUSE", top: "CMP_SERPL", note: "panel" },
  { q: "chem 7", action: "REUSE", top: "BMP_SERPL", note: "panel slang" },
  { q: "CBC with diff", action: "REUSE", top: "CBC_DIFF_BLD", note: "panel abbreviation" },
  { q: "complete blood count", action: "REUSE", top: "CBC_BLD", note: "'blood' is part of the name" },
  { q: "lipid profile for a cardiology trial", action: "REUSE", top: "LIPID_SERPL", note: "panel + context" },
  { q: "liver function tests", action: "REUSE", top: "HEPATIC_SERPL", note: "panel" },
  { q: "urinalysis", action: "REUSE", top: "UA_DIP_PANEL", note: "panel" },
  { q: "iron studies", action: "REUSE", top: "IRON_PANEL_SER", note: "panel" },
  // --- Calculated
  { q: "eGFR", action: "REUSE", top: "EGFR_CKDEPI21", note: "calculated, current formula" },
  { q: "calculated LDL", action: "REUSE", top: "LDL_CALC_SERPL", note: "calculated" },
  { q: "anion gap", action: "REUSE", top: "AGAP_SERPL", note: "calculated" },
  { q: "urine albumin creatinine ratio", action: "REUSE", top: "UACR_UR", note: "ratio" },
  // --- Specimen-sensitive
  { q: "potassium in urine", action: "REUSE", top: "K_UR", note: "specimen narrows" },
  { q: "whole blood glucose", action: "REUSE", top: "GLUC_BLD", note: "specimen in name" },
  { q: "glucose in csf", action: "REUSE", top: "GLUC_CSF", note: "specimen" },
  { q: "fasting blood sugar", action: "REUSE", top: "GLUC_FAST_SERPL", note: "fasting variant" },
  { q: "2 hour OGTT glucose", action: "REUSE", top: "GLUC_2H_OGTT", note: "challenge variant" },
  { q: "urine glucose dipstick", action: "REUSE", top: "UA_GLUC", note: "qualitative" },
  { q: "glucose", action: "CHOOSE_VARIANT", top: "GLUC_SERPL", note: "analyte only - several specimens" },
  { q: "potassium", action: "CHOOSE_VARIANT", top: "K_SERPL", note: "analyte only" },
  { q: "troponin", action: "CHOOSE_VARIANT", includes: ["TROPI_SERPL", "HSTNT_SERPL"], note: "two troponins" },
  { q: "sweat chloride", action: "CREATE_NEW", includes: ["CL_SERPL"], note: "analyte exists, specimen does not" },
  // --- Typos
  { q: "glucoze serum", action: "REUSE", top: "GLUC_SERPL", note: "registered misspelling" },
  { q: "hemoglobn a1c", action: ["REUSE", "CLARIFY"], includes: ["HBA1C_BLD"], note: "unregistered typo - fuzzy" },
  { q: "creatinin", action: ["REUSE", "CHOOSE_VARIANT", "CLARIFY"], includes: ["CREAT_SERPL"], note: "unregistered typo - fuzzy" },
  // --- Codes
  { q: "2345-7", action: "REUSE", top: "GLUC_SERPL", note: "LOINC code" },
  { q: "GLUC_SERPL", action: "REUSE", top: "GLUC_SERPL", note: "canonical code" },
  { q: "CH1032", action: "REUSE", top: "GLUC_SERPL", note: "legacy LIS code" },
  // --- Lifecycle
  { q: "eGFR 2009", action: "USE_REPLACEMENT", includes: ["EGFR_CKDEPI21"], note: "retired" },
  { q: "amylase for a new study", action: "USE_REPLACEMENT", includes: ["AMYL_SERPL"], note: "not available for new use" },
  { q: "vitamin D", action: "CLARIFY", top: "VITD25_SERPL", note: "draft in progress" },
  // --- Data quality
  { q: "Na", action: "REUSE", top: "NA_SERPL", note: "conflicting legacy synonym must not pull in potassium" },
  { q: "total cholesterol", action: "REUSE", top: "CHOL_SERPL", note: "duplicate CHOL_SP_DUP should be flagged" },
  { q: "a1c point of care", action: "REUSE", top: "HBA1C_POC_BLD", note: "method variant" },
  // --- Unknown / vague
  { q: "thyroid", action: "CLARIFY", includes: ["TSH_SERPL"], note: "broad - did you mean" },
  { q: "kidney function", action: "CLARIFY", includes: ["EGFR_CKDEPI21"], note: "broad - did you mean" },
  { q: "zonulin in stool", action: "CREATE_NEW", note: "not in catalog" },
  { q: "please help", action: "CLARIFY", note: "no test described" },
];
