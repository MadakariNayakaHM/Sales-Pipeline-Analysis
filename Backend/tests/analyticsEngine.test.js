const test = require("node:test");
const assert = require("node:assert/strict");

const {
  winRateByDimension,
  stageConversion,
  averageCycleTime,
  comparePeriods,
} = require("../src/services/analyticsEngine");

test("winRateByDimension returns deterministic win rates", () => {
  const deals = [
    { deal_id: "1", owner: "A", amount: 100, stage: "Won" },
    { deal_id: "2", owner: "A", amount: 50, stage: "Lost" },
    { deal_id: "3", owner: "B", amount: 75, stage: "Won" },
  ];

  const result = winRateByDimension(deals, "owner");
  assert.equal(result.metric, "win_rate_by_owner");
  assert.equal(result.chart.type, "bar");
  assert.equal(result.evidence.length, 2);

  const ownerA = result.evidence.find((row) => row.label === "A");
  const ownerB = result.evidence.find((row) => row.label === "B");

  assert.equal(ownerA.win_rate, 50);
  assert.equal(ownerB.win_rate, 100);
});

test("stageConversion computes conversion sequence", () => {
  const deals = [
    { stage: "Discovery" },
    { stage: "Proposal" },
    { stage: "Proposal" },
    { stage: "Won" },
  ];

  const result = stageConversion(deals);
  assert.equal(result.metric, "stage_conversion");
  assert.equal(result.chart.type, "funnel");
  assert.equal(result.evidence.length, 5);

  const proposal = result.evidence.find((row) => row.stage === "Proposal");
  assert.equal(proposal.count, 2);
  assert.equal(proposal.conversion_from_previous, 200);
});

test("averageCycleTime returns summary and evidence rows", () => {
  const deals = [
    {
      deal_id: "1",
      owner: "A",
      region: "North",
      stage: "Won",
      created_at: "2026-01-01T00:00:00.000Z",
      closed_at: "2026-01-11T00:00:00.000Z",
    },
    {
      deal_id: "2",
      owner: "B",
      region: "South",
      stage: "Lost",
      created_at: "2026-01-01T00:00:00.000Z",
      closed_at: "2026-01-06T00:00:00.000Z",
    },
  ];

  const result = averageCycleTime(deals);
  assert.equal(result.metric, "average_cycle_time");
  assert.equal(result.chart.type, "line");
  assert.equal(result.chart.summary.deal_count, 2);
  assert.equal(result.chart.summary.average_cycle_days, 7.5);
});

test("comparePeriods includes change summary details", () => {
  const currentResult = {
    metric: "win_rate_by_owner",
    chart: {
      type: "bar",
      xKey: "label",
      yKey: "win_rate",
      series: [
        { label: "A", win_rate: 55 },
        { label: "B", win_rate: 45 },
      ],
    },
  };

  const previousResult = {
    metric: "win_rate_by_owner",
    chart: {
      type: "bar",
      xKey: "label",
      yKey: "win_rate",
      series: [
        { label: "A", win_rate: 50 },
        { label: "B", win_rate: 50 },
      ],
    },
  };

  const comparison = comparePeriods(currentResult, previousResult);
  assert.equal(comparison.has_changed, true);
  assert.ok(comparison.change_summary);
  assert.equal(comparison.change_summary.overlap_points, 2);
  assert.ok(comparison.change_summary.avg_abs_pct_delta > 0);
});
