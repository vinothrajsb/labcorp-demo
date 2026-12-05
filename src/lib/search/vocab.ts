// Curated, deterministic parser vocabulary. Analyte vocabulary is NOT here - it comes from
// TEST_CODE_TERM in the catalog itself, so adding a synonym to the catalog teaches the parser.

export const SPECIMEN_PHRASES: [phrase: string, systemKey: string, label: string][] = [
  ["serum or plasma", "SERPL", "Serum/Plasma"],
  ["serum plasma", "SERPL", "Serum/Plasma"],
  ["serum", "SERPL", "Serum/Plasma"],
  ["plasma", "SERPL", "Serum/Plasma"],
  ["sst", "SERPL", "Serum/Plasma"],
  ["citrate plasma", "PPP", "Plasma (citrate)"],
  ["citrated plasma", "PPP", "Plasma (citrate)"],
  ["platelet poor plasma", "PPP", "Plasma (citrate)"],
  ["whole blood", "BLD", "Whole blood"],
  ["edta blood", "BLD", "Whole blood"],
  ["edta", "BLD", "Whole blood"],
  ["capillary", "BLD", "Whole blood"],
  ["fingerstick", "BLD", "Whole blood"],
  ["venous blood", "BLD", "Whole blood"],
  ["blood", "BLD", "Whole blood"],
  ["24 hour urine", "UR", "Urine"],
  ["24h urine", "UR", "Urine"],
  ["urine", "UR", "Urine"],
  ["urinary", "UR", "Urine"],
  ["cerebrospinal fluid", "CSF", "CSF"],
  ["spinal fluid", "CSF", "CSF"],
  ["csf", "CSF", "CSF"],
  ["nasopharyngeal", "RESP", "Respiratory swab"],
  ["sweat", "SWEAT", "Sweat"],
  ["saliva", "SALIVA", "Saliva"],
  ["oral fluid", "SALIVA", "Saliva"],
  ["stool", "STOOL", "Stool"],
  ["feces", "STOOL", "Stool"],
  ["fecal", "STOOL", "Stool"],
  ["synovial fluid", "SYNOVIAL", "Synovial fluid"],
  ["pleural fluid", "PLEURAL", "Pleural fluid"],
  ["amniotic fluid", "AMNIO", "Amniotic fluid"],
  ["bone marrow", "BMARROW", "Bone marrow"],
  ["dried blood spot", "DBS", "Dried blood spot"],
  ["hair", "HAIR", "Hair"],
  ["tissue", "TISSUE", "Tissue"],
  ["nasal swab", "RESP", "Respiratory swab"],
  ["swab", "RESP", "Respiratory swab"],
];

export const SCALE_PHRASES: [phrase: string, scale: "Qn" | "Ord" | "Nom"][] = [
  ["quantitative", "Qn"],
  ["quantitation", "Qn"],
  ["numeric", "Qn"],
  ["level", "Qn"],
  ["concentration", "Qn"],
  ["measure", "Qn"],
  ["qualitative", "Ord"],
  ["presence", "Ord"],
  ["dipstick", "Ord"],
  ["test strip", "Ord"],
  ["positive negative", "Ord"],
  ["screen", "Ord"],
  ["detection", "Ord"],
  ["identification", "Nom"],
  ["culture", "Nom"],
];

export const TYPE_PHRASES: [phrase: string, type: "PANEL" | "CALCULATED"][] = [
  ["panel", "PANEL"],
  ["profile", "PANEL"],
  ["calculated", "CALCULATED"],
  ["calculation", "CALCULATED"],
  ["estimated", "CALCULATED"],
  ["ratio", "CALCULATED"],
];

export const METHOD_PHRASES: [phrase: string, method: string][] = [
  ["point of care", "Point-of-care"],
  ["poc", "Point-of-care"],
  ["high sensitivity", "High sensitivity method"],
  ["hs", "High sensitivity method"],
  ["direct", "Direct assay"],
  ["pcr", "NAA"],
  ["naa", "NAA"],
  ["immunoassay", "Immunoassay"],
  ["enzymatic", "Enzymatic"],
];

export const CREATE_PHRASES = ["create", "new test", "add a test", "set up", "setup", "build", "define", "make a", "register"];
export const CONTEXT_PHRASES: [string, string][] = [
  ["clinical study", "clinical study"],
  ["clinical trial", "clinical study"],
  ["study", "clinical study"],
  ["trial", "clinical study"],
  ["protocol", "clinical study"],
];

export const STOPWORDS = new Set([
  "i", "we", "need", "needs", "want", "a", "an", "the", "for", "of", "in", "on", "with", "to", "test", "tests", "testing", "assay",
  "please", "find", "search", "looking", "look", "is", "there", "do", "have", "any", "existing", "code", "codes", "using", "use",
  "me", "my", "our", "that", "this", "and", "or", "lab", "laboratory", "result", "results", "measure", "measurement", "can", "you",
  "get", "show", "which", "what", "should", "be", "would", "like", "it", "by", "from", "new", "create", "add", "set", "up",
  "build", "define", "make", "register", "help", "hello", "hi", "thanks", "thank", "please", "question", "info", "information", "type", "kind", "some", "something", "patient", "patients", "check", "order", "ordering",
]);
