-- Phase 2: draft -> review -> publish -> version -> retire

-- ---------------------------------------------------------------------------
-- Workflow columns
-- ---------------------------------------------------------------------------
ALTER TABLE test_code_version ADD COLUMN sme_review_required boolean;
ALTER TABLE audit_event ALTER COLUMN reason_code TYPE text;
ALTER TABLE test_code_version ADD COLUMN submitted_at timestamptz;
ALTER TABLE test_code_version ADD COLUMN submitted_by varchar(80);
ALTER TABLE test_code_version ADD COLUMN material_change_reasons text[];
ALTER TABLE test_code_version DROP CONSTRAINT IF EXISTS test_code_version_lifecycle_status_check;
ALTER TABLE test_code_version ADD CONSTRAINT test_code_version_lifecycle_status_check CHECK (lifecycle_status IN
  ('DRAFT','IN_VALIDATION','IN_SME_REVIEW','IN_QA_REVIEW','CHANGES_REQUESTED','APPROVED','PUBLISHED','SUPERSEDED','RETIRED','WITHDRAWN'));

ALTER TABLE data_provenance DROP CONSTRAINT IF EXISTS data_provenance_source_type_check;
ALTER TABLE data_provenance ADD CONSTRAINT data_provenance_source_type_check CHECK (source_type IN
  ('ATLAS','LOINC','CDISC','SNOMED','LOCAL_LIS','SOP','MANUAL','AI_RECOMMENDATION','SYNTHETIC','RULE_SUGGESTION','AGENT_REQUEST'));

ALTER TABLE approval DROP CONSTRAINT IF EXISTS approval_action_check;
ALTER TABLE approval ADD CONSTRAINT approval_action_check CHECK (action IN ('APPROVED','REJECTED','CHANGES_REQUESTED','BYPASSED','RETIRED'));

-- ---------------------------------------------------------------------------
-- Configurable rules. Every setting points at the assumption (A-xx) it implements,
-- so SME answers can be applied by changing data, not code.
-- ---------------------------------------------------------------------------
CREATE TABLE tcm_setting (
  key           varchar(60) PRIMARY KEY,
  value         jsonb NOT NULL,
  description   text NOT NULL,
  assumption_id varchar(10)
);
INSERT INTO tcm_setting (key, value, description, assumption_id) VALUES
  ('sme_review_required', 'true', 'Scientific (SME) review is required before QA by default.', 'A-14'),
  ('sme_bypass_for_non_material', 'true', 'Non-material changes (e.g. synonyms, description) skip SME review and go straight to QA.', 'A-14'),
  ('max_panel_depth', '3', 'Maximum panel nesting depth.', 'A-05'),
  ('require_loinc_for_orderable_analyte', 'true', 'Orderable analytes need a LOINC mapping (or documented exemption) to publish.', 'A-10'),
  ('allow_self_approval', 'false', 'The author of a version may not approve it; SME and QA must be different people.', 'A-17'),
  ('allow_backdated_effective_date', 'false', 'Effective dates cannot be in the past.', 'A-18');

