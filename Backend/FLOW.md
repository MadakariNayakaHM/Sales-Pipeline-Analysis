# Retrospective Analytics Workbench - Backend End-to-End Flow

## 1. Goal
This flow describes how the backend handles sales-pipeline analytics from upload to stale-conclusion checks.

## 2. Canonical Data Contract
Canonical fields used internally:
- deal_id
- deal_name
- amount
- stage
- created_at
- closed_at (optional)
- owner
- region

Input from any site is accepted only after mapping source columns into this canonical schema.

## 3. High-Level Sequence
1. User authenticates and receives JWT.
2. User uploads dataset records (CSV/JSON parsed on client or service) to ingest endpoint.
3. Backend infers or accepts field mapping from source headers to canonical fields.
4. Backend validates each row and stores:
   - valid normalized deals
   - row-level issues (missing, duplicate, malformed, inconsistent, suspicious)
5. Backend generates and stores dataset profile.
6. Backend creates analysis proposals with relevance reasons.
7. User approves or rejects proposal.
8. Backend runs approved proposal through deterministic calculators only.
9. Backend stores analysis session with:
   - deterministic result
   - evidence references
   - interpretation split into observations, correlations, hypotheses
10. User can save session, edit interpretation, or reject conclusions.
11. User can upload updated dataset version and rerun previous analyses.
12. Backend compares rerun output with prior output and marks older conclusions stale when changed.

## 4. API Flow Details

### 4.1 Auth
- POST /aggroso/api/v1/auth/register
- POST /aggroso/api/v1/auth/login
- GET /aggroso/api/v1/auth/me

All dataset/analysis routes require Authorization: Bearer <token>.

### 4.2 Dataset Ingestion and Validation
- POST /aggroso/api/v1/datasets/ingest

Request body (shape):
- dataset_name: string
- source_type: csv | json | manual
- records: array<object>
- mapping: optional explicit mapping object

Behavior:
- Infer mapping from aliases when not provided.
- Reject if required canonical fields cannot be mapped.
- Normalize stage, amount, dates.
- Persist valid rows into deals collection.
- Persist row-level issues in dataset_issues.
- Persist profile snapshot in dataset_profiles.
- Persist dataset metadata and counts in datasets.

### 4.3 Dataset Update Version
- POST /aggroso/api/v1/datasets/:datasetId/reupload

Behavior:
- Creates new dataset version linked to prior dataset.
- Repeats full validation and profiling flow.
- Enables period comparison and stale detection via reruns.

### 4.4 Dataset Review
- GET /aggroso/api/v1/datasets/:datasetId/profile
- GET /aggroso/api/v1/datasets/:datasetId/issues?limit=100

Returns profile summary and row-level issue details.

### 4.5 Proposal Stage (AI Planning)
- POST /aggroso/api/v1/analysis/proposals
- GET /aggroso/api/v1/analysis/proposals/:datasetId
- POST /aggroso/api/v1/analysis/proposals/:proposalId/approve
- POST /aggroso/api/v1/analysis/proposals/:proposalId/reject

Behavior:
- Proposals are stored with analysis_type, title, reasoning, and required_fields.
- Approval is mandatory before execution.

### 4.6 Deterministic Analysis Execution
- POST /aggroso/api/v1/analysis/run

Request body (shape):
- proposal_id
- parameters (optional)
- period_current (optional)
- period_compare (optional)

Behavior:
- Verifies proposal is approved.
- Loads deals for dataset.
- Runs deterministic calculator by analysis_type:
  - win_rate_by_owner
  - win_rate_by_region
  - stage_conversion
  - average_cycle_time
- Produces chart payload and evidence table.
- Produces interpretation blocks from calculated output only.
- Stores draft analysis session.

### 4.7 Session Lifecycle
- POST /aggroso/api/v1/analysis/sessions/:sessionId/save
- PATCH /aggroso/api/v1/analysis/sessions/:sessionId/interpretation
- POST /aggroso/api/v1/analysis/sessions/:sessionId/rerun

Behavior:
- Save marks session as approved user artifact.
- Patch allows user edits/rejections of AI narrative.
- Rerun creates a fresh session and updates prior session stale status when results diverge.

## 5. Data Compatibility Strategy
"Any site" compatibility is handled through mapping + normalization, not unlimited schema support.

Supported approach:
1. Accept arbitrary source headers.
2. Auto-map common aliases to canonical fields.
3. Let user override mappings when auto-map is ambiguous.
4. Normalize values (dates, amount, stages) before validation.
5. Reject or flag rows that cannot be trusted.

## 6. Evidence and Guardrails
- Numerical values come only from deterministic backend code.
- Interpretation references calculation_id and record_id evidence links.
- Proposal approval is required before run.
- Validation artifacts are retained for traceability.

## 7. Current Backend Files
- app routing: src/app.js
- auth: src/routes/auth.js, src/controllers/authController.js, src/middleware/auth.js
- datasets flow: src/routes/datasets.js, src/controllers/datasetController.js
- analysis flow: src/routes/analysis.js, src/controllers/analysisController.js
- calculators: src/services/analyticsEngine.js
- interpretation formatter: src/services/interpretationService.js
- models: src/models/*.js
- validation utils: src/utils/dataContract.js, src/utils/datasetValidation.js

## 8. What UI Should Do Next
1. Upload file and parse to records.
2. Show mapping preview and allow user correction.
3. Show validation/profile summaries.
4. Show proposal cards with approve/reject actions.
5. Run approved analysis and render chart + evidence table + interpretation.
6. Allow edit/reject/save session.
7. Support reupload and rerun with stale-result indicators.
