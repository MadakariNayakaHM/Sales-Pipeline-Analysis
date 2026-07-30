# Aggroso Backend

Node.js/Express API for the **Retrospective Analytics Workbench** — a deterministic sales pipeline analytics backend where AI is used only for planning (proposals) and interpretation, never for numerical calculations.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js |
| Framework | Express 4 |
| Database | MongoDB via Mongoose 8 |
| Auth | JWT (`jsonwebtoken`) + bcrypt password hashing |
| AI providers | Groq, OpenAI, Anthropic (configurable via env) |
| Testing | Node.js built-in test runner |

## Project Structure

```
Backend/
├── .env.example
├── FLOW.md                      # Detailed end-to-end workflow doc
├── package.json
├── sample-data/
│   └── sales_pipeline_sample.csv
├── scripts/
│   └── smoke_reupload.js
├── src/
│   ├── server.js                # Entry point
│   ├── app.js                   # Express app, CORS, route mounting
│   ├── config/
│   │   └── db.js                # MongoDB connection
│   ├── middleware/
│   │   └── auth.js              # JWT requireAuth middleware
│   ├── routes/
│   │   ├── auth.js
│   │   ├── datasets.js
│   │   └── analysis.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── datasetController.js
│   │   └── analysisController.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Dataset.js
│   │   ├── Deal.js
│   │   ├── DatasetProfile.js
│   │   ├── DatasetIssue.js
│   │   ├── AnalysisProposal.js
│   │   └── AnalysisSession.js
│   ├── services/
│   │   ├── analyticsEngine.js   # Deterministic calculators (no AI)
│   │   ├── agentService.js      # AI proposal + interpretation + copilot
│   │   └── interpretationService.js
│   └── utils/
│       ├── dataContract.js      # Canonical field aliases and normalization
│       ├── datasetValidation.js # Row-level quality checks
│       └── stalenessAssessment.js
└── tests/
    ├── analyticsEngine.test.js
    ├── datasetValidation.test.js
    └── stalenessAssessment.test.js
```

## Canonical Data Contract

The backend accepts sales pipeline CSV/JSON records and normalizes them to a single canonical schema.

**Required fields:** `deal_id`, `deal_name`, `amount`, `stage`, `created_at`, `owner`, `region`

**Optional fields:** `closed_at`

**Stage values (normalized):** `Discovery`, `Proposal`, `Negotiation`, `Won`, `Lost`

Common source column aliases are auto-mapped at ingestion (for example `id` → `deal_id`, `value` → `amount`, `close_date` → `closed_at`). See `src/utils/dataContract.js` for the full alias list.

## Core Responsibilities

1. Authenticate users and issue JWT tokens.
2. Ingest datasets, validate rows, and persist quality issues.
3. Generate dataset profiles (row counts, date ranges, stage distribution, null rates).
4. Use AI to propose analyses; store proposals as pending until approved.
5. Run approved analyses through deterministic calculators only.
6. Generate AI interpretation from calculated results (observations, correlations, hypotheses).
7. Persist sessions, support save/edit/rerun, and assess conclusion staleness after dataset updates.

## Deterministic Analytics

Implemented in `src/services/analyticsEngine.js`:

| Analysis type | Calculator | Output |
| --- | --- | --- |
| `win_rate_by_owner` | `winRateByDimension(deals, "owner")` | Bar chart + evidence by owner |
| `win_rate_by_region` | `winRateByDimension(deals, "region")` | Bar chart + evidence by region |
| `stage_conversion` | `stageConversion(deals)` | Funnel chart + stage conversion rates |
| `average_cycle_time` | `averageCycleTime(deals)` | Line chart + per-deal cycle days |

Rules:
- No LLM calls in the calculator layer.
- Same input produces the same output.
- Every evidence row includes `calculation_id` and `record_ids`.

## API Reference

Base path: `/aggroso/api/v1`

Health check (no auth): `GET /health`

### Auth

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/register` | Create account (`full_name`, `email`, `password`) |
| POST | `/auth/login` | Sign in, returns JWT |
| GET | `/auth/me` | Current user profile (requires auth) |

### Datasets

All routes require `Authorization: Bearer <token>`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/datasets/ingest` | Ingest records with optional field mapping |
| POST | `/datasets/:datasetId/reupload` | Upload updated dataset version |
| GET | `/datasets/:datasetId/profile` | Profile summary and issue counts |
| GET | `/datasets/:datasetId/issues?limit=100` | Paginated validation issues |

