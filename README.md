# Test Code Master MVP: Global Test Catalog

**Live demo:** https://labcorp-test-code-master.onrender.com (free tier: the first load after idle takes about a minute)

Phase 1 ("search-first") MVP of the Test Code Master for the Central Lab modernization. A user describes a laboratory test in plain English. The system:

1. reads the request
2. searches the catalog
3. ranks existing Test Codes and explains why each one matched
4. flags duplicates and data-quality problems
5. recommends **reusing** a code, **choosing a variant**, **using a replacement** or **creating a new code**.

> All catalog content is **synthetic**. Public LOINC / CDISC / UCUM / SNOMED codes are used for realism only (see `ASSUMPTIONS_AND_VALIDATION.md`).

## Quick start

You need Node 20+ and one Postgres 16 database with the `vector` and `pg_trgm` extensions. Any of these work:

| Option | How |
|---|---|
| Neon (no install) | Create a free project at neon.tech and copy the connection string, including `?sslmode=require` |
| Supabase (no install) | Create a project, then copy the Postgres connection string |
| Local Docker | `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres pgvector/pgvector:pg16` and run `createdb tcm` |

```bash
cp .env.example .env          # set DATABASE_URL (and optionally OPENAI_API_KEY)
npm install
npm run db:setup              # create schema + load the synthetic catalog (134 codes)
npm run dev                   # http://localhost:3000
```

Optional:

```bash
npm run db:embed              # semantic vectors for search (needs OPENAI_API_KEY)
npm run eval                  # 66-case search evaluation, expects 100%
npx tsx scripts/ask.ts "fasting blood sugar"   # run the agent from the command line
```

### OpenAI ("Luna") configuration

The app runs fully **without** a key; everything below is rules-based. With a key, AI is used in exactly two places:

1. **Interpreting unclear wording.** This runs only when the rule-based parser's confidence is below 0.6. The AI's interpretation is then re-checked against the catalog vocabulary, so it can't invent an analyte.
2. **Phrasing a 2–3 sentence summary** of a result the rules have already decided. This loads after the results.

Optional semantic vectors are a third use (`npm run db:embed`).

```
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-5.6-luna            # any chat-completions model with JSON mode
EMBEDDING_MODEL=text-embedding-3-small
LLM_DAILY_TOKEN_CAP=300000        # app-side cap; on top of the OpenAI project hard limit
```

Also set a **hard spend limit on the OpenAI project**: Project settings → Limits → Spend → enforce hard limit. When either cap trips, the app keeps working on rules only.

## Phase 2: draft, review, publish, version, retire

The full Test Code lifecycle runs in the app. Switch roles in the sidebar (Requester, Scientific SME, QA); there is no real login in the MVP (A-28).

| Step | Who | What happens |
|---|---|---|
| Start a draft | Requester | From an Ask result. **No match** gives a pre-filled draft. **Duplicate warning** needs a written justification (A-22). For an existing code, use **Start a new version**. |
| Enrich standards | Requester | `lookup_standard` proposes LOINC / CDISC codes with a match % and reasons. Proposed mappings must be accepted (A-23). |
| Validate | System | PASS / WARNING / BLOCKER, live in the editor. Blockers stop submission. |
| Submit | Requester | The system decides whether the change is material, from the analyte, specimen, scale, unit, formula, LOINC and components (A-15). It sets the version number: major for material, minor otherwise (A-16). It also routes the draft: SME review, or straight to QA for non-material changes (A-14). |
| Scientific review | SME | Approve, or request changes. The author can't review their own work (A-17). |
| QA approval | QA | Set the effective date and sign. The version is published as immutable and the previous version becomes superseded (A-18, A-19). |
| Retire | QA | Shows impact first: studies, assays, kits, panels and calculations. Requires a reason and signature; an optional replacement redirects search (A-12, A-20). |

Every step writes approvals and audit events, and the database refuses edits to published content.

```bash
npm run test:lifecycle   # scripted end-to-end run of the whole lifecycle (on a fresh seed)
```

## What's in the box

| Area | Where |
|---|---|
| Canonical relational model, 19 tables + search projection | `db/migrations/001_schema.sql`, `002_mvp_support.sql` |
| ERD | `docs/ERD.md` |
| Synthetic catalog: 134 codes, 140 versions, ~690 names, ~630 standard mappings | `src/data/catalog.ts`, `src/data/specimens.ts`, `scripts/seed.ts` |
| Search projection builder | `src/lib/projection.ts` |
| `parse_request` tool (rules) | `src/lib/search/parser.ts`, `src/lib/search/vocab.ts` |
| `search_test_codes` tool (hybrid retrieval, weighted scoring, classification, recommendation) | `src/lib/search/engine.ts` |
| `validate_test_code` tool (PASS / WARNING / BLOCKER) | `src/lib/validation.ts` |
| Test Code Orchestrator (fixed pipeline) | `src/lib/agent/orchestrator.ts` |
| AI edge functions + token cap | `src/lib/llm.ts` |
| REST API | `src/app/api/**` |
| UI: Ask, Browse catalog, Test Code detail, Request log | `src/app/**`, `src/components/**` |
| Search evaluation set | `src/data/searchEval.ts`, `scripts/eval.ts` |
| Draft service + `create_draft` / `lookup_standard` tools | `src/lib/drafts.ts`, `src/lib/standards.ts` |
| Review / publish / retire workflow | `src/lib/workflow.ts`, `db/migrations/003_phase2_workflow.sql` |
| Assumptions for SMEs (28, shown in the app) | `src/data/assumptions.ts`, `ASSUMPTIONS_AND_VALIDATION.md` |