-- ---------------------------------------------------------------------------
-- Reference terminology subset used by lookup_standard (in addition to the codes
-- already mapped in the catalog). verified=false rows must be checked against the release.
-- ---------------------------------------------------------------------------
CREATE TABLE ref_terminology (
  ref_id        serial PRIMARY KEY,
  system        varchar(30) NOT NULL,      -- LOINC | CDISC_LBTESTCD | UCUM
  code          varchar(40) NOT NULL,
  display       varchar(250) NOT NULL,
  component     varchar(120),
  property      varchar(20),
  time_aspect   varchar(20),
  system_axis   varchar(30),
  scale         varchar(10),
  method        varchar(120),
  synonyms      text,                      -- '|' separated
  version       varchar(30),
  verified      boolean NOT NULL DEFAULT false,
  UNIQUE (system, code)
);
INSERT INTO ref_terminology (system, code, display, component, property, time_aspect, system_axis, scale, version, verified, synonyms) VALUES
  ('LOINC','38476-8','Mullerian inhibiting substance [Mass/volume] in Serum or Plasma','Mullerian inhibiting substance','MCnc','Pt','Ser/Plas','Qn','2.81',true,'Anti-Mullerian hormone|AMH|MIS|Mullerian inhibiting hormone'),
  ('LOINC','48377-6','Mullerian inhibiting substance [Moles/volume] in Serum or Plasma','Mullerian inhibiting substance','SCnc','Pt','Ser/Plas','Qn','2.81',true,'Anti-Mullerian hormone|AMH|MIS|Mullerian inhibiting hormone'),
  ('LOINC','2077-6','Chloride [Moles/volume] in Sweat','Chloride','SCnc','Pt','Sweat','Qn','2.81',true,'Sweat chloride|Sweat test'),
  ('LOINC','10835-7','Lipoprotein a [Mass/volume] in Serum or Plasma','Lipoprotein a','MCnc','Pt','Ser/Plas','Qn','2.81',true,'Lipoprotein(a)|Lp(a)|Lipoprotein little a'),
  ('LOINC','6873-4','Beta hydroxybutyrate [Moles/volume] in Serum or Plasma','Beta hydroxybutyrate','SCnc','Pt','Ser/Plas','Qn','2.81',true,'Beta-hydroxybutyrate|BHB|Serum ketones'),
  ('LOINC','1952-1','Beta-2-Microglobulin [Mass/volume] in Serum','Beta-2-Microglobulin','MCnc','Pt','Ser','Qn','2.81',true,'Beta-2 microglobulin|B2M'),
  ('LOINC','1763-2','Aldosterone [Mass/volume] in Serum or Plasma','Aldosterone','MCnc','Pt','Ser/Plas','Qn','2.81',true,'Aldo'),
  ('LOINC','1884-6','Apolipoprotein B [Mass/volume] in Serum or Plasma','Apolipoprotein B','MCnc','Pt','Ser/Plas','Qn','2.81',false,'ApoB|Apo B'),
  ('LOINC','33863-2','Cystatin C [Mass/volume] in Serum or Plasma','Cystatin C','MCnc','Pt','Ser/Plas','Qn','2.81',false,'CysC'),
  ('LOINC','13965-9','Homocysteine [Moles/volume] in Serum or Plasma','Homocysteine','SCnc','Pt','Ser/Plas','Qn','2.81',false,'Hcy|Total homocysteine'),
  ('CDISC_LBTESTCD','AMH','Anti-Mullerian Hormone',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Anti-Mullerian hormone|Mullerian inhibiting substance|MIS'),
  ('CDISC_LBTESTCD','LPA','Lipoprotein-a',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Lipoprotein a|Lp(a)'),
  ('CDISC_LBTESTCD','APOB','Apolipoprotein B',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'ApoB'),
  ('CDISC_LBTESTCD','CYSTC','Cystatin C',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'CysC'),
  ('CDISC_LBTESTCD','HCY','Homocysteine',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Hcy'),
  ('CDISC_LBTESTCD','B2MICG','Beta-2 Microglobulin',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Beta-2-Microglobulin|B2M'),
  ('CDISC_LBTESTCD','ALDOST','Aldosterone',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Aldosterone'),
  ('CDISC_LBTESTCD','BHBUTYR','Beta-Hydroxybutyrate',NULL,NULL,NULL,NULL,NULL,'SDTM CT (verify)',false,'Beta hydroxybutyrate|BHB');

INSERT INTO ref_terminology (system, code, display, verified)
SELECT 'UCUM', u, d, true FROM (VALUES
  ('mg/dL','mg/dL'),('g/dL','g/dL'),('g/L','g/L'),('mg/L','mg/L'),('ug/dL','ug/dL'),('ug/mL','ug/mL'),('ng/mL','ng/mL'),('ng/dL','ng/dL'),
  ('ng/L','ng/L'),('pg/mL','pg/mL'),('mmol/L','mmol/L'),('umol/L','umol/L'),('nmol/L','nmol/L'),('pmol/L','pmol/L'),('meq/L','mEq/L'),
  ('U/L','U/L'),('U/mL','U/mL'),('[IU]/mL','IU/mL'),('m[IU]/mL','mIU/mL'),('m[IU]/L','mIU/L'),('u[IU]/mL','uIU/mL'),('%','%'),
  ('mmol/mol','mmol/mol'),('10*3/uL','x10^3/uL'),('10*6/uL','x10^6/uL'),('fL','fL'),('pg','pg'),('s','seconds'),('mm/h','mm/hr'),
  ('mL/min/{1.73_m2}','mL/min/1.73m2'),('{ratio}','ratio'),('{INR}','INR'),('mosm/kg','mOsm/kg'),('mg/(24.h)','mg/24h'),
  ('[pH]','pH'),('1','(unitless)'),('mg/g{creat}','mg/g creatinine'),('ug/mL{FEU}','ug/mL FEU')
) AS t(u, d);

-- ---------------------------------------------------------------------------
-- Immutability: published / superseded / retired versions cannot be edited.
-- Allowed lifecycle transitions only touch status, availability and dating columns.
-- The seed sets tcm.seeding = 'on' to load historical versions.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION tcm_is_locked(vid uuid) RETURNS boolean AS $$
  SELECT current_setting('tcm.seeding', true) IS DISTINCT FROM 'on'
     AND EXISTS (SELECT 1 FROM test_code_version WHERE test_code_version_id = vid
                 AND lifecycle_status IN ('APPROVED','PUBLISHED','SUPERSEDED','RETIRED'));
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION tcm_guard_version() RETURNS trigger AS $$
BEGIN
  IF current_setting('tcm.seeding', true) = 'on' THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.lifecycle_status IN ('APPROVED','PUBLISHED','SUPERSEDED','RETIRED') THEN
      RAISE EXCEPTION 'Version % is % and cannot be deleted', OLD.version_number, OLD.lifecycle_status;
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.lifecycle_status IN ('PUBLISHED','SUPERSEDED','RETIRED') AND (
       NEW.test_code_id, NEW.version_number, NEW.effective_from, NEW.publication_date, NEW.previous_version_id, NEW.change_type, NEW.change_summary, NEW.approved_by, NEW.approved_at)
       IS DISTINCT FROM
      (OLD.test_code_id, OLD.version_number, OLD.effective_from, OLD.publication_date, OLD.previous_version_id, OLD.change_type, OLD.change_summary, OLD.approved_by, OLD.approved_at)
  THEN
    RAISE EXCEPTION 'Version % is % - published content is immutable; create a new version instead', OLD.version_number, OLD.lifecycle_status;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER test_code_version_guard BEFORE UPDATE OR DELETE ON test_code_version FOR EACH ROW EXECUTE FUNCTION tcm_guard_version();

-- children that reference test_code_version_id directly
CREATE OR REPLACE FUNCTION tcm_guard_child() RETURNS trigger AS $$
DECLARE vid uuid;
BEGIN
  vid := CASE WHEN TG_OP = 'DELETE' THEN OLD.test_code_version_id ELSE NEW.test_code_version_id END;
  IF tcm_is_locked(vid) THEN RAISE EXCEPTION '% belongs to a published version and is immutable', TG_TABLE_NAME; END IF;
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['test_code_term','observation_semantic','standard_mapping','test_result_definition','specimen_requirement','calculation_definition'] LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION tcm_guard_child()', t || '_guard', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION tcm_guard_panel() RETURNS trigger AS $$
BEGIN
  IF tcm_is_locked(CASE WHEN TG_OP = 'DELETE' THEN OLD.panel_test_code_version_id ELSE NEW.panel_test_code_version_id END) THEN
    RAISE EXCEPTION 'panel_component belongs to a published panel version and is immutable';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER panel_component_guard BEFORE INSERT OR UPDATE OR DELETE ON panel_component FOR EACH ROW EXECUTE FUNCTION tcm_guard_panel();

CREATE OR REPLACE FUNCTION tcm_guard_grandchild() RETURNS trigger AS $$
DECLARE vid uuid;
BEGIN
  IF TG_TABLE_NAME = 'permitted_unit' THEN
    SELECT test_code_version_id INTO vid FROM test_result_definition WHERE result_definition_id = COALESCE(NEW.result_definition_id, OLD.result_definition_id);
  ELSIF TG_TABLE_NAME = 'specimen_stability_rule' THEN
    SELECT test_code_version_id INTO vid FROM specimen_requirement WHERE specimen_requirement_id = COALESCE(NEW.specimen_requirement_id, OLD.specimen_requirement_id);
  ELSE
    SELECT test_code_version_id INTO vid FROM calculation_definition WHERE calculation_id = COALESCE(NEW.calculation_id, OLD.calculation_id);
  END IF;
  IF tcm_is_locked(vid) THEN RAISE EXCEPTION '% belongs to a published version and is immutable', TG_TABLE_NAME; END IF;
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER permitted_unit_guard BEFORE INSERT OR UPDATE OR DELETE ON permitted_unit FOR EACH ROW EXECUTE FUNCTION tcm_guard_grandchild();
CREATE TRIGGER specimen_stability_rule_guard BEFORE INSERT OR UPDATE OR DELETE ON specimen_stability_rule FOR EACH ROW EXECUTE FUNCTION tcm_guard_grandchild();
CREATE TRIGGER calculation_input_guard BEFORE INSERT OR UPDATE OR DELETE ON calculation_input FOR EACH ROW EXECUTE FUNCTION tcm_guard_grandchild();
