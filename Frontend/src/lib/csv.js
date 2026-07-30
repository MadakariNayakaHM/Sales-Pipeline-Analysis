import Papa from "papaparse";

export const CANONICAL_FIELDS = [
  "deal_id",
  "deal_name",
  "amount",
  "stage",
  "created_at",
  "closed_at",
  "owner",
  "region",
];

const aliases = {
  deal_id: ["deal_id", "id", "opportunity_id", "oppty_id"],
  deal_name: ["deal_name", "name", "opportunity_name", "deal"],
  amount: ["amount", "value", "revenue", "deal_value", "arr", "acv"],
  stage: ["stage", "status", "pipeline_stage", "sales_stage"],
  created_at: ["created_at", "created_date", "createdon", "opened_at"],
  closed_at: ["closed_at", "close_date", "closed_date", "closedon"],
  owner: ["owner", "assigned_to", "sales_rep", "rep", "assignee"],
  region: ["region", "territory", "geo", "market", "location"],
};

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\s.-]+/g, "_");
}

export function inferMapping(headers) {
  const mapping = {};

  for (const field of CANONICAL_FIELDS) {
    const hit = headers.find((header) => aliases[field].includes(norm(header)));
    if (hit) {
      mapping[field] = hit;
    }
  }

  return mapping;
}

export function parseCsvFile(file) {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = Array.isArray(results?.data) ? results.data : [];
        const headers = Array.isArray(results?.meta?.fields) ? results.meta.fields : [];
        resolve({ rows, headers });
      },
      error: (error) => reject(error),
    });
  });
}
