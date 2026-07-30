function topEvidenceRows(evidence, limit = 3) {
  return (evidence || []).slice(0, limit);
}

function buildInterpretation(analysisType, result) {
  const evidence = result.evidence || [];
  const topRows = topEvidenceRows(evidence);
  const recordIds = topRows.flatMap((row) => row.record_ids || []).filter(Boolean);
  const calculationIds = topRows.map((row) => row.calculation_id).filter(Boolean);

  const observations = [];
  const correlations = [];
  const hypotheses = [];

  if (analysisType === "stage_conversion") {
    const largestDrop = evidence.reduce((acc, row) => {
      if (row.stage === "Discovery") {
        return acc;
      }
      if (!acc || row.conversion_from_previous < acc.conversion_from_previous) {
        return row;
      }
      return acc;
    }, null);

    if (largestDrop) {
      observations.push({
        text: `Largest stage conversion drop is at ${largestDrop.stage} (${largestDrop.conversion_from_previous}%).`,
        record_ids: [],
        calculation_ids: [largestDrop.calculation_id],
      });

      hypotheses.push({
        text: `The transition into ${largestDrop.stage} may have process friction or qualification mismatch.`,
        record_ids: [],
        calculation_ids: [largestDrop.calculation_id],
      });
    }
  } else if (analysisType === "average_cycle_time") {
    const summary = result.chart.summary || { average_cycle_days: 0 };
    observations.push({
      text: `Average cycle time is ${summary.average_cycle_days} days across ${summary.deal_count} closed deals.`,
      record_ids: recordIds,
      calculation_ids: calculationIds,
    });

    correlations.push({
      text: "Longer cycle durations can correlate with delayed close outcomes in complex deals.",
      record_ids: recordIds,
      calculation_ids: calculationIds,
    });
  } else {
    const best = evidence.reduce((acc, row) => {
      if (!acc || row.win_rate > acc.win_rate) {
        return row;
      }
      return acc;
    }, null);

    if (best) {
      observations.push({
        text: `${best.label} has the highest win rate at ${best.win_rate}%.`,
        record_ids: best.record_ids || [],
        calculation_ids: [best.calculation_id],
      });

      hypotheses.push({
        text: `Playbooks used by ${best.label} may be transferable to lower-performing segments.`,
        record_ids: best.record_ids || [],
        calculation_ids: [best.calculation_id],
      });
    }
  }

  if (!correlations.length) {
    correlations.push({
      text: "The observed pattern should be compared against period-over-period performance before causation is assumed.",
      record_ids: recordIds,
      calculation_ids: calculationIds,
    });
  }

  if (!hypotheses.length) {
    hypotheses.push({
      text: "This pattern may be influenced by stage quality, ownership mix, or regional pipeline composition.",
      record_ids: recordIds,
      calculation_ids: calculationIds,
    });
  }

  return { observations, correlations, hypotheses };
}

module.exports = {
  buildInterpretation,
};
