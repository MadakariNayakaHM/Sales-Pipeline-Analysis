const Dataset = require("../models/Dataset");
const Deal = require("../models/Deal");
const DatasetIssue = require("../models/DatasetIssue");
const DatasetProfile = require("../models/DatasetProfile");
const { REQUIRED_FIELDS, inferFieldMapping } = require("../utils/dataContract");
const {
  toCanonicalRow,
  validateCanonicalRow,
  summarizeProfile,
} = require("../utils/datasetValidation");

function countIssues(datasetIssues) {
  return datasetIssues.reduce((acc, issue) => {
    acc[issue.issue_type] = (acc[issue.issue_type] || 0) + 1;
    if (issue.field === "stage" && issue.message.includes("not recognized")) {
      acc.unknown_stage = (acc.unknown_stage || 0) + 1;
    }
    return acc;
  }, {});
}

function canPersistDeal(issueList) {
  return !issueList.some((issue) =>
    ["missing", "malformed", "inconsistent", "duplicate"].includes(issue.type)
  );
}

async function persistDataset({
  userId,
  datasetName,
  sourceType,
  mapping,
  records,
  parentDataset,
}) {
  const versionNumber = parentDataset ? parentDataset.version_number + 1 : 1;

  const dataset = await Dataset.create({
    user_id: userId,
    name: datasetName,
    source_type: sourceType || "csv",
    status: "uploaded",
    parent_dataset_id: parentDataset ? parentDataset._id : null,
    version_number: versionNumber,
    total_rows: records.length,
  });

  const validDeals = [];
  const datasetIssues = [];
  const seenDealIds = new Set();

  records.forEach((rawRecord, rowIndex) => {
    const canonical = toCanonicalRow(rawRecord, mapping);
    const { issues, normalized } = validateCanonicalRow(canonical);

    if (normalized.deal_id) {
      const duplicateKey = normalized.deal_id.toLowerCase();
      if (seenDealIds.has(duplicateKey)) {
        issues.push({
          type: "duplicate",
          field: "deal_id",
          message: "Duplicate deal_id within uploaded dataset",
        });
      } else {
        seenDealIds.add(duplicateKey);
      }
    }

    issues.forEach((issue) => {
      datasetIssues.push({
        dataset_id: dataset._id,
        row_index: rowIndex,
        issue_type: issue.type,
        field: issue.field,
        message: issue.message,
        record_key: normalized.deal_id,
        raw_record: rawRecord,
      });
    });

    if (canPersistDeal(issues)) {
      validDeals.push({
        dataset_id: dataset._id,
        ...normalized,
      });
    }
  });

  if (validDeals.length) {
    await Deal.insertMany(validDeals, { ordered: false });
  }

  if (datasetIssues.length) {
    await DatasetIssue.insertMany(datasetIssues, { ordered: false });
  }

  const issueCountsByType = countIssues(datasetIssues);
  const profileSummary = summarizeProfile(validDeals, issueCountsByType);

  const profile = await DatasetProfile.create({
    dataset_id: dataset._id,
    ...profileSummary,
  });

  dataset.valid_rows = validDeals.length;
  dataset.invalid_rows = records.length - validDeals.length;
  dataset.status = "profiled";
  await dataset.save();

  return { dataset, profile, issueCountsByType, mapping };
}

async function ingestDataset(req, res) {
  try {
    const {
      dataset_name,
      source_type,
      records,
      mapping: mappingOverride,
    } = req.body || {};

    if (!dataset_name || typeof dataset_name !== "string") {
      return res.status(400).json({ error: "dataset_name is required" });
    }

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: "records must be a non-empty array" });
    }

    const headers = Object.keys(records[0] || {});
    const mapping = inferFieldMapping(headers, mappingOverride || {});
    const missingMappings = REQUIRED_FIELDS.filter((field) => !mapping[field]);

    if (missingMappings.length) {
      return res.status(400).json({
        error: "required fields could not be mapped",
        unmapped_fields: missingMappings,
        inferred_mapping: mapping,
      });
    }

    const result = await persistDataset({
      userId: req.user._id,
      datasetName: dataset_name,
      sourceType: source_type,
      mapping,
      records,
      parentDataset: null,
    });

    return res.status(201).json({
      data: {
        dataset: result.dataset.toJSON(),
        profile: result.profile.toJSON(),
        mapping: result.mapping,
        issue_counts: result.issueCountsByType,
      },
    });
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ error: error.message });
    }

    return res.status(500).json({ error: "Failed to ingest dataset" });
  }
}

async function ingestDatasetUpdate(req, res) {
  try {
    const { datasetId } = req.params;
    const { records, source_type, mapping: mappingOverride } = req.body || {};

    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: "records must be a non-empty array" });
    }

    const previousDataset = await Dataset.findOne({ _id: datasetId, user_id: req.user._id });
    if (!previousDataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const headers = Object.keys(records[0] || {});
    const mapping = inferFieldMapping(headers, mappingOverride || {});
    const missingMappings = REQUIRED_FIELDS.filter((field) => !mapping[field]);

    if (missingMappings.length) {
      return res.status(400).json({
        error: "required fields could not be mapped",
        unmapped_fields: missingMappings,
        inferred_mapping: mapping,
      });
    }

    const result = await persistDataset({
      userId: req.user._id,
      datasetName: previousDataset.name,
      sourceType: source_type || previousDataset.source_type,
      mapping,
      records,
      parentDataset: previousDataset,
    });

    return res.status(201).json({
      data: {
        dataset: result.dataset.toJSON(),
        profile: result.profile.toJSON(),
        mapping: result.mapping,
        issue_counts: result.issueCountsByType,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: "Failed to ingest updated dataset" });
  }
}

async function getDatasetProfile(req, res) {
  try {
    const { datasetId } = req.params;

    const dataset = await Dataset.findOne({ _id: datasetId, user_id: req.user._id });
    if (!dataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const profile = await DatasetProfile.findOne({ dataset_id: dataset._id }).sort({ generated_at: -1 });

    if (!profile) {
      return res.status(404).json({ error: "Dataset profile not found" });
    }

    return res.status(200).json({
      data: {
        dataset: dataset.toJSON(),
        profile: profile.toJSON(),
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to fetch dataset profile" });
  }
}

async function getDatasetIssues(req, res) {
  try {
    const { datasetId } = req.params;
    const limit = Math.min(Number(req.query.limit) || 100, 500);

    const dataset = await Dataset.findOne({ _id: datasetId, user_id: req.user._id });
    if (!dataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const issues = await DatasetIssue.find({ dataset_id: dataset._id })
      .sort({ row_index: 1, created_at: 1 })
      .limit(limit);

    return res.status(200).json({
      data: {
        dataset: dataset.toJSON(),
        issues: issues.map((issue) => issue.toJSON()),
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to fetch dataset issues" });
  }
}

module.exports = {
  ingestDataset,
  ingestDatasetUpdate,
  getDatasetProfile,
  getDatasetIssues,
};
