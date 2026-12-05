// Computes embeddings for the search projection (optional - needs OPENAI_API_KEY).
// Usage: npm run db:embed   (re-run after re-seeding)
import "dotenv/config";
import { pool, q } from "../src/lib/db";
import { embed, llmEnabled } from "../src/lib/llm";

(async () => {
  if (!llmEnabled()) { console.log("OPENAI_API_KEY not set - skipping embeddings (search runs rules + full-text + fuzzy only)."); process.exit(0); }
  const rows = await q<{ id: string; text: string }>(`SELECT test_code_version_id id, searchable_text text FROM search_document WHERE is_current`);
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50);
    const vecs = await embed(batch.map((r) => r.text));
    if (!vecs) { console.error("Embedding call failed - check key, model name and budget."); process.exit(1); }
    for (let j = 0; j < batch.length; j++) await q(`UPDATE search_document SET embedding = $1::vector WHERE test_code_version_id = $2`, [`[${vecs[j].join(",")}]`, batch[j].id]);
    console.log(`embedded ${Math.min(i + 50, rows.length)}/${rows.length}`);
  }
  await pool.end();
})();
