# Test Code Master - ERD (Phase 1 physical model)

```mermaid
erDiagram
  TEST_CODE ||--|{ TEST_CODE_VERSION : "has versions"
  TEST_CODE |o--o| TEST_CODE : "replaced by"
  TEST_CODE_VERSION |o--o| TEST_CODE_VERSION : "previous / superseded by"
  TEST_CODE_VERSION ||--|{ TEST_CODE_TERM : "names & synonyms"
  TEST_CODE_VERSION ||--o| OBSERVATION_SEMANTIC : "LOINC-style axes"
  TEST_CODE_VERSION ||--o{ STANDARD_MAPPING : "LOINC / CDISC / SNOMED / UCUM / CPT"
  TEST_CODE_VERSION ||--o{ TEST_RESULT_DEFINITION : "result"
  TEST_RESULT_DEFINITION ||--o{ PERMITTED_UNIT : "units (UCUM)"
  TEST_CODE_VERSION ||--o{ SPECIMEN_REQUIREMENT : "specimen"
  SPECIMEN_REQUIREMENT ||--|{ SPECIMEN_STABILITY_RULE : "stability"
  TEST_CODE_VERSION ||--o{ PANEL_COMPONENT : "panel has"
  PANEL_COMPONENT }o--|| TEST_CODE_VERSION : "component"
  TEST_CODE_VERSION ||--o| CALCULATION_DEFINITION : "formula (0..1)"
  CALCULATION_DEFINITION ||--|{ CALCULATION_INPUT : "inputs"
  CALCULATION_INPUT }o--o| TEST_CODE_VERSION : "input test"
  TEST_CODE_VERSION ||--o{ TEST_CODE_USAGE : "used by study/assay/kit"
  TEST_CODE_VERSION ||--o{ LOCAL_CODE_MAPPING : "legacy / local codes"
  TEST_CODE_VERSION ||--o{ APPROVAL : "SME / QA"
  TEST_CODE_VERSION ||--o{ AUDIT_EVENT : "append-only"
  TEST_CODE_VERSION ||--o{ DATA_PROVENANCE : "where data came from"
  TEST_CODE_VERSION ||--o| SEARCH_DOCUMENT : "denormalized projection"

  TEST_CODE {
    uuid test_code_id PK
    varchar canonical_code UK
    varchar canonical_name
    varchar test_type "ANALYTE|PANEL|CALCULATED"
    varchar orderability "ORDERABLE|RESULT_ONLY|BOTH"
    varchar global_or_local
    uuid replaced_by_test_code_id FK
  }
  TEST_CODE_VERSION {
    uuid test_code_version_id PK
    uuid test_code_id FK
    varchar version_number
    varchar lifecycle_status
    varchar availability_status
    date effective_from
    date effective_to
    uuid previous_version_id FK
    uuid superseded_by_version_id FK
    varchar change_type
  }
  SEARCH_DOCUMENT {
    uuid test_code_version_id PK
    bool is_current
    varchar component_key
    varchar system_key
    text_arr synonyms
    tsvector fts
    vector embedding
  }
```

Plus `test_code_request` (request log) and `llm_usage` (token ledger). Full column definitions: `db/migrations/001_schema.sql`.