**Ingest body shape:**

```json
{
  "dataset_name": "Q1 Pipeline",
  "source_type": "csv",
  "records": [{ "deal_id": "D-1", "...": "..." }],
  "mapping": { "deal_id": "id", "amount": "value" }
}
```

### Analysis

| Method | Path | Description |
| --- | --- | --- |
| POST | `/analysis/proposals` | Generate AI proposals for a dataset |
| GET | `/analysis/proposals/:datasetId` | List proposals for dataset |
| POST | `/analysis/proposals/:proposalId/approve` | Approve proposal (required before run) |
| POST | `/analysis/proposals/:proposalId/reject` | Reject proposal with reason |
| POST | `/analysis/run` | Execute approved proposal |
| GET | `/analysis/sessions` | List sessions (filter by status, dataset, query) |
| GET | `/analysis/sessions/:sessionId` | Get session with chart, evidence, interpretation |
| GET | `/analysis/sessions/:sessionId/export` | Export session as CSV |
| GET | `/analysis/sessions/compare/export` | Export compared sessions |
| POST | `/analysis/sessions/:sessionId/save` | Mark session as saved |
| PATCH | `/analysis/sessions/:sessionId/interpretation` | Edit interpretation or finalize decision |
| POST | `/analysis/sessions/:sessionId/rerun` | Re-run analysis; update prior session staleness |
| POST | `/analysis/sessions/:sessionId/copilot` | Session-scoped AI copilot Q&A |
| POST | `/analysis/sessions/:sessionId/finalize-assist` | AI assist for finalize fields (non-verdict) |

**Run body shape:**

```json
{
  "proposal_id": "...",
  "period_current": { "start": "2026-01-01T00:00:00.000Z", "end": "2026-03-31T23:59:59.999Z" },
  "period_compare": { "start": "2025-10-01T00:00:00.000Z", "end": "2025-12-31T23:59:59.999Z" },
  "ai_options": { "provider": "groq", "model": "llama-3.3-70b-versatile" }
}
```

## Environment Variables

Copy `.env.example` to `.env`:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>/<db>?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_long_random_secret
JWT_EXPIRES_IN=7d

# CORS — set to your frontend origin in production
CORS_ORIGIN=http://localhost:5173

# AI provider (groq | openai | anthropic | custom)
AI_PROVIDER=groq
GROQ_API_KEY=
GROQ_MODEL=llama-3.3-70b-versatile
GROQ_BASE_URL=https://api.groq.com/openai/v1

OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini

ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-3-5-haiku-latest
```

## Local Development

**Prerequisites:** Node.js 18+, MongoDB instance (local or Atlas).

```bash
cd Backend
cp .env.example .env
# Edit .env with your MongoDB URI, JWT secret, and AI API key
npm install
npm run dev
```

Server starts at [http://localhost:5000](http://localhost:5000).

Verify: `GET http://localhost:5000/health` → `{ "status": "ok" }`

## Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start server (production) |
| `npm run dev` | Start with nodemon (auto-reload) |
| `npm test` | Run unit tests |

## Testing

```bash
npm test
```

Tests cover:
- Deterministic calculator output (`analyticsEngine.test.js`)
- Dataset validation rules (`datasetValidation.test.js`)
- Staleness assessment policy (`stalenessAssessment.test.js`)

Sample smoke script for reupload flow:

```bash
node scripts/smoke_reupload.js
```

## Staleness Detection

When a user reuploads an updated dataset and reruns a prior session, the backend compares new vs. previous chart output via `comparePeriods` and `assessStalenessStatus`. Prior saved sessions can be marked:

- **fresh** — Results unchanged
- **stale** — Metrics shifted but not decisively contradicted
- **contradicted** — Significant divergence, especially for finalized conclusions

## Production

**Live API:** [https://sales-pipeline-analysis.onrender.com](https://sales-pipeline-analysis.onrender.com)

Deploy to Render (or similar) with:
- Start command: `npm start`
- Environment variables from `.env.example`
- `CORS_ORIGIN` set to your frontend URL (default in code: `https://sales-pipeline-ai-h4qg.onrender.com`)

## Related Documentation

- [FLOW.md](./FLOW.md) — Step-by-step backend workflow from auth to staleness checks
- [Frontend README](../Frontend/README.md) — UI workflow and API client usage
- [Project README](../README.md) — Full-stack setup from local to production
