function toDayDiff(start, end) {
  const msPerDay = 1000 * 60 * 60 * 24;
  return (end.getTime() - start.getTime()) / msPerDay;
}

function winRateByDimension(deals, dimension) {
  const grouped = {};

  for (const deal of deals) {
    const key = deal[dimension] || "Unknown";
    if (!grouped[key]) {
      grouped[key] = { total: 0, won: 0, amount_total: 0, amount_won: 0, record_ids: [] };
    }

    grouped[key].total += 1;
    grouped[key].amount_total += deal.amount;
    grouped[key].record_ids.push(deal.deal_id);

    if (deal.stage === "Won") {
      grouped[key].won += 1;
      grouped[key].amount_won += deal.amount;
    }
  }

  const series = Object.entries(grouped).map(([key, stats], index) => {
    const winRate = stats.total === 0 ? 0 : (stats.won / stats.total) * 100;
    return {
      label: key,
      total_deals: stats.total,
      won_deals: stats.won,
      win_rate: Number(winRate.toFixed(2)),
      amount_total: Number(stats.amount_total.toFixed(2)),
      amount_won: Number(stats.amount_won.toFixed(2)),
      calculation_id: `${dimension}_win_rate_${index + 1}`,
      record_ids: stats.record_ids,
    };
  });

  return {
    metric: `win_rate_by_${dimension}`,
    chart: { type: "bar", xKey: "label", yKey: "win_rate", series },
    evidence: series,
  };
}

function stageConversion(deals) {
  const orderedStages = ["Discovery", "Proposal", "Negotiation", "Won", "Lost"];
  const counts = {};

  for (const stage of orderedStages) {
    counts[stage] = 0;
  }

  for (const deal of deals) {
    if (counts[deal.stage] === undefined) {
      counts[deal.stage] = 0;
    }
    counts[deal.stage] += 1;
  }

  const series = orderedStages.map((stage, index) => {
    const currentCount = counts[stage] || 0;
    const prevCount = index === 0 ? currentCount : counts[orderedStages[index - 1]] || 0;
    const conversion = index === 0 || prevCount === 0 ? 100 : (currentCount / prevCount) * 100;

    return {
      stage,
      count: currentCount,
      conversion_from_previous: Number(conversion.toFixed(2)),
      calculation_id: `stage_conversion_${index + 1}`,
    };
  });

  return {
    metric: "stage_conversion",
    chart: { type: "funnel", xKey: "stage", yKey: "count", series },
    evidence: series,
  };
}

function averageCycleTime(deals) {
  const closed = deals.filter((deal) => deal.closed_at && ["Won", "Lost"].includes(deal.stage));

  const rows = closed
    .map((deal, index) => {
      const cycleDays = toDayDiff(new Date(deal.created_at), new Date(deal.closed_at));
      return {
        deal_id: deal.deal_id,
        owner: deal.owner,
        region: deal.region,
        cycle_days: Number(cycleDays.toFixed(2)),
        calculation_id: `cycle_time_${index + 1}`,
        record_ids: [deal.deal_id],
      };
    })
    .filter((row) => Number.isFinite(row.cycle_days) && row.cycle_days >= 0);

  const avg = rows.length
    ? rows.reduce((sum, row) => sum + row.cycle_days, 0) / rows.length
    : 0;

  return {
    metric: "average_cycle_time",
    chart: {
      type: "line",
      xKey: "deal_id",
      yKey: "cycle_days",
      series: rows,
      summary: { average_cycle_days: Number(avg.toFixed(2)), deal_count: rows.length },
    },
    evidence: rows,
  };
}

function toComparableSeriesMap(chart) {
  if (!chart || !Array.isArray(chart.series) || !chart.xKey || !chart.yKey) {
    return null;
  }

  const map = new Map();
  for (const row of chart.series) {
    const x = row?.[chart.xKey];
    const y = Number(row?.[chart.yKey]);
    if (x === undefined || x === null || !Number.isFinite(y)) {
      continue;
    }
    map.set(String(x), y);
  }

  return map;
}

function summarizeChartChange(currentChart, previousChart) {
  const currentMap = toComparableSeriesMap(currentChart);
  const previousMap = toComparableSeriesMap(previousChart);

  if (!currentMap || !previousMap || !currentMap.size || !previousMap.size) {
    return {
      overlap_points: 0,
      avg_abs_delta: 0,
      avg_abs_pct_delta: 0,
      max_abs_pct_delta: 0,
    };
  }

  const keys = [...currentMap.keys()].filter((key) => previousMap.has(key));
  if (!keys.length) {
    return {
      overlap_points: 0,
      avg_abs_delta: 0,
      avg_abs_pct_delta: 0,
      max_abs_pct_delta: 0,
    };
  }

  let absDeltaSum = 0;
  let absPctDeltaSum = 0;
  let maxAbsPctDelta = 0;

  for (const key of keys) {
    const currentValue = currentMap.get(key);
    const previousValue = previousMap.get(key);
    const absDelta = Math.abs(currentValue - previousValue);
    absDeltaSum += absDelta;

    const denominator = Math.abs(previousValue) < 0.000001 ? 1 : Math.abs(previousValue);
    const absPctDelta = absDelta / denominator;
    absPctDeltaSum += absPctDelta;
    if (absPctDelta > maxAbsPctDelta) {
      maxAbsPctDelta = absPctDelta;
    }
  }

  return {
    overlap_points: keys.length,
    avg_abs_delta: Number((absDeltaSum / keys.length).toFixed(4)),
    avg_abs_pct_delta: Number((absPctDeltaSum / keys.length).toFixed(6)),
    max_abs_pct_delta: Number(maxAbsPctDelta.toFixed(6)),
  };
}

function comparePeriods(currentResult, previousResult) {
  if (!previousResult) {
    return null;
  }

  const chartChanged = JSON.stringify(currentResult.chart) !== JSON.stringify(previousResult.chart);
  const changeSummary = summarizeChartChange(currentResult?.chart, previousResult?.chart);

  return {
    has_changed: chartChanged,
    current_metric: currentResult.metric,
    previous_metric: previousResult.metric,
    change_summary: changeSummary,
  };
}

module.exports = {
  winRateByDimension,
  stageConversion,
  averageCycleTime,
  comparePeriods,
};
