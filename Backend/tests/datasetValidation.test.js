const test = require("node:test");
const assert = require("node:assert/strict");

const {
  toCanonicalRow,
  validateCanonicalRow,
  summarizeProfile,
} = require("../src/utils/datasetValidation");

test("toCanonicalRow maps by provided header mapping", () => {
  const row = {
    id: "D-1",
    name: "Deal One",
    value: "100",
    status: "won",
    created: "2026-01-01",
    owner_name: "A",
    market: "North",
  };

  const mapping = {
    deal_id: "id",
    deal_name: "name",
    amount: "value",
    stage: "status",
    created_at: "created",
    owner: "owner_name",
    region: "market",
  };

  const canonical = toCanonicalRow(row, mapping);
  assert.equal(canonical.deal_id, "D-1");
  assert.equal(canonical.amount, "100");
});

test("validateCanonicalRow flags malformed and missing values", () => {
  const { issues } = validateCanonicalRow({
    deal_id: "",
    deal_name: "",
    amount: "abc",
    stage: "unknown",
    created_at: "not-a-date",
    owner: "",
    region: "",
    closed_at: "bad-date",
  });

  const issueTypes = issues.map((item) => item.type);
  assert.ok(issueTypes.includes("missing"));
  assert.ok(issueTypes.includes("malformed"));
  assert.ok(issueTypes.includes("inconsistent"));
});

test("validateCanonicalRow flags suspiciously large amount", () => {
  const { issues } = validateCanonicalRow({
    deal_id: "D-1",
    deal_name: "Deal",
    amount: 15000000,
    stage: "won",
    created_at: "2026-01-01",
    owner: "A",
    region: "North",
    closed_at: "2026-02-01",
  });

  assert.ok(issues.some((issue) => issue.type === "suspicious"));
});

test("summarizeProfile computes totals and coverage", () => {
  const validDeals = [
    { stage: "Won", owner: "A", region: "North", amount: 100 },
    { stage: "Lost", owner: "B", region: "South", amount: 200 },
  ];

  const summary = summarizeProfile(validDeals, { missing: 1, duplicate: 2 });
  assert.equal(summary.quality.missing_count, 1);
  assert.equal(summary.quality.duplicate_count, 2);
  assert.equal(summary.coverage.owner_count, 2);
  assert.equal(summary.amount_stats.total, 300);
});
