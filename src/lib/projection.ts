// Builds the denormalized search projection (search_document) from the normalized master.
// The projection is disposable: it can be rebuilt at any time from the master tables.
import type { PoolClient } from "pg";
import { pool } from "./db";
import { componentKey, systemKey } from "./normalize";

const HEAD_VERSION_SQL = `
  -- head version per test code: latest PUBLISHED, else latest by created order
  SELECT DISTINCT ON (v.test_code_id) v.test_code_version_id
  FROM test_code_version v
  WHERE v.lifecycle_status <> 'WITHDRAWN'
  ORDER BY v.test_code_id,
           (v.lifecycle_status = 'PUBLISHED') DESC,
           string_to_array(v.version_number, '.')::int[] DESC
`;

export async function rebuildSearchProjection(client?: PoolClient) {
  const c = client ?? (await pool.connect());
  try {
    await c.query("DELETE FROM search_document");
    const rows = await c.query(`
      WITH head AS (${HEAD_VERSION_SQL})
      SELECT v.test_code_version_id, v.test_code_id, t.canonical_code, t.canonical_name, t.short_name, t.description,
             v.version_number, v.lifecycle_status, v.availability_status,
             (v.test_code_version_id IN (SELECT test_code_version_id FROM head)) AS is_current,
             t.test_type, t.orderability, t.clinical_domain,
             os.component_display, os.property_code, os.time_aspect_code, os.system_code, os.scale_code, os.method_display,
             (SELECT array_agg(DISTINCT sr.specimen_type_display) FROM specimen_requirement sr WHERE sr.test_code_version_id = v.test_code_version_id) AS specimen_names,
             (SELECT array_agg(DISTINCT term_text) FROM test_code_term tt WHERE tt.test_code_version_id = v.test_code_version_id) AS synonyms,
             (SELECT sm.code FROM standard_mapping sm WHERE sm.test_code_version_id = v.test_code_version_id AND sm.standard_system='LOINC' AND sm.is_primary LIMIT 1) AS loinc_code,
             (SELECT sm.display FROM standard_mapping sm WHERE sm.test_code_version_id = v.test_code_version_id AND sm.standard_system='LOINC' AND sm.is_primary LIMIT 1) AS loinc_display,
             (SELECT sm.mapping_status FROM standard_mapping sm WHERE sm.test_code_version_id = v.test_code_version_id AND sm.standard_system='LOINC' AND sm.is_primary LIMIT 1) AS loinc_status,
             (SELECT array_agg(DISTINCT sm.code) FROM standard_mapping sm WHERE sm.test_code_version_id = v.test_code_version_id AND sm.standard_system LIKE 'CDISC%') AS cdisc_terms,
             (SELECT rd.result_data_type FROM test_result_definition rd WHERE rd.test_code_version_id = v.test_code_version_id LIMIT 1) AS result_type,
             (SELECT array_agg(DISTINCT pu.unit_display) FROM test_result_definition rd JOIN permitted_unit pu ON pu.result_definition_id = rd.result_definition_id WHERE rd.test_code_version_id = v.test_code_version_id) AS units
      FROM test_code_version v
      JOIN test_code t ON t.test_code_id = v.test_code_id
      LEFT JOIN observation_semantic os ON os.test_code_version_id = v.test_code_version_id
      WHERE v.lifecycle_status <> 'WITHDRAWN'
    `);

    for (const r of rows.rows) {
      const searchable = [
        r.canonical_code, r.canonical_name, r.short_name, r.description,
        r.component_display, r.method_display, r.clinical_domain,
        ...(r.specimen_names ?? []), ...(r.synonyms ?? []),
        r.loinc_code, r.loinc_display, ...(r.cdisc_terms ?? []),
      ].filter(Boolean).join(" | ");
      await c.query(
        `INSERT INTO search_document (test_code_version_id, test_code_id, canonical_code, canonical_name, short_name, description,
          version_number, lifecycle_status, availability_status, is_current, test_type, orderability, clinical_domain,
          analyte_component, component_key, property, time_aspect, system_key, scale, method, specimen_names, synonyms,
          loinc_code, loinc_status, cdisc_terms, result_type, units, searchable_text)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)`,
        [
          r.test_code_version_id, r.test_code_id, r.canonical_code, r.canonical_name, r.short_name, r.description,
          r.version_number, r.lifecycle_status, r.availability_status, r.is_current, r.test_type, r.orderability, r.clinical_domain,
          r.component_display, r.component_display ? componentKey(r.component_display) : null, r.property_code, r.time_aspect_code,
          r.system_code ? systemKey(r.system_code) : null, r.scale_code, r.method_display, r.specimen_names ?? [], r.synonyms ?? [],
          r.loinc_code, r.loinc_status, r.cdisc_terms ?? [], r.result_type, r.units ?? [], searchable,
        ],
      );
    }
    return rows.rowCount ?? 0;
  } finally {
    if (!client) c.release();
  }
}
