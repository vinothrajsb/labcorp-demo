-- Test Code Master (Global Catalog) - canonical relational model
-- Phase 1 schema. Normalized master data + separate denormalized search projection.
-- All master rows carry is_synthetic so demo data can never be mistaken for validated data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

-- ---------------------------------------------------------------------------
-- Controlled vocabularies (kept as CHECK constraints for MVP simplicity)
-- ---------------------------------------------------------------------------

-- 5.1 TEST_CODE: enduring identity, independent of versions
CREATE TABLE test_code (
  test_code_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_code    varchar(40)  NOT NULL UNIQUE,          -- never reused, even after retirement
  canonical_name    varchar(200) NOT NULL,
  short_name        varchar(80)  NOT NULL,
  description       text,
  test_type         varchar(20)  NOT NULL CHECK (test_type IN ('ANALYTE','PANEL','CALCULATED')),
  orderability      varchar(20)  NOT NULL CHECK (orderability IN ('ORDERABLE','RESULT_ONLY','BOTH')),
  reportability     boolean      NOT NULL DEFAULT true,
  clinical_domain   varchar(40)  NOT NULL,
  subcategory       varchar(60),
  global_or_local   varchar(10)  NOT NULL DEFAULT 'GLOBAL' CHECK (global_or_local IN ('GLOBAL','LOCAL')),
  owning_domain     varchar(60),
  is_synthetic      boolean      NOT NULL DEFAULT true,
  created_at        timestamptz  NOT NULL DEFAULT now(),
  created_by        varchar(80)  NOT NULL DEFAULT 'seed'
);

-- 5.2 TEST_CODE_VERSION: immutable once PUBLISHED
CREATE TABLE test_code_version (
  test_code_version_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_id              uuid NOT NULL REFERENCES test_code(test_code_id),
  version_number            varchar(10) NOT NULL,
  lifecycle_status          varchar(30) NOT NULL CHECK (lifecycle_status IN
      ('DRAFT','IN_VALIDATION','IN_SME_REVIEW','IN_QA_REVIEW','CHANGES_REQUESTED','APPROVED','PUBLISHED','SUPERSEDED','RETIRED')),
  availability_status       varchar(30) NOT NULL CHECK (availability_status IN
      ('ACTIVE','NOT_AVAILABLE_FOR_NEW_USE','INACTIVE')),
  effective_from            date,
  effective_to              date,
  publication_date          timestamptz,
  retirement_date           timestamptz,
  previous_version_id       uuid REFERENCES test_code_version(test_code_version_id),
  superseded_by_version_id  uuid REFERENCES test_code_version(test_code_version_id),
  change_type               varchar(20) CHECK (change_type IN ('NEW','NON_MATERIAL','MATERIAL','RETIREMENT')),
  change_reason_code        varchar(40),
  change_summary            text,
  source_request_id         varchar(60),
  created_by                varchar(80) NOT NULL DEFAULT 'seed',
  created_at                timestamptz NOT NULL DEFAULT now(),
  approved_by               varchar(80),
  approved_at               timestamptz,
  UNIQUE (test_code_id, version_number)
);
CREATE INDEX ON test_code_version (test_code_id);

-- 5.3 TEST_CODE_TERM: names, synonyms, abbreviations, legacy terms
CREATE TABLE test_code_term (
  term_id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  term_text             varchar(200) NOT NULL,
  term_type             varchar(30) NOT NULL CHECK (term_type IN
      ('CANONICAL','SHORT','SYNONYM','ABBREVIATION','LEGACY','COMMON_MISSPELLING','CONSUMER')),
  language_code         varchar(10) NOT NULL DEFAULT 'en-US',
  source_system         varchar(40) NOT NULL DEFAULT 'MANUAL',
  source_version        varchar(20),
  normalized_term       varchar(200) NOT NULL,
  is_preferred          boolean NOT NULL DEFAULT false,
  valid_from            date,
  valid_to              date
);
CREATE INDEX ON test_code_term (test_code_version_id);
CREATE INDEX test_code_term_trgm ON test_code_term USING gin (normalized_term gin_trgm_ops);

