# Backend Plan

## Goal
Build a deterministic analytics backend for Option B that satisfies every assignment requirement and keeps AI strictly in planning and interpretation roles.

## Scope Lock
This plan supports one dataset family: Sales Pipeline Activity.

## Canonical Data Contract
Use one canonical contract only: V2.

This contract is aligned to standard CRM sales pipeline structures (Salesforce Opportunity and HubSpot Deal style fields).

Required fields:
- deal_id
- deal_name
- amount
- stage
- owner
- region
- created_at
- closed_at

Recommended advanced fields:
- probability
- deal_type
- lead_source
- loss_reason
- account_name

Ingestion alias policy for compatibility with earlier drafts:
- id -> deal_id
- value -> amount
- close_date -> closed_at
- assigned_to -> owner

Rule: aliases are normalized at ingestion and only canonical field names are stored internally.

Standard pipeline stage policy:
- Allowed stages: Prospecting, Qualification, Proposal, Negotiation, Closed-Won, Closed-Lost
- Stage alias normalization can map platform-specific labels to these canonical values.

## Core Responsibilities
1. Validate uploaded datasets against the canonical contract.
2. Detect missing, duplicate, inconsistent, and suspicious records.
3. Generate dataset profile summaries.
4. Request analysis proposals from AI and store them as pending approval.
5. Enforce explicit user approval before analysis execution.
6. Run all calculations through deterministic backend code only.
7. Generate evidence-ready outputs for charts and evidence tables.
8. Request AI interpretation only after deterministic results are produced.
9. Persist sessions, conclusions, edits, reruns, and version comparisons.
10. Detect whether old conclusions are supported, stale, or contradicted after dataset updates.

## Data Model Plan
1. contract_registry
- contract_id
- version
- schema_json
- enum_definitions
- validation_policy
- created_at

2. users
- user_id
- full_name
- email
- role
- timezone
- currency
- organization_name
- is_active
- created_at
- updated_at

3. datasets
- dataset_id
- user_id
- dataset_type
- active_contract_version
- latest_version_id
- created_at
- updated_at

4. dataset_versions
- version_id
- dataset_id
- source_file_name
- source_file_hash
- source_storage_pointer
- contract_version_used
- ingestion_aliases_applied
- validation_summary
- profile_snapshot
- created_at

5. dataset_records
- record_pk
- dataset_id
- version_id
- record_id (maps to deal_id)
- normalized_record_json
- row_number
- quality_flags

6. validation_issues
- issue_id
- dataset_id
- version_id
- row_number
- field_name
- issue_type (missing, duplicate, inconsistent, suspicious, invalid_type, invalid_enum, invalid_date)
- issue_severity
- issue_message

7. analysis_proposals
- proposal_id
- dataset_id
- version_id
- planner_payload
- required_calculator
- calculator_params_draft
- status (pending, approved, rejected, expired)
- approved_by
- approved_at
- rejected_by
- rejected_at
- reject_reason
- locked_params_snapshot

8. analysis_runs
- run_id
- proposal_id
- dataset_id
- version_id
- status (queued, running, succeeded, failed)
- calculator_name
- calculator_params
- input_version_hash
- reproducibility_hash
- started_at
- ended_at
- error_summary

9. analysis_results
- result_id
- run_id
- aggregate_output_json
- chart_series_json
- evidence_index (calculation_ids, record_ids)
- created_at

10. interpretations
- interpretation_id
- result_id
- ai_output_observations
- ai_output_correlations
- ai_output_hypotheses
- ai_assumptions
- ai_uncertainty_notes
- evidence_references
- review_status (approved, edited, rejected)
- reviewed_by
- reviewed_at
- edited_content
- rejection_reason

11. sessions
- session_id
- user_id
- dataset_id
- base_version_id
- selected_periods
- selected_proposals
- saved_result_ids
- saved_interpretation_ids
- created_at
- updated_at

12. rerun_history
- rerun_id
- session_id
- prior_result_id
- new_result_id
- trigger_type (manual_rerun, dataset_update)
- created_at

13. staleness_assessments
- assessment_id
- session_id
- prior_result_id
- current_result_id
- policy_version
- metric_deltas
- evidence_delta_summary
- status (supported, stale, contradicted)
- rationale
- created_at

14. agent_interactions
- interaction_id
- task_type
- request_schema_version
- response_schema_version
- prompt_hash
- response_validation_status
- latency_ms
- token_usage
- correlation_id
- created_at

