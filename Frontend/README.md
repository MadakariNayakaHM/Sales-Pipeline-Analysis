# Aggroso Frontend

React single-page application for the **Retrospective Analytics Workbench** — a sales pipeline analytics UI that enforces human approval before analysis runs and keeps AI in planning and interpretation roles only.

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | React 18 |
| Build tool | Vite 5 |
| UI | Material UI (MUI) 7 |
| Charts | Recharts |
| CSV parsing | PapaParse |
| Routing shell | React Router DOM (BrowserRouter wrapper; workflow is section-based in `App.jsx`) |
| Testing | Vitest + Testing Library |

## Project Structure

```
Frontend/
├── index.html
├── vite.config.js
├── package.json
└── src/
    ├── main.jsx                 # App bootstrap, MUI theme
    ├── App.jsx                  # Main workflow orchestration and state
    ├── lib/
    │   ├── api.js               # Backend API client
    │   └── csv.js               # CSV parse + column mapping inference
    ├── components/
    │   ├── auth/                # LoginForm, RegisterForm
    │   ├── dataset/             # UploadPanel, ProfilePanel
    │   ├── analysis/            # ProposalBoard, WorkspacePanel, AICopilotPanel, etc.
    │   ├── layout/              # TopNavbar, WorkflowNavigator
    │   └── common/              # StatusBanner, SectionCard
    └── styles/
        └── theme.css
```

## User Workflow

The app guides authenticated users through six workflow sections (enabled progressively as prerequisites are met):

| Section | Component | Purpose |
| --- | --- | --- |
| **Login** | `LoginForm` / `RegisterForm` | Register or sign in; JWT stored in `localStorage` as `aggroso_token` |
| **Upload** | `UploadPanel` | Pick CSV, preview rows, auto-map columns to canonical fields, ingest or reupload |
| **Profile** | `ProfilePanel` | Review row counts, date range, stage distribution, and quality issue counts |
| **Proposal** | `ProposalBoard` | Generate AI analysis proposals; approve or reject before any run |
| **Workspace** | `WorkspacePanel` + `AICopilotPanel` | Run approved analysis, view charts/evidence, edit interpretation, save, rerun |
| **Finalize** | `FinalizeDecisionPanel` | Record verdict, confidence, owner, and action plan after session is saved |
| **Sessions** | `SavedSessionsPanel` | Search, compare, export, and reopen saved sessions |

Workflow navigation is handled by `WorkflowNavigator`. Each section unlocks only when the prior step has produced the required data (for example, Workspace requires an approved proposal or an active session).

## Key Design Rules

1. **No client-side analytics** — Charts and evidence tables render backend-calculated metrics only.
2. **Approval gate** — Analysis cannot run until a proposal is explicitly approved.
3. **Structured interpretation** — Observations, correlations, and hypotheses are shown and edited separately.
4. **Configurable AI provider** — Users can select Groq, OpenAI, Anthropic, or Custom model settings for proposal generation, interpretation, copilot, and finalize assist.

## Environment Variables

Create a `.env` file in `Frontend/` for local development:

```env
VITE_API_BASE_URL=http://localhost:5000/aggroso/api/v1
```

If unset, the app falls back to the production API URL defined in `src/lib/api.js`.

## Local Development

**Prerequisites:** Node.js 18+ and a running backend (see `../Backend/README.md`).

```bash
cd Frontend
npm install
npm run dev
```

The dev server starts at [http://localhost:5173](http://localhost:5173).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server (port 5173) |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview production build locally |
| `npm run test` | Run Vitest once |
| `npm run test:watch` | Run Vitest in watch mode |

## API Integration

All requests go through `src/lib/api.js`. Authenticated calls send `Authorization: Bearer <token>`.

| Function | Method | Endpoint |
| --- | --- | --- |
| `register` | POST | `/auth/register` |
| `login` | POST | `/auth/login` |
| `getMe` | GET | `/auth/me` |
| `ingestDataset` | POST | `/datasets/ingest` |
| `reuploadDataset` | POST | `/datasets/:datasetId/reupload` |
| `getDatasetProfile` | GET | `/datasets/:datasetId/profile` |
| `getDatasetIssues` | GET | `/datasets/:datasetId/issues` |
| `createProposals` | POST | `/analysis/proposals` |
| `listProposals` | GET | `/analysis/proposals/:datasetId` |
| `approveProposal` | POST | `/analysis/proposals/:proposalId/approve` |
| `rejectProposal` | POST | `/analysis/proposals/:proposalId/reject` |
| `runAnalysis` | POST | `/analysis/run` |
| `saveSession` | POST | `/analysis/sessions/:sessionId/save` |
| `updateSessionInterpretation` | PATCH | `/analysis/sessions/:sessionId/interpretation` |
| `rerunSession` | POST | `/analysis/sessions/:sessionId/rerun` |
| `listSessions` | GET | `/analysis/sessions` |
| `getSession` | GET | `/analysis/sessions/:sessionId` |
| `sessionCopilot` | POST | `/analysis/sessions/:sessionId/copilot` |
| `sessionFinalizeAssist` | POST | `/analysis/sessions/:sessionId/finalize-assist` |

## CSV Upload Flow

1. User selects a CSV file; `parseCsvFile` parses it with PapaParse.
2. `inferMapping` maps source headers to canonical sales-pipeline fields (`deal_id`, `deal_name`, `amount`, `stage`, `created_at`, `closed_at`, `owner`, `region`).
3. User can override mappings in `UploadPanel`.
4. Parsed records and mapping are sent to `POST /datasets/ingest` (or `/reupload` for updated versions).

Sample data for testing is available at `../Backend/sample-data/sales_pipeline_sample.csv`.

## Production Build

```bash
npm run build
```

Deploy the `dist/` folder to any static host (for example, Render static site). Set `VITE_API_BASE_URL` at build time to point to your deployed backend.

**Live frontend:** [https://sales-pipeline-ai-h4qg.onrender.com](https://sales-pipeline-ai-h4qg.onrender.com)

## Related Documentation

- [Backend README](../Backend/README.md) — API, data models, and server setup
- [Backend FLOW.md](../Backend/FLOW.md) — End-to-end backend workflow details
- [Project README](../README.md) — Full-stack setup from local to production