-- 5.4 OBSERVATION_SEMANTIC: LOINC-style six axes
CREATE TABLE observation_semantic (
  observation_semantic_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id    uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  component_code          varchar(40),
  component_display       varchar(120) NOT NULL,
  property_code           varchar(20),
  property_display        varchar(60),
  time_aspect_code        varchar(20),
  time_aspect_display     varchar(60),
  system_code             varchar(30),
  system_display          varchar(60),
  scale_code              varchar(10) CHECK (scale_code IN ('Qn','Ord','Nom','Nar','OrdQn','Doc','Set')),
  scale_display           varchar(40),
  method_code             varchar(60),
  method_display          varchar(120),
  challenge               varchar(60),
  adjustment              varchar(60)
);
CREATE INDEX ON observation_semantic (test_code_version_id);

-- 5.5 STANDARD_MAPPING: LOINC / CDISC / SNOMED / CPT / UCUM
CREATE TABLE standard_mapping (
  mapping_id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  standard_system       varchar(30) NOT NULL CHECK (standard_system IN
      ('LOINC','CDISC_LBTESTCD','CDISC_LBTEST','CDISC_LBSPEC','SNOMED_CT','CPT','HCPCS','UCUM','LOCAL')),
  standard_uri          varchar(120),
  code                  varchar(40) NOT NULL,
  display               varchar(250),
  standard_version      varchar(60),
  mapping_relationship  varchar(20) NOT NULL DEFAULT 'EXACT' CHECK (mapping_relationship IN ('EXACT','BROADER','NARROWER','RELATED')),
  mapping_context       varchar(30) NOT NULL DEFAULT 'RESULT' CHECK (mapping_context IN ('ORDER','RESULT','SPECIMEN','BILLING','SUBMISSION')),
  mapping_status        varchar(20) NOT NULL CHECK (mapping_status IN ('PROPOSED','VALIDATED','APPROVED','REJECTED','DEPRECATED')),
  is_primary            boolean NOT NULL DEFAULT false,
  effective_from        date,
  effective_to          date,
  mapped_by             varchar(80),
  validated_by          varchar(80),
  confidence_score      numeric(4,3),
  evidence_reference    text,
  exemption_reason      text,
  replacement_code      varchar(40)
);
CREATE INDEX ON standard_mapping (test_code_version_id);
CREATE INDEX ON standard_mapping (standard_system, code);

-- 5.6 TEST_RESULT_DEFINITION
CREATE TABLE test_result_definition (
  result_definition_id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id    uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  result_data_type        varchar(20) NOT NULL CHECK (result_data_type IN ('QUANTITY','CODED','TEXT','RATIO','BOOLEAN')),
  result_scale            varchar(20) NOT NULL CHECK (result_scale IN ('Quantitative','Ordinal','Nominal','Narrative')),
  default_unit_code       varchar(30),
  default_unit_display    varchar(40),
  decimal_precision       int,
  significant_digits      int,
  coded_value_set_id      varchar(60),
  text_max_length         int,
  ratio_numerator_type    varchar(30),
  ratio_denominator_type  varchar(30),
  interpretation_value_set varchar(60),
  result_required         boolean NOT NULL DEFAULT true
);
CREATE INDEX ON test_result_definition (test_code_version_id);

-- 5.7 PERMITTED_UNIT
CREATE TABLE permitted_unit (
  permitted_unit_id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  result_definition_id  uuid NOT NULL REFERENCES test_result_definition(result_definition_id),
  unit_code             varchar(30) NOT NULL,   -- UCUM
  unit_display          varchar(40) NOT NULL,
  is_default            boolean NOT NULL DEFAULT false,
  valid_from            date,
  valid_to              date
);

-- 6.1 SPECIMEN_REQUIREMENT (FK to version, not to test_code - corrected from ERD image)
CREATE TABLE specimen_requirement (
  specimen_requirement_id   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id      uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  specimen_type_code        varchar(30) NOT NULL,
  specimen_type_display     varchar(80) NOT NULL,
  loinc_system_code         varchar(30),
  source_topography_code    varchar(30),
  collection_procedure_code varchar(30),
  container_type_code       varchar(40),
  container_additive_code   varchar(40),
  minimum_volume            numeric(8,2),
  preferred_volume          numeric(8,2),
  volume_unit               varchar(10),
  dead_volume               numeric(8,2),
  collection_instruction    text,
  patient_preparation       text,
  processing_instruction    text,
  collection_to_processing_limit varchar(40),
  shipping_temperature      varchar(30),
  primary_specimen_flag     boolean NOT NULL DEFAULT true,
  rejection_criteria        text,
  effective_from            date,
  effective_to              date
);
CREATE INDEX ON specimen_requirement (test_code_version_id);