## Architecture

```
UI (Next.js) / REST API / Atlas (future) / mock requests
        │  one request contract: POST /api/ask { text, channel, requester }
        ▼
Test Code Orchestrator  (fixed pipeline, logs every step)
  1. parse_request      rules first ──(low confidence only)──► AI fallback ──► re-validated by rules
  2. search_test_codes  exact code │ synonyms │ analyte │ full-text │ fuzzy │ vector (optional)
                        → weighted scoring with reasons → classification → recommendation
  3. explain            template summary; optional AI rewording of the decided result
        ▼
Search projection (search_document)  ◄── rebuilt from ──  normalized master (test_code, versions, …)
                                                          + approvals, audit_event (append-only), provenance
```

Design rules taken from the spec:

- **The AI never decides.** Matching, duplicate detection, validation and the recommendation are deterministic and reproducible.
- **The AI never writes master data.** Published versions are immutable, and changes create new versions.
- **Search is decoupled from the master model.** The projection can be rebuilt or moved to another search engine without touching the master.
- **Not Test-Code-specific.** The parser vocabulary comes from the catalog's own names table, so another master-data domain (Assay Master, Study Setup) can reuse the pipeline.

### How ranking works

Each candidate is scored on explicit features. The weights are in `WEIGHTS` in `engine.ts` and are MVP tuning parameters, not clinical rules:

- exact code or LOINC
- analyte (exact or variant)
- synonym hit
- specimen (match or mismatch)
- result scale
- test type
- method
- fasting / challenge
- lifecycle status
- LOINC status
- text relevance

The score is normalized to 0–100% of what this request could earn. Every feature that fired becomes a ✓ / ✕ / ! reason in the UI.

Each candidate is then classified as one of:

- **Exact match**
- **Probable duplicate** (same analyte + specimen + scale + method as a better match)
- **Related, different**
- **Not for new use**
- **Weak match**

Recommendations: `REUSE`, `DUPLICATE_WARNING` (when the user asked to *create* something that exists), `CHOOSE_VARIANT`, `USE_REPLACEMENT`, `CREATE_NEW` (with a proposed definition), `CLARIFY`.

## Demo script

| Ask | What it shows |
|---|---|
| *I need a quantitative serum/plasma glucose test for a clinical study.* | Scenario A: reuse GLUC_SERPL at 100%; flags GLUC_SP_LEGACY as a catalog duplicate |
| *Create a blood sugar test using serum.* | Scenario B: "blood sugar" = glucose; warns not to create a duplicate |
| *We need an anti-Mullerian hormone test for a fertility study* | Scenario C: no match; proposes a new definition |
| *glucose* | Several valid variants, so it asks which specimen |
| *eGFR 2009* | Retired test; points to the CKD-EPI 2021 replacement |
| *amylase for a new study* | Restricted to existing studies; recommends lipase |
| *vitamin D* | A draft already exists; coordinate instead of duplicating |
| *Na* | Finds sodium and flags a conflicting legacy synonym on a potassium record |
| *sweat chloride* | The analyte exists, but not for that specimen, so it recommends a new code |
| *hemoglobn a1c* | Typo tolerance |
| *CH1032* or *2345-7* | Legacy LIS code / LOINC lookup |

Then open **Browse catalog → Renal Function Panel (legacy)**. Validation shows a BLOCKER because a component is retired. Also look at **Calcium, Ionized**, which has a conflicting LOINC mapping.

## Deploy to Vercel + Neon (~10 min, no terminal)

`npm run build` first runs `scripts/ensure-db.ts`. If the database is empty, it creates the schema and loads the synthetic catalog. It never wipes existing data.

1. Go to vercel.com/new and import `Honeycomb-Technologies-Ltd/labcorp-mvp`. Grant the Vercel GitHub app access to the repo if asked. Click **Deploy**. The first build has no database yet, so pages will error; that's expected.
2. In the project, open **Storage**, create a **Neon** Postgres database and connect it to the project. This adds `DATABASE_URL`.
3. Open **Deployments**, then **Redeploy**. This build loads the catalog. Open the `.vercel.app` URL.
4. Optional: add `OPENAI_API_KEY` / `LLM_MODEL` under **Settings → Environment Variables** and redeploy.
