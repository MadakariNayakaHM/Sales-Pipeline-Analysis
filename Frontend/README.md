# UI Plan (Frontend)

## Goal
Build a usable analytics interface for the Retrospective Analytics Workbench that enforces human review, exposes evidence for every conclusion, and supports session lifecycle actions.

## Tech Direction
- React + Vite
- Tailwind CSS
- Recharts (or equivalent charting library)
- React Query (or equivalent) for API state
- Router-based multi-page flow

## Required User Flows
1. Upload dataset file (CSV) and receive validation feedback.
2. Review dataset profile and quality findings.
3. Review AI-proposed analyses with rationale.
4. Approve one analysis before any run is triggered.
5. View deterministic analysis outputs as charts and evidence tables.
6. Review AI interpretation separated into observations, correlations, and hypotheses.
7. Edit or reject misleading conclusions and save approved narrative.
8. Save session, compare periods, rerun previous analysis.
9. Upload a new dataset version and view stale/contradicted conclusion status.

## Page/Module Plan
1. Dashboard
- Recent sessions list
- Dataset versions summary
- Quick actions: New upload, Resume session

2. Upload and Validation Page
- Drag-drop and file picker
- Validation result panel with row/field-level errors
- Quality issue badges: missing, duplicate, inconsistent, suspicious
- Empty, loading, success, and failure states

3. Dataset Profile Page
- Summary cards: row count, date range, stage distribution, null rates
- Data quality table with filters
- Link to proposed analyses

4. Proposal Board
- AI proposal cards with:
  - title
  - relevance explanation
  - required fields/calculator label
  - approve/reject controls
- Hard gate: run action disabled until explicit approval

5. Analysis Workspace
- Chart panel from backend-calculated metrics only
- Evidence table (records + calculation IDs)
- Interpretation panel grouped into:
  - observations
  - correlations
  - hypotheses
- Edit, reject, approve, and save actions for interpretation

6. Session History and Comparison
- Session timeline
- Compare selected periods/versions
- Rerun previous analysis with current or historical dataset version
- Staleness indicators for old conclusions

## API Contracts Needed by UI
- POST /datasets/upload
- GET /datasets/:id/profile
- GET /datasets/:id/proposals
- POST /analysis/run (approved proposal only)
- POST /interpretation/:resultId/review (edit/reject/approve)
- POST /sessions
- GET /sessions/:id
- POST /sessions/:id/rerun
- POST /datasets/:id/version
- GET /sessions/:id/staleness

## Requirement Coverage Mapping
- Validate uploaded data: Upload and Validation page
- Missing/duplicate/inconsistent/suspicious records: Quality issue panel
- Generate dataset profile: Dataset Profile page
- AI proposes analyses + relevance: Proposal Board
- User approval before run: Proposal gate and disabled run controls
- Deterministic calculations only: Render backend numerical outputs only
- Charts + evidence tables: Analysis Workspace
- AI interprets calculated results only: Interpretation panel tied to result ID
- Distinguish observation/correlation/hypothesis: Structured sectioned UI
- Connect conclusions to records/calculations: Evidence links in each claim
- Save sessions: Session save flow
- Edit/reject misleading conclusions: Interpretation review actions
- Compare periods: Session comparison module
- Upload updated dataset: Version upload flow
- Rerun previous analysis: Rerun action
- Check staleness after updates: Staleness status and diff summary

## Frontend Test Plan
- Component tests for upload, proposal approval gate, interpretation review actions
- Integration tests for end-to-end page flow with mocked APIs
- E2E tests:
  - upload -> validate -> approve -> run -> review -> save
  - dataset update -> rerun -> stale status refresh

## Frontend Definition of Done
- All required states present: loading, empty, validation, success, failure
- No analysis execution possible without explicit user approval
- Every interpreted claim displays evidence link metadata
- Session actions (save, compare, rerun) function correctly
- Accessibility baseline: keyboard navigation and readable error messaging
