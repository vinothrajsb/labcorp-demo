import { q } from "./db";

export type Settings = {
  sme_review_required: boolean;
  sme_bypass_for_non_material: boolean;
  max_panel_depth: number;
  require_loinc_for_orderable_analyte: boolean;
  allow_self_approval: boolean;
  allow_backdated_effective_date: boolean;
};

const DEFAULTS: Settings = {
  sme_review_required: true,
  sme_bypass_for_non_material: true,
  max_panel_depth: 3,
  require_loinc_for_orderable_analyte: true,
  allow_self_approval: false,
  allow_backdated_effective_date: false,
};

export async function getSettings(): Promise<Settings> {
  try {
    const rows = await q<{ key: keyof Settings; value: never }>(`SELECT key, value FROM tcm_setting`);
    return { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  } catch {
    return DEFAULTS;
  }
}

export async function listSettings() {
  return q<{ key: string; value: unknown; description: string; assumption_id: string | null }>(`SELECT * FROM tcm_setting ORDER BY assumption_id, key`);
}
