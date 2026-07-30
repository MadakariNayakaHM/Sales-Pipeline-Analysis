const REQUIRED_FIELDS = [
  "deal_id",
  "deal_name",
  "amount",
  "stage",
  "created_at",
  "owner",
  "region",
];

const OPTIONAL_FIELDS = ["closed_at"];

const CANONICAL_FIELDS = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS];

const FIELD_ALIASES = {
  deal_id: ["deal_id", "id", "opportunity_id", "opportunityid", "oppty_id"],
  deal_name: ["deal_name", "name", "opportunity_name", "deal", "opportunity"],
  amount: ["amount", "value", "revenue", "deal_value", "arr", "acv"],
  stage: ["stage", "status", "pipeline_stage", "sales_stage"],
  created_at: ["created_at", "created_date", "createdon", "created", "opened_at"],
  closed_at: ["closed_at", "close_date", "closed_date", "closedon", "won_lost_date"],
  owner: ["owner", "assigned_to", "sales_rep", "rep", "account_executive", "assignee"],
  region: ["region", "territory", "geo", "market", "location"],
};

const STAGE_ALIASES = {
  discovery: "Discovery",
  prospecting: "Discovery",
  qualification: "Discovery",
  proposal: "Proposal",
  proposal_sent: "Proposal",
  negotiation: "Negotiation",
  negotiating: "Negotiation",
  won: "Won",
  closed_won: "Won",
  closedwon: "Won",
  lost: "Lost",
  closed_lost: "Lost",
  closedlost: "Lost",
};

function normalizeKey(key) {
  return String(key || "")
    .trim()
    .toLowerCase()
    .replace(/[\s.-]+/g, "_");
}

function inferFieldMapping(headers, mappingOverride = {}) {
  const normalizedHeaders = headers.map((header) => ({
    original: header,
    normalized: normalizeKey(header),
  }));

  const mapping = {};

  for (const field of CANONICAL_FIELDS) {
    const overrideKey = mappingOverride[field];
    if (overrideKey) {
      mapping[field] = overrideKey;
      continue;
    }

    const aliases = FIELD_ALIASES[field] || [];
    const hit = normalizedHeaders.find(({ normalized }) => aliases.includes(normalized));
    if (hit) {
      mapping[field] = hit.original;
    }
  }

  return mapping;
}

function normalizeStage(stageValue) {
  const normalized = normalizeKey(stageValue);
  return STAGE_ALIASES[normalized] || null;
}

function parseAmount(amountValue) {
  if (typeof amountValue === "number" && Number.isFinite(amountValue)) {
    return amountValue;
  }

  const cleaned = String(amountValue || "")
    .replace(/[$,\s]/g, "")
    .trim();

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(dateValue) {
  if (!dateValue) {
    return null;
  }

  const date = new Date(dateValue);
  return Number.isNaN(date.getTime()) ? null : date;
}

module.exports = {
  REQUIRED_FIELDS,
  OPTIONAL_FIELDS,
  CANONICAL_FIELDS,
  FIELD_ALIASES,
  inferFieldMapping,
  normalizeStage,
  parseAmount,
  parseDate,
};
