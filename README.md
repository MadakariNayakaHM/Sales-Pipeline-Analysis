# Aggroso — Retrospective Analytics Workbench

A full-stack sales pipeline analytics platform that combines **deterministic backend calculations** with **AI-assisted planning and interpretation**, always keeping a human in the loop.

Upload historical CRM deal data, validate quality, approve AI-proposed analyses, review evidence-backed charts, edit interpretations, save sessions, and detect when conclusions become stale after data updates.

## Live Demo

| Service | URL |
| --- | --- |
| **Frontend (UI)** | [https://sales-pipeline-ai-h4qg.onrender.com](https://sales-pipeline-ai-h4qg.onrender.com) |
| **Backend (API)** | [https://sales-pipeline-analysis.onrender.com](https://sales-pipeline-analysis.onrender.com) |
| **Health check** | [https://sales-pipeline-analysis.onrender.com/health](https://sales-pipeline-analysis.onrender.com/health) |

## Repository Layout

```
aggroso/
├── Frontend/          # React + Vite SPA
├── Backend/           # Express + MongoDB API
│   ├── FLOW.md        # Detailed backend workflow reference
│   └── sample-data/   # Sample CSV for testing
└── README.md          # This file
```

## Architecture Overview

```mermaid
flowchart LR
  subgraph Client["Frontend (React + Vite)"]
    CSV[CSV Upload & Mapping]
    UI[Workflow UI]
    Charts[Recharts Visualizations]
  end

  subgraph Server["Backend (Express + MongoDB)"]
    Auth[JWT Auth]
    Validate[Validation & Profiling]
    Calc[Deterministic Analytics Engine]
    AI[AI Agent Service]
    Sessions[Session & Staleness Store]
  end

  CSV --> Validate
  UI --> Auth
  UI --> AI
  Validate --> Calc
  AI -->|proposals & interpretation only| UI
  Calc -->|charts & evidence| Charts
  Calc --> Sessions
  AI --> Sessions
```

### Design Principles

1. **AI plans and interprets; code calculates** — Win rates, conversion funnels, and cycle times are computed by deterministic JavaScript. LLMs never produce the numbers shown in charts.
2. **Explicit approval gate** — No analysis runs until the user approves a proposal.
3. **Evidence-linked conclusions** — Interpretations reference `calculation_id` and `record_id` values from backend output.
4. **Session lifecycle** — Draft → save → finalize → rerun → staleness check when data changes.

## End-to-End Workflow

```mermaid
sequenceDiagram
  actor User
  participant FE as Frontend
  participant BE as Backend
  participant AI as AI Provider
  participant DB as MongoDB

  User->>FE: Register / Login
  FE->>BE: POST /auth/login
  BE-->>FE: JWT token

  User->>FE: Upload CSV + review mapping
  FE->>BE: POST /datasets/ingest
  BE->>DB: Validate, store deals & issues
  BE-->>FE: Profile + issue counts

  User->>FE: Generate proposals
  FE->>BE: POST /analysis/proposals
  BE->>AI: Schema + profile (planner)
  AI-->>BE: Proposed analyses
  BE-->>FE: Proposal cards

  User->>FE: Approve proposal
  FE->>BE: POST /analysis/proposals/:id/approve

  User->>FE: Run analysis
  FE->>BE: POST /analysis/run
  BE->>BE: Deterministic calculator
  BE->>AI: Calculated results (interpreter)
  AI-->>BE: Observations / correlations / hypotheses
  BE-->>FE: Chart + evidence + interpretation

  User->>FE: Edit interpretation, save session
  FE->>BE: PATCH /sessions/:id/interpretation
  FE->>BE: POST /sessions/:id/save

  User->>FE: Upload updated CSV
  FE->>BE: POST /datasets/:id/reupload
  User->>FE: Rerun prior session
  FE->>BE: POST /sessions/:id/rerun
  BE->>BE: Staleness assessment
  BE-->>FE: Updated / stale / contradicted status
```

For API-level detail, see [Backend/FLOW.md](./Backend/FLOW.md).

## Tech Stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite, Material UI, Recharts, PapaParse |
| Backend | Node.js, Express, Mongoose, JWT, bcrypt |
| Database | MongoDB |
| AI | Groq / OpenAI / Anthropic (user-selectable in UI) |
| Deployment | Render (frontend static site + backend web service) |

## Quick Start (Local)

### Prerequisites

- Node.js 18+
- MongoDB (local or [MongoDB Atlas](https://www.mongodb.com/atlas) free tier)
- An AI provider API key (Groq recommended for development)

### 1. Clone and install

```bash
git clone <repository-url>
cd aggroso
```

### 2. Start the backend

```bash
cd Backend
cp .env.example .env
```

Edit `.env`:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/aggroso
JWT_SECRET=your_local_dev_secret_at_least_32_chars
AI_PROVIDER=groq
GROQ_API_KEY=your_groq_api_key
```

```bash
npm install
npm run dev
```

Backend runs at `http://localhost:5000`. Verify: `curl http://localhost:5000/health`

### 3. Start the frontend

In a second terminal:

```bash
cd Frontend
```

Create `Frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/aggroso/api/v1
```

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### 4. Try the workflow

1. **Register** a new account and sign in.
2. **Upload** `Backend/sample-data/sales_pipeline_sample.csv`.
3. Review the auto-detected **column mapping**, then click **Ingest**.
4. Check the **Profile** section for data quality summaries.
5. **Generate proposals**, then **approve** one.
6. In **Workspace**, optionally set date ranges, then **Run** the approved analysis.
7. Review charts, evidence tables, and AI interpretation; edit if needed.
8. **Save** the session, then optionally **Finalize** your decision.
9. Upload an updated CSV via **Reupload** and **Rerun** a saved session to see staleness indicators.

## Data Format

The platform expects sales pipeline records mappable to these canonical fields:

| Field | Required | Examples / aliases |
| --- | --- | --- |
| `deal_id` | Yes | `id`, `opportunity_id` |
| `deal_name` | Yes | `name`, `opportunity_name` |
| `amount` | Yes | `value`, `revenue`, `deal_value` |
| `stage` | Yes | `status`, `pipeline_stage` |
| `created_at` | Yes | `created_date`, `opened_at` |
| `closed_at` | No | `close_date`, `closed_date` |
| `owner` | Yes | `assigned_to`, `sales_rep` |
| `region` | Yes | `territory`, `geo`, `market` |

Stages normalize to: `Discovery`, `Proposal`, `Negotiation`, `Won`, `Lost`.

## Supported Analyses

| Type | Description |
| --- | --- |
| `stage_conversion` | Funnel drop-off across pipeline stages |
| `win_rate_by_owner` | Conversion comparison by sales rep |
| `win_rate_by_region` | Geographic performance distribution |
| `average_cycle_time` | Days from creation to close (Won/Lost deals) |

## API Overview

All authenticated endpoints use prefix `/aggroso/api/v1` and header `Authorization: Bearer <token>`.

| Domain | Key endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Datasets | `POST /datasets/ingest`, `POST /datasets/:id/reupload`, `GET /datasets/:id/profile` |
| Analysis | `POST /analysis/proposals`, `POST /analysis/proposals/:id/approve`, `POST /analysis/run` |
| Sessions | `GET /analysis/sessions`, `POST /analysis/sessions/:id/save`, `POST /analysis/sessions/:id/rerun` |

Full endpoint documentation: [Backend/README.md](./Backend/README.md)

## Production Deployment

### Backend (Render Web Service)

1. Connect the repo; set root directory to `Backend`.
2. Build command: `npm install`
3. Start command: `npm start`
4. Set environment variables:
   - `MONGODB_URI` — Atlas connection string
   - `JWT_SECRET` — Strong random secret
   - `CORS_ORIGIN` — Frontend URL (e.g. `https://sales-pipeline-ai-h4qg.onrender.com`)
   - `GROQ_API_KEY` (or OpenAI/Anthropic keys)
   - `AI_PROVIDER=groq`

### Frontend (Render Static Site)

1. Root directory: `Frontend`
2. Build command: `npm install && npm run build`
3. Publish directory: `dist`
4. Build-time env: `VITE_API_BASE_URL=https://sales-pipeline-analysis.onrender.com/aggroso/api/v1`

After deploy, confirm CORS on the backend matches the frontend origin exactly.

## Testing

**Backend:**

```bash
cd Backend
npm test
```

**Frontend:**

```bash
cd Frontend
npm test
```

## Documentation Index

| Document | Description |
| --- | --- |
| [Frontend/README.md](./Frontend/README.md) | UI components, workflow sections, API client, local dev |
| [Backend/README.md](./Backend/README.md) | API reference, models, env vars, calculators |
| [Backend/FLOW.md](./Backend/FLOW.md) | Detailed backend sequence from ingest to staleness |

## License

Private project — see repository owner for usage terms.