-- 6.2 SPECIMEN_STABILITY_RULE
CREATE TABLE specimen_stability_rule (
  stability_rule_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  specimen_requirement_id   uuid NOT NULL REFERENCES specimen_requirement(specimen_requirement_id),
  temperature_category      varchar(20) NOT NULL CHECK (temperature_category IN ('ROOM_TEMP','REFRIGERATED','FROZEN')),
  minimum_temperature       numeric(5,1),
  maximum_temperature       numeric(5,1),
  temperature_unit          varchar(5) DEFAULT 'Cel',
  maximum_duration          varchar(30),
  duration_start_event      varchar(40),
  handling_instruction      text,
  freeze_thaw_limit         int,
  evidence_reference        text,
  effective_from            date,
  effective_to              date
);

-- 7 PANEL_COMPONENT: panel version -> component version
CREATE TABLE panel_component (
  panel_component_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  component_test_code_version_id uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  sequence_number             int NOT NULL,
  required_flag               boolean NOT NULL DEFAULT true,
  conditional_expression      text,
  cardinality_min             int NOT NULL DEFAULT 1,
  cardinality_max             int NOT NULL DEFAULT 1,
  component_role              varchar(30) DEFAULT 'MEMBER',
  expansion_behavior          varchar(30) DEFAULT 'EXPAND',
  shared_specimen_group       varchar(30),
  effective_from              date,
  effective_to                date,
  CHECK (panel_test_code_version_id <> component_test_code_version_id)
);
CREATE INDEX ON panel_component (panel_test_code_version_id);
CREATE INDEX ON panel_component (component_test_code_version_id);

-- 8.1 CALCULATION_DEFINITION (0..1 per version; FK to version - corrected from ERD image)
CREATE TABLE calculation_definition (
  calculation_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id    uuid NOT NULL UNIQUE REFERENCES test_code_version(test_code_version_id),
  formula_name            varchar(120) NOT NULL,
  formula_expression      text NOT NULL,
  expression_language     varchar(30) NOT NULL DEFAULT 'TCM_EXPR_V1',
  formula_version         varchar(20) NOT NULL,
  output_unit_code        varchar(30),
  rounding_rule           varchar(60),
  valid_population_rule   text,
  missing_input_behavior  varchar(30) NOT NULL DEFAULT 'NO_RESULT',
  effective_from          date,
  effective_to            date,
  validation_reference    text
);

-- 8.2 CALCULATION_INPUT
CREATE TABLE calculation_input (
  calculation_input_id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  calculation_id                uuid NOT NULL REFERENCES calculation_definition(calculation_id),
  input_test_code_version_id    uuid REFERENCES test_code_version(test_code_version_id),
  input_role                    varchar(40) NOT NULL,   -- e.g. CREATININE, AGE, SEX
  required_flag                 boolean NOT NULL DEFAULT true,
  unit_required                 varchar(30),
  conversion_rule_id            varchar(60),
  sequence                      int NOT NULL,
  validity_rule                 text
);

-- 9.1 TEST_CODE_USAGE: downstream consumers (impact analysis)
CREATE TABLE test_code_usage (
  usage_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  usage_type            varchar(30) NOT NULL CHECK (usage_type IN ('STUDY','ASSAY','PANEL','KIT','EXTERNAL_INTERFACE','OTHER')),
  consumer_id           varchar(60) NOT NULL,
  consumer_name         varchar(160) NOT NULL,
  effective_from        date,
  effective_to          date
);
CREATE INDEX ON test_code_usage (test_code_version_id);

-- 9.2 LOCAL_CODE_MAPPING
CREATE TABLE local_code_mapping (
  local_mapping_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  source_system         varchar(40) NOT NULL,
  local_code            varchar(40) NOT NULL,
  local_name            varchar(160),
  mapping_type          varchar(20) NOT NULL DEFAULT 'EQUIVALENT',
  effective_from        date,
  effective_to          date
);
CREATE INDEX ON local_code_mapping (local_code);

