// Synthetic specimen requirement templates. Operational values (volumes, stability) are
// ILLUSTRATIVE ONLY and must not be treated as validated laboratory requirements.

export type StabilityTemplate = {
  temperature_category: "ROOM_TEMP" | "REFRIGERATED" | "FROZEN";
  min: number;
  max: number;
  duration: string;
  freezeThaw?: number;
};

export type SpecimenTemplate = {
  key: string;
  specimen_type_code: string; // CDISC LBSPEC-style
  specimen_type_display: string;
  loinc_system_code: string;
  snomed_specimen?: [string, string];
  container_type_code: string;
  container_additive_code?: string;
  minimum_volume: number;
  preferred_volume: number;
  volume_unit: string;
  collection_instruction: string;
  processing_instruction?: string;
  patient_preparation?: string;
  collection_to_processing_limit?: string;
  shipping_temperature: string;
  rejection_criteria: string;
  stability: StabilityTemplate[];
};

export const SPECIMENS: Record<string, SpecimenTemplate> = {
  SERPL: {
    key: "SERPL",
    specimen_type_code: "SERUM OR PLASMA",
    specimen_type_display: "Serum or plasma",
    loinc_system_code: "Ser/Plas",
    snomed_specimen: ["119364003", "Serum specimen"],
    container_type_code: "SST_OR_LIHEP",
    container_additive_code: "CLOT_ACTIVATOR_GEL_OR_LITHIUM_HEPARIN",
    minimum_volume: 0.5,
    preferred_volume: 1.0,
    volume_unit: "mL",
    collection_instruction: "Collect in serum separator tube (SST) or lithium heparin tube. Invert gently 5-8 times.",
    processing_instruction: "Centrifuge within 2 hours of collection. Separate serum/plasma from cells.",
    collection_to_processing_limit: "2 hours",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Gross hemolysis; unspun specimen older than 2 hours; unlabeled tube.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "48 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "7 days" },
      { temperature_category: "FROZEN", min: -25, max: -15, duration: "30 days", freezeThaw: 1 },
    ],
  },
  SER: {
    key: "SER",
    specimen_type_code: "SERUM",
    specimen_type_display: "Serum",
    loinc_system_code: "Ser",
    snomed_specimen: ["119364003", "Serum specimen"],
    container_type_code: "SST",
    container_additive_code: "CLOT_ACTIVATOR_GEL",
    minimum_volume: 0.5,
    preferred_volume: 1.0,
    volume_unit: "mL",
    collection_instruction: "Collect in serum separator tube (SST). Allow to clot 30 minutes.",
    processing_instruction: "Centrifuge and separate within 2 hours.",
    collection_to_processing_limit: "2 hours",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Plasma received; gross hemolysis; gross lipemia.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "24 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "5 days" },
      { temperature_category: "FROZEN", min: -25, max: -15, duration: "28 days", freezeThaw: 2 },
    ],
  },
  NAF: {
    key: "NAF",
    specimen_type_code: "PLASMA",
    specimen_type_display: "Plasma (sodium fluoride)",
    loinc_system_code: "Ser/Plas",
    snomed_specimen: ["119361006", "Plasma specimen"],
    container_type_code: "GREY_TOP",
    container_additive_code: "SODIUM_FLUORIDE_POTASSIUM_OXALATE",
    minimum_volume: 0.5,
    preferred_volume: 1.0,
    volume_unit: "mL",
    collection_instruction: "Collect in grey-top sodium fluoride tube to inhibit glycolysis.",
    processing_instruction: "Centrifuge within 1 hour.",
    collection_to_processing_limit: "1 hour",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Whole blood older than 1 hour; hemolysis.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "24 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "48 hours" },
    ],
  },
  FASTING_SERPL: {
    key: "FASTING_SERPL",
    specimen_type_code: "SERUM OR PLASMA",
    specimen_type_display: "Serum or plasma (fasting)",
    loinc_system_code: "Ser/Plas",
    snomed_specimen: ["119364003", "Serum specimen"],
    container_type_code: "SST_OR_GREY_TOP",
    minimum_volume: 0.5,
    preferred_volume: 1.0,
    volume_unit: "mL",
    patient_preparation: "Patient must fast 8-12 hours prior to collection (water permitted).",
    collection_instruction: "Collect in SST or grey-top tube.",
    collection_to_processing_limit: "1 hour",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Non-fasting status documented; hemolysis.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "24 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "48 hours" },
    ],
  },
  EDTA: {
    key: "EDTA",
    specimen_type_code: "WHOLE BLOOD",
    specimen_type_display: "Whole blood (EDTA)",
    loinc_system_code: "Bld",
    snomed_specimen: ["119297000", "Blood specimen"],
    container_type_code: "LAVENDER_TOP",
    container_additive_code: "K2EDTA",
    minimum_volume: 1.0,
    preferred_volume: 3.0,
    volume_unit: "mL",
    collection_instruction: "Collect in lavender-top K2EDTA tube. Invert 8-10 times. Do not centrifuge.",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Clotted specimen; frozen whole blood; underfilled tube.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "24 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "72 hours" },
    ],
  },
  CITRATE: {
    key: "CITRATE",
    specimen_type_code: "PLASMA",
    specimen_type_display: "Platelet-poor plasma (sodium citrate)",
    loinc_system_code: "PPP",
    snomed_specimen: ["119361006", "Plasma specimen"],
    container_type_code: "LIGHT_BLUE_TOP",
    container_additive_code: "SODIUM_CITRATE_3_2",
    minimum_volume: 1.0,
    preferred_volume: 2.0,
    volume_unit: "mL",
    collection_instruction: "Collect in 3.2% sodium citrate tube; fill to the line (9:1 ratio).",
    processing_instruction: "Double-centrifuge to obtain platelet-poor plasma within 4 hours.",
    collection_to_processing_limit: "4 hours",
    shipping_temperature: "FROZEN",
    rejection_criteria: "Underfilled tube; clotted; hemolysis.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "4 hours" },
      { temperature_category: "FROZEN", min: -25, max: -15, duration: "14 days", freezeThaw: 1 },
    ],
  },
  URINE: {
    key: "URINE",
    specimen_type_code: "URINE",
    specimen_type_display: "Urine (random)",
    loinc_system_code: "Urine",
    snomed_specimen: ["122575003", "Urine specimen"],
    container_type_code: "STERILE_URINE_CUP",
    minimum_volume: 5,
    preferred_volume: 10,
    volume_unit: "mL",
    collection_instruction: "Collect random midstream urine in a sterile container.",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Unlabeled container; specimen older than 24 hours unrefrigerated.",
    stability: [
      { temperature_category: "ROOM_TEMP", min: 15, max: 25, duration: "2 hours" },
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "24 hours" },
    ],
  },
  URINE_24H: {
    key: "URINE_24H",
    specimen_type_code: "URINE",
    specimen_type_display: "Urine (24-hour collection)",
    loinc_system_code: "24H^Urine",
    snomed_specimen: ["122575003", "Urine specimen"],
    container_type_code: "24H_URINE_CONTAINER",
    minimum_volume: 10,
    preferred_volume: 20,
    volume_unit: "mL",
    collection_instruction: "Collect all urine over 24 hours. Record total volume. Keep refrigerated during collection.",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Total volume not recorded; incomplete collection.",
    stability: [{ temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "7 days" }],
  },
  CSF: {
    key: "CSF",
    specimen_type_code: "CEREBROSPINAL FLUID",
    specimen_type_display: "Cerebrospinal fluid",
    loinc_system_code: "CSF",
    snomed_specimen: ["258450006", "Cerebrospinal fluid sample"],
    container_type_code: "STERILE_CSF_TUBE",
    minimum_volume: 0.5,
    preferred_volume: 1.0,
    volume_unit: "mL",
    collection_instruction: "Collect by lumbar puncture into sterile tube; label tube number.",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Unlabeled tube; delay over 1 hour unrefrigerated.",
    stability: [{ temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "24 hours" }],
  },
  SWAB_NP: {
    key: "SWAB_NP",
    specimen_type_code: "SWAB",
    specimen_type_display: "Nasopharyngeal swab (viral transport medium)",
    loinc_system_code: "Respiratory",
    snomed_specimen: ["258500001", "Nasopharyngeal swab"],
    container_type_code: "VTM",
    minimum_volume: 1,
    preferred_volume: 3,
    volume_unit: "mL",
    collection_instruction: "Collect nasopharyngeal swab; place in viral transport medium.",
    shipping_temperature: "REFRIGERATED",
    rejection_criteria: "Swab not in transport medium; leaking container.",
    stability: [
      { temperature_category: "REFRIGERATED", min: 2, max: 8, duration: "72 hours" },
      { temperature_category: "FROZEN", min: -80, max: -60, duration: "30 days", freezeThaw: 1 },
    ],
  },
};
