const test = require("node:test");
const assert = require("node:assert/strict");

const { assessStalenessStatus } = require("../src/utils/stalenessAssessment");

test("returns fresh when no change is detected", () => {
  const result = assessStalenessStatus({ user_verdict: "accepted" }, { has_changed: false });
  assert.equal(result.status, "fresh");
});

test("returns stale for non-finalized moderate changes", () => {
  const result = assessStalenessStatus(
    { user_verdict: "pending", finalized_at: null },
    {
      has_changed: true,
      current_metric: "win_rate_by_owner",
      previous_metric: "win_rate_by_owner",
      change_summary: { avg_abs_pct_delta: 0.12, max_abs_pct_delta: 0.2 },
    }
  );

  assert.equal(result.status, "stale");
});

test("returns contradicted for finalized sessions with large deltas", () => {
  const result = assessStalenessStatus(
    { user_verdict: "accepted", finalized_at: "2026-01-01T00:00:00.000Z" },
    {
      has_changed: true,
      current_metric: "win_rate_by_owner",
      previous_metric: "win_rate_by_owner",
      change_summary: { avg_abs_pct_delta: 0.35, max_abs_pct_delta: 0.45 },
    }
  );

  assert.equal(result.status, "contradicted");
});

test("returns contradicted if metric identity changed", () => {
  const result = assessStalenessStatus(
    { user_verdict: "edited", finalized_at: "2026-01-01T00:00:00.000Z" },
    {
      has_changed: true,
      current_metric: "average_cycle_time",
      previous_metric: "win_rate_by_owner",
      change_summary: { avg_abs_pct_delta: 0.01, max_abs_pct_delta: 0.02 },
    }
  );

  assert.equal(result.status, "contradicted");
});