15. audit_logs
- log_id
- correlation_id
- user_id
- event_type
- resource_type
- resource_id
- status
- metadata
- created_at

## API Plan
1. POST /users
- Create user profile

2. GET /users/:id
- Fetch user profile and preferences

3. PATCH /users/:id
- Update user profile and preferences

4. POST /datasets/upload
- Upload CSV
- Normalize aliases
- Validate contract
- Persist version, records, issues, and profile

5. GET /datasets/:id/profile
- Return dataset profile, quality summary, and issue counts

6. GET /datasets/:id/issues
- Return paginated row and field issues

7. POST /analysis/proposals/generate
- Send schema and profile only to planner AI
- Store proposals as pending

8. POST /analysis/proposals/:id/approve
- Record approver and lock params snapshot

9. POST /analysis/proposals/:id/reject
- Record rejection reason

10. POST /analysis/run
- Verify proposal approval
- Create run row
- Execute deterministic calculator
- Persist results and evidence index

11. POST /analysis/:resultId/interpret
- Send calculated results only to insight AI
- Validate response schema
- Persist categorized interpretation

12. POST /interpretations/:id/review
- Save approve, edit, or reject decision

13. POST /sessions
- Save session snapshot and selected analyses

14. GET /sessions/:id
- Return full session with results and interpretations

15. GET /sessions/:id/compare
- Compare selected periods or versions

16. POST /sessions/:id/rerun
- Re-execute previous approved analysis on selected version
- Persist rerun history

17. POST /datasets/:id/version
- Upload updated dataset version
- Trigger optional stale-check workflow

18. GET /sessions/:id/staleness
- Return supported or stale or contradicted by prior conclusion

## Deterministic Analytics Modules
- winRateByDimension
- stageConversion
- averageCycleTime
- pipelineValueByPeriod
- forecastAccuracy (when probability exists)

Rules:
- No LLM calls from calculator layer.
- No randomization.
- Same input version and params must produce same output.
- Every result stores reproducibility hash and input version hash.

## Data Quality Rules
- Required field presence
- Duplicate deal_id in same version
- Invalid enum values
- Invalid number and date formats
- Temporal inconsistency, for example closed_at earlier than created_at
- Suspicious records via deterministic heuristics, for example extreme outlier amount or impossible cycle duration

## Requirement Traceability
- Validate uploaded data: /datasets/upload + validation_issues
- Missing, duplicated, inconsistent, suspicious: validation_issues + profile
- Generate dataset profile: /datasets/:id/profile
- AI proposes analyses and explains relevance: /analysis/proposals/generate
- User approval before run: /analysis/proposals/:id/approve gate
- Deterministic numerical calculations only: analysis_runs + calculators
- Charts and evidence tables: analysis_results chart_series_json + evidence_index
- AI interprets only calculated results: /analysis/:resultId/interpret
- Separate observations, correlations, hypotheses: interpretations schema
- Link conclusions to underlying calculations and records: evidence_references + evidence_index
- Save analysis sessions: /sessions
- Edit or reject misleading conclusions: /interpretations/:id/review
- Compare periods: /sessions/:id/compare
- Upload updated dataset: /datasets/:id/version
- Rerun previous analysis: /sessions/:id/rerun
- Check if old conclusion is stale: /sessions/:id/staleness + staleness_assessments
- Store user details: users model + /users endpoints

## Test Plan
Unit tests:
- Contract normalization and alias handling
- Validation engine and issue classification
- Deterministic calculators
- Staleness policy comparator

Integration tests:
- upload -> profile -> proposals -> approve -> run -> interpret -> review -> save
- upload new version -> rerun -> staleness assessment

Contract tests:
- Backend and AI response schema compatibility

Negative tests:
- run without approval
- tampered params after approval
- malformed AI payload
- missing evidence references in interpretation

## Reliability and Logging
- Correlation IDs across backend and agent calls
- Structured logs for ingestion, validation, approval, execution, interpretation, session, rerun, staleness
- Retry and timeout policy for AI calls
- Strict schema validation and reject-on-fail for AI outputs

## Definition Of Done
- Canonical contract and alias normalization are implemented and tested
- Approval gate blocks all unapproved runs
- Deterministic analytics are reproducible
- Evidence links support each interpretation claim
- Session, rerun, compare, and staleness flows are functional
- Structured logs available for critical workflows
