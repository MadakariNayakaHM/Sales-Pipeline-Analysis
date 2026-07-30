const {
  REQUIRED_FIELDS,
  parseAmount,
  parseDate,
  normalizeStage,
} = require("./dataContract");

const SUSPICIOUS_AMOUNT_THRESHOLD = 10000000;

function pickMappedValue(row, sourceKey) {
  if (!sourceKey) {
    return undefined;
  }

  return row[sourceKey];
}

function toCanonicalRow(rawRow, mapping) {
  const canonical = {
    deal_id: pickMappedValue(rawRow, mapping.deal_id),
    deal_name: pickMappedValue(rawRow, mapping.deal_name),
    amount: pickMappedValue(rawRow, mapping.amount),
    stage: pickMappedValue(rawRow, mapping.stage),
    created_at: pickMappedValue(rawRow, mapping.created_at),
    closed_at: pickMappedValue(rawRow, mapping.closed_at),
    owner: pickMappedValue(rawRow, mapping.owner),
    region: pickMappedValue(rawRow, mapping.region),
  };

  return canonical;
}

function validateCanonicalRow(canonicalRow) {
  const issues = [];

  for (const field of REQUIRED_FIELDS) {
    if (canonicalRow[field] === undefined || canonicalRow[field] === null || String(canonicalRow[field]).trim() === "") {
      issues.push({
        type: "missing",
        field,
        message: `${field} is required`,
      });
    }
  }

  const parsedAmount = parseAmount(canonicalRow.amount);
  if (parsedAmount === null) {
    issues.push({ type: "malformed", field: "amount", message: "amount is not a valid number" });
  } else if (parsedAmount <= 0) {
    issues.push({ type: "inconsistent", field: "amount", message: "amount must be positive" });
  }

  const normalizedStage = normalizeStage(canonicalRow.stage);
  if (!normalizedStage) {
    issues.push({ type: "inconsistent", field: "stage", message: "stage is not recognized" });
  }

  const createdAt = parseDate(canonicalRow.created_at);
  if (!createdAt) {
    issues.push({ type: "malformed", field: "created_at", message: "created_at is not a valid date" });
  }

  const closedAt = parseDate(canonicalRow.closed_at);
  if (canonicalRow.closed_at && !closedAt) {
    issues.push({ type: "malformed", field: "closed_at", message: "closed_at is not a valid date" });
  }

  if (createdAt && closedAt && closedAt <= createdAt) {
    issues.push({
      type: "inconsistent",
      field: "closed_at",
      message: "closed_at must be later than created_at",
    });
  }

  if (parsedAmount !== null && parsedAmount > SUSPICIOUS_AMOUNT_THRESHOLD) {
    issues.push({
      type: "suspicious",
      field: "amount",
      message: `amount is unusually high (> ${SUSPICIOUS_AMOUNT_THRESHOLD})`,
    });
  }

  return {
    issues,
    normalized: {
      deal_id: canonicalRow.deal_id ? String(canonicalRow.deal_id).trim() : null,
      deal_name: canonicalRow.deal_name ? String(canonicalRow.deal_name).trim() : null,
      amount: parsedAmount,
      stage: normalizedStage,
      created_at: createdAt,
      closed_at: closedAt,
      owner: canonicalRow.owner ? String(canonicalRow.owner).trim() : null,
      region: canonicalRow.region ? String(canonicalRow.region).trim() : null,
    },
  };
}

function summarizeProfile(validDeals, issueCountsByType) {
  const stageDistribution = {};
  const owners = new Set();
  const regions = new Set();
  const amounts = [];

  for (const deal of validDeals) {
    stageDistribution[deal.stage] = (stageDistribution[deal.stage] || 0) + 1;
    owners.add(deal.owner);
    regions.add(deal.region);
    amounts.push(deal.amount);
  }

  amounts.sort((a, b) => a - b);

  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const mean = amounts.length ? total / amounts.length : 0;
  const median = !amounts.length
    ? 0
    : amounts.length % 2 === 0
      ? (amounts[amounts.length / 2 - 1] + amounts[amounts.length / 2]) / 2
      : amounts[Math.floor(amounts.length / 2)];

  return {
    quality: {
      missing_count: issueCountsByType.missing || 0,
      duplicate_count: issueCountsByType.duplicate || 0,
      malformed_count: issueCountsByType.malformed || 0,
      unknown_stage_count: issueCountsByType.unknown_stage || 0,
    },
    stage_distribution: stageDistribution,
    amount_stats: {
      min: amounts.length ? amounts[0] : 0,
      max: amounts.length ? amounts[amounts.length - 1] : 0,
      mean,
      median,
      total,
    },
    coverage: {
      owner_count: owners.size,
      region_count: regions.size,
    },
  };
}

module.exports = {
  toCanonicalRow,
  validateCanonicalRow,
  summarizeProfile,
};
