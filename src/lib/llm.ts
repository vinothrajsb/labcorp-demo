// LLM edge functions (parse fallback, summary polish, embeddings). Everything here is optional:
// with no OPENAI_API_KEY, or once the daily token cap is reached, callers fall back to rules.
import OpenAI from "openai";
import { q } from "./db";

let client: OpenAI | null = null;
function getClient() {
  if (!process.env.OPENAI_API_KEY) return null;
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.OPENAI_BASE_URL || undefined });
  return client;
}

export const llmEnabled = () => !!process.env.OPENAI_API_KEY;
const MODEL = () => process.env.LLM_MODEL || "gpt-5.6-luna";
const CAP = () => Number(process.env.LLM_DAILY_TOKEN_CAP || 300000);

export async function budgetRemaining(): Promise<number> {
  const rows = await q<{ tokens: number }>(`SELECT tokens FROM llm_usage WHERE usage_date = (now() at time zone 'utc')::date`);
  return CAP() - (rows[0]?.tokens ?? 0);
}

async function record(tokens: number) {
  await q(`INSERT INTO llm_usage (usage_date, tokens, calls) VALUES ((now() at time zone 'utc')::date, $1, 1)
           ON CONFLICT (usage_date) DO UPDATE SET tokens = llm_usage.tokens + $1, calls = llm_usage.calls + 1`, [tokens]);
}

async function chatJSON<T>(system: string, user: string, maxTokens = 400): Promise<T | null> {
  const c = getClient();
  if (!c || (await budgetRemaining()) <= 0) return null;
  try {
    const res = await c.chat.completions.create({
      model: MODEL(),
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
      max_completion_tokens: maxTokens,
    });
    await record(res.usage?.total_tokens ?? maxTokens);
    const txt = res.choices[0]?.message?.content;
    return txt ? (JSON.parse(txt) as T) : null;
  } catch (e) {
    console.warn("[llm] call failed, falling back to rules:", (e as Error).message);
    return null;
  }
}

export type LlmParse = { analyte: string | null; specimen: string | null; scale: "quantitative" | "qualitative" | null; test_type: "analyte" | "panel" | "calculated" | null; fasting: boolean; restated: string };

/** Only used when the rules parser is not confident. Output is re-validated by the rules parser. */
export async function llmParse(text: string): Promise<LlmParse | null> {
  return chatJSON<LlmParse>(
    `You convert a laboratory test request into standard laboratory terminology. Return JSON with keys:
analyte (standard analyte name, e.g. "Hemoglobin A1c", or null), specimen ("serum", "plasma", "whole blood", "urine", "csf", "swab" or null),
scale ("quantitative", "qualitative" or null), test_type ("analyte", "panel", "calculated" or null), fasting (boolean),
restated (a short canonical restatement, e.g. "quantitative hemoglobin a1c whole blood").
Never invent codes. If the request is not about a lab test, set analyte to null.`,
    text,
  );
}

export async function llmSummarize(payload: object): Promise<string | null> {
  const r = await chatJSON<{ summary: string }>(
    `You write a 2-3 sentence plain-English summary for a lab catalog analyst. You are given a decision that has ALREADY been made by
deterministic rules. Do not change the recommendation, do not add facts, codes or numbers that are not in the input. Return JSON {"summary": "..."}.`,
    JSON.stringify(payload),
    300,
  );
  return r?.summary ?? null;
}

export async function embed(texts: string[]): Promise<number[][] | null> {
  const c = getClient();
  if (!c || (await budgetRemaining()) <= 0) return null;
  try {
    const res = await c.embeddings.create({ model: process.env.EMBEDDING_MODEL || "text-embedding-3-small", input: texts });
    await record(res.usage?.total_tokens ?? 0);
    return res.data.map((d) => d.embedding);
  } catch (e) {
    console.warn("[llm] embeddings failed:", (e as Error).message);
    return null;
  }
}
