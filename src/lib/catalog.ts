// Read-side repository for catalog browsing and the Test Code detail page.
import { q } from "./db";

export type CatalogRow = {
  canonical_code: string; canonical_name: string; short_name: string; test_type: string; clinical_domain: string;
  version_number: string; lifecycle_status: string; availability_status: string; system_key: string | null; scale: string | null;
  loinc_code: string | null; specimen_names: string[];
};

export async function listCatalog(filter?: { domain?: string; type?: string; status?: string; text?: string }) {
  const where = ["is_current"];
  const params: unknown[] = [];
  if (filter?.domain) { params.push(filter.domain); where.push(`clinical_domain = $${params.length}`); }
  if (filter?.type) { params.push(filter.type); where.push(`test_type = $${params.length}`); }
  if (filter?.status === "issues") where.push(`(availability_status <> 'ACTIVE' OR lifecycle_status <> 'PUBLISHED')`);
  if (filter?.text) { params.push(`%${filter.text}%`); where.push(`(canonical_name ILIKE $${params.length} OR canonical_code ILIKE $${params.length} OR loinc_code ILIKE $${params.length} OR array_to_string(synonyms,' ') ILIKE $${params.length})`); }
  return q<CatalogRow>(`SELECT canonical_code, canonical_name, short_name, test_type, clinical_domain, version_number, lifecycle_status,
      availability_status, system_key, scale, loinc_code, specimen_names
    FROM search_document WHERE ${where.join(" AND ")} ORDER BY clinical_domain, test_type DESC, canonical_name`, params);
}

export async function catalogStats() {
  const [s] = await q<{ codes: number; versions: number; terms: number; mappings: number; panels: number; calculated: number; issues: number }>(`
    SELECT (SELECT count(*)::int FROM test_code) codes, (SELECT count(*)::int FROM test_code_version) versions,
      (SELECT count(*)::int FROM test_code_term) terms, (SELECT count(*)::int FROM standard_mapping) mappings,
      (SELECT count(*)::int FROM test_code WHERE test_type='PANEL') panels, (SELECT count(*)::int FROM test_code WHERE test_type='CALCULATED') calculated,
      (SELECT count(*)::int FROM search_document WHERE is_current AND (availability_status <> 'ACTIVE' OR lifecycle_status <> 'PUBLISHED')) issues`);
  return s;
}

export async function getTestCode(code: string, version?: string) {
  const [tc] = await q(`SELECT t.*, r.canonical_code AS replaced_by_code, r.canonical_name AS replaced_by_name
    FROM test_code t LEFT JOIN test_code r ON r.test_code_id = t.replaced_by_test_code_id WHERE t.canonical_code = $1`, [code]);
  if (!tc) return null;
  const versions = await q(`SELECT * FROM test_code_version WHERE test_code_id = $1 ORDER BY string_to_array(version_number,'.')::int[] DESC`, [tc.test_code_id]);
  const [head] = await q<{ test_code_version_id: string }>(`SELECT test_code_version_id FROM search_document WHERE test_code_id=$1 AND is_current`, [tc.test_code_id]);
  const current = (version ? versions.find((v) => v.version_number === version) : null) ?? versions.find((v) => v.test_code_version_id === head?.test_code_version_id) ?? versions[0];
  const vid = current.test_code_version_id;

  const [semantic] = await q(`SELECT * FROM observation_semantic WHERE test_code_version_id=$1`, [vid]);
  const terms = await q(`SELECT term_text, term_type, is_preferred FROM test_code_term WHERE test_code_version_id=$1 ORDER BY is_preferred DESC, term_type, term_text`, [vid]);
  const mappings = await q(`SELECT * FROM standard_mapping WHERE test_code_version_id=$1 ORDER BY is_primary DESC, standard_system`, [vid]);
  const results = await q(`SELECT rd.*, coalesce((SELECT json_agg(pu ORDER BY pu.is_default DESC) FROM permitted_unit pu WHERE pu.result_definition_id = rd.result_definition_id), '[]') units
    FROM test_result_definition rd WHERE test_code_version_id=$1`, [vid]);
  const specimens = await q(`SELECT sr.*, coalesce((SELECT json_agg(s ORDER BY s.minimum_temperature DESC) FROM specimen_stability_rule s WHERE s.specimen_requirement_id = sr.specimen_requirement_id), '[]') stability
    FROM specimen_requirement sr WHERE test_code_version_id=$1`, [vid]);
  const components = await q(`SELECT pc.sequence_number, pc.component_role, t.canonical_code, t.canonical_name, t.test_type, cv.version_number, cv.lifecycle_status, cv.availability_status
    FROM panel_component pc JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id JOIN test_code t ON t.test_code_id = cv.test_code_id
    WHERE pc.panel_test_code_version_id = $1 ORDER BY pc.sequence_number`, [vid]);
  const usedInPanels = await q(`SELECT DISTINCT t.canonical_code, t.canonical_name FROM panel_component pc
    JOIN test_code_version pv ON pv.test_code_version_id = pc.panel_test_code_version_id JOIN test_code t ON t.test_code_id = pv.test_code_id
    JOIN test_code_version cv ON cv.test_code_version_id = pc.component_test_code_version_id
    WHERE cv.test_code_id = $1 AND pv.test_code_version_id IN (SELECT test_code_version_id FROM search_document WHERE is_current) ORDER BY 1`, [tc.test_code_id]);
  const [calc] = await q(`SELECT cd.*, coalesce((SELECT json_agg(json_build_object('role', ci.input_role, 'code', t.canonical_code, 'unit', ci.unit_required) ORDER BY ci.sequence)
      FROM calculation_input ci LEFT JOIN test_code_version iv ON iv.test_code_version_id = ci.input_test_code_version_id LEFT JOIN test_code t ON t.test_code_id = iv.test_code_id
      WHERE ci.calculation_id = cd.calculation_id), '[]') inputs FROM calculation_definition cd WHERE test_code_version_id=$1`, [vid]);
  const usage = await q(`SELECT u.* FROM test_code_usage u JOIN test_code_version v ON v.test_code_version_id = u.test_code_version_id WHERE v.test_code_id=$1 ORDER BY usage_type, consumer_id`, [tc.test_code_id]);
  const localCodes = await q(`SELECT l.* FROM local_code_mapping l JOIN test_code_version v ON v.test_code_version_id = l.test_code_version_id WHERE v.test_code_id=$1`, [tc.test_code_id]);
  const approvals = await q(`SELECT * FROM approval WHERE test_code_version_id=$1 ORDER BY signed_at`, [vid]);
  const audit = await q(`SELECT a.*, v.version_number FROM audit_event a JOIN test_code_version v ON v.test_code_version_id = a.test_code_version_id WHERE v.test_code_id=$1 ORDER BY timestamp_utc DESC LIMIT 20`, [tc.test_code_id]);
  const provenance = await q(`SELECT * FROM data_provenance WHERE test_code_version_id=$1`, [vid]);

  return { tc, versions, current, semantic, terms, mappings, results, specimens, components, usedInPanels, calc, usage, localCodes, approvals, audit, provenance };
}

export type TestCodeDetail = NonNullable<Awaited<ReturnType<typeof getTestCode>>>;
