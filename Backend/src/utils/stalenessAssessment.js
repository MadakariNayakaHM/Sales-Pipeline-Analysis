function assessStalenessStatus(previousSession, periodComparison) {
  if (!periodComparison?.has_changed) {
    return {
      status: "fresh",
      reason: "No deterministic chart delta detected.",
    };
  }

  const avgPct = Number(periodComparison?.change_summary?.avg_abs_pct_delta || 0);
  const maxPct = Number(periodComparison?.change_summary?.max_abs_pct_delta || 0);
  const metricChanged = periodComparison?.current_metric !== periodComparison?.previous_metric;
  const verdict = String(previousSession?.user_verdict || "").toLowerCase();
  const finalized = Boolean(previousSession?.finalized_at) || ["accepted", "rejected"].includes(verdict);

  const contradicted = metricChanged || (finalized && (avgPct >= 0.25 || maxPct >= 0.4));

  return {
    status: contradicted ? "contradicted" : "stale",
    reason: contradicted
      ? "Material metric drift against a finalized decision context."
      : "Deterministic output changed after rerun.",
  };
}

module.exports = {
  assessStalenessStatus,
};
