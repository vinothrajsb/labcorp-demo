-- MVP support objects (documented deviations from the base spec model)

-- Points a retired / not-for-new-use code at the code that should be used instead.
-- (Spec only has replacement_code on STANDARD_MAPPING; the catalog needs the same at code level.)
ALTER TABLE test_code ADD COLUMN replaced_by_test_code_id uuid REFERENCES test_code(test_code_id);

-- Daily LLM token ledger, enforcing LLM_DAILY_TOKEN_CAP inside the app.
CREATE TABLE llm_usage (
  usage_date   date PRIMARY KEY,
  tokens       int NOT NULL DEFAULT 0,
  calls        int NOT NULL DEFAULT 0
);