-- 10.1 APPROVAL
CREATE TABLE approval (
  approval_id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  approval_role         varchar(30) NOT NULL CHECK (approval_role IN ('SCIENTIFIC_SME','QA')),
  user_id               varchar(60) NOT NULL,
  user_name             varchar(120) NOT NULL,
  action                varchar(20) NOT NULL CHECK (action IN ('APPROVED','REJECTED','CHANGES_REQUESTED','BYPASSED')),
  comments              text,
  signature_meaning     varchar(80),
  signed_at             timestamptz NOT NULL DEFAULT now()
);

-- 10.2 AUDIT_EVENT (append-only)
CREATE TABLE audit_event (
  audit_id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid REFERENCES test_code_version(test_code_version_id),
  entity_name           varchar(60) NOT NULL,
  action                varchar(30) NOT NULL,
  field_name            varchar(60),
  old_value             text,
  new_value             text,
  reason_code           varchar(40),
  user_id               varchar(60) NOT NULL,
  timestamp_utc         timestamptz NOT NULL DEFAULT now(),
  source_system         varchar(40) NOT NULL DEFAULT 'TCM',
  correlation_id        varchar(60)
);

-- 10.3 DATA_PROVENANCE
CREATE TABLE data_provenance (
  provenance_id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  test_code_version_id  uuid NOT NULL REFERENCES test_code_version(test_code_version_id),
  attribute_path        varchar(120) NOT NULL,
  source_type           varchar(30) NOT NULL CHECK (source_type IN
      ('ATLAS','LOINC','CDISC','SNOMED','LOCAL_LIS','SOP','MANUAL','AI_RECOMMENDATION','SYNTHETIC')),
  source_system         varchar(40),
  source_record_id      varchar(60),
  source_version        varchar(60),
  retrieved_at          timestamptz,
  effective_at_source   date,
  transformation_rule   text,
  proposed_by_agent     varchar(60),
  confidence_score      numeric(4,3),
  validated_by          varchar(80),
  validation_status     varchar(30) DEFAULT 'UNVALIDATED',
  evidence_uri          text
);

-- Append-only guard for audit trail
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_event_append_only BEFORE UPDATE OR DELETE ON audit_event
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- ---------------------------------------------------------------------------
-- Request log (Atlas / UI / API / mock requests via one contract)
-- ---------------------------------------------------------------------------
CREATE TABLE test_code_request (
  request_id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel           varchar(20) NOT NULL DEFAULT 'UI' CHECK (channel IN ('UI','API','ATLAS','MOCK')),
  requester         varchar(80) NOT NULL DEFAULT 'demo.user',
  request_text      text NOT NULL,
  parsed_request    jsonb,
  parse_method      varchar(20),
  results           jsonb,
  recommendation    varchar(30),
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Denormalized search projection (rebuilt from master; never edited directly)
-- ---------------------------------------------------------------------------
CREATE TABLE search_document (
  test_code_version_id  uuid PRIMARY KEY REFERENCES test_code_version(test_code_version_id),
  test_code_id          uuid NOT NULL,
  canonical_code        varchar(40) NOT NULL,
  canonical_name        varchar(200) NOT NULL,
  short_name            varchar(80),
  description           text,
  version_number        varchar(10),
  lifecycle_status      varchar(30),
  availability_status   varchar(30),
  is_current            boolean NOT NULL,          -- latest non-draft version for the code
  test_type             varchar(20),
  orderability          varchar(20),
  clinical_domain       varchar(40),
  analyte_component     varchar(120),
  component_key         varchar(120),              -- normalized analyte key used for dedupe
  property              varchar(20),
  time_aspect           varchar(20),
  system_key            varchar(30),               -- normalized specimen system (SER/PLAS, UR, BLD...)
  scale                 varchar(10),
  method                varchar(120),
  specimen_names        text[],
  synonyms              text[],
  loinc_code            varchar(20),
  loinc_status          varchar(20),
  cdisc_terms           text[],
  result_type           varchar(20),
  units                 text[],
  searchable_text       text NOT NULL,
  fts                   tsvector GENERATED ALWAYS AS (to_tsvector('english', searchable_text)) STORED,
  embedding             vector(1536),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX search_document_fts ON search_document USING gin (fts);
CREATE INDEX search_document_name_trgm ON search_document USING gin (canonical_name gin_trgm_ops);
CREATE INDEX search_document_semkey ON search_document (component_key, system_key, scale);
