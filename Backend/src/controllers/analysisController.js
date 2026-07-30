const mongoose = require("mongoose");
const Dataset = require("../models/Dataset");
const DatasetProfile = require("../models/DatasetProfile");
const Deal = require("../models/Deal");
const AnalysisProposal = require("../models/AnalysisProposal");
const AnalysisSession = require("../models/AnalysisSession");
const {
  winRateByDimension,
  stageConversion,
  averageCycleTime,
  comparePeriods,
} = require("../services/analyticsEngine");
const {
  generatePlannerProposals,
  generateInterpretation,
  generateSessionCopilotReply,
  generateFinalizeSuggestion,
  getAiRuntimeInfo,
} = require("../services/agentService");
const { assessStalenessStatus } = require("../utils/stalenessAssessment");

function applyPeriodFilter(deals, period) {
  if (!period || !period.start || !period.end) {
    return deals;
  }

  const start = new Date(period.start);
  const end = new Date(period.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return deals;
  }

  return deals.filter((deal) => {
    const createdAt = new Date(deal.created_at);
    return createdAt >= start && createdAt <= end;
  });
}

function executeAnalysis(analysisType, deals) {
  switch (analysisType) {
    case "win_rate_by_owner":
      return winRateByDimension(deals, "owner");
    case "win_rate_by_region":
      return winRateByDimension(deals, "region");
    case "stage_conversion":
      return stageConversion(deals);
    case "average_cycle_time":
      return averageCycleTime(deals);
    default:
      throw new Error("Unsupported analysis type");
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toCsvValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  const text = typeof value === "string" ? value : JSON.stringify(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function rowsToCsv(rows) {
  if (!Array.isArray(rows) || !rows.length) {
    return "";
  }

  const columns = [...new Set(rows.flatMap((row) => Object.keys(row || {})))];
  const header = columns.join(",");
  const body = rows.map((row) => columns.map((column) => toCsvValue(row?.[column])).join(","));

  return [header, ...body].join("\n");
}

function interpretationTextList(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => item?.text).filter(Boolean);
}

function isFinalizedSession(sessionData) {
  const verdict = String(sessionData?.user_verdict || "").toLowerCase();
  return Boolean(sessionData?.finalized_at) || ["accepted", "rejected"].includes(verdict);
}

function summarizeSessionForCompare(sessionData, dataset) {
  const current = sessionData?.deterministic_result?.current || {};
  const chartSeries = Array.isArray(current?.chart?.series) ? current.chart.series : [];
  const evidenceRows = Array.isArray(current?.evidence) ? current.evidence : [];
  const interpretation = sessionData?.interpretation || {};

  return {
    session_id: sessionData.session_id,
    dataset: dataset
      ? {
          dataset_id: dataset._id?.toString() || sessionData.dataset_id,
          name: dataset.name,
          version_number: dataset.version_number,
        }
      : null,
    status: sessionData.status,
    stale_status: sessionData.stale_status,
    calculation_type: sessionData.calculation_type,
    metric: current.metric || null,
    chart_type: current?.chart?.type || null,
    chart_points: chartSeries.length,
    evidence_rows: evidenceRows.length,
    interpretation_counts: {
      observations: Array.isArray(interpretation.observations) ? interpretation.observations.length : 0,
      correlations: Array.isArray(interpretation.correlations) ? interpretation.correlations.length : 0,
      hypotheses: Array.isArray(interpretation.hypotheses) ? interpretation.hypotheses.length : 0,
    },
    user_verdict: sessionData.user_verdict,
    decision_confidence: sessionData.decision_confidence,
    decision_owner: sessionData.decision_owner,
    finalized_at: sessionData.finalized_at,
  };
}

function compareDeltaSummary(first, second) {
  const delta = {
    same_metric: first.metric === second.metric,
    same_chart_type: first.chart_type === second.chart_type,
    chart_points_delta: (second.chart_points || 0) - (first.chart_points || 0),
    evidence_rows_delta: (second.evidence_rows || 0) - (first.evidence_rows || 0),
    interpretation_deltas: {
      observations: (second.interpretation_counts?.observations || 0) - (first.interpretation_counts?.observations || 0),
      correlations: (second.interpretation_counts?.correlations || 0) - (first.interpretation_counts?.correlations || 0),
      hypotheses: (second.interpretation_counts?.hypotheses || 0) - (first.interpretation_counts?.hypotheses || 0),
    },
    verdict_changed: first.user_verdict !== second.user_verdict,
    stale_status_changed: first.stale_status !== second.stale_status,
    confidence_delta:
      Number.isFinite(first.decision_confidence) && Number.isFinite(second.decision_confidence)
        ? second.decision_confidence - first.decision_confidence
        : null,
  };

  const recommendations = [];

  if (!delta.same_metric) {
    recommendations.push("Metrics differ between sessions; review scope alignment before decision.");
  }

  if (Math.abs(delta.evidence_rows_delta) >= 5) {
    recommendations.push("Evidence volume shifted significantly; validate data version differences.");
  }

  if (delta.stale_status_changed && second.stale_status === "stale") {
    recommendations.push("Latest session is stale relative to prior outcome; trigger rerun validation.");
  }

  if (delta.verdict_changed) {
    recommendations.push("User verdict changed; document rationale in final notes for auditability.");
  }

  if (!recommendations.length) {
    recommendations.push("No major structural deltas detected; focus on interpretation quality and owner action plan.");
  }

  return {
    ...delta,
    recommendations,
  };
}

function toInterpretationArray(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => ({
      text: String(item?.text || "").trim(),
      record_ids: Array.isArray(item?.record_ids) ? item.record_ids.map((id) => String(id)) : [],
      calculation_ids: Array.isArray(item?.calculation_ids)
        ? item.calculation_ids.map((id) => String(id))
        : [],
    }))
    .filter((item) => item.text);
}

function mergeInterpretationGroupWithEvidence(nextItems, previousItems) {
  const previous = toInterpretationArray(previousItems);
  const byText = new Map();

  for (const item of previous) {
    const key = item.text.toLowerCase();
    const list = byText.get(key) || [];
    list.push(item);
    byText.set(key, list);
  }

  return toInterpretationArray(nextItems).map((item, index) => {
    const hasOwnEvidence = item.record_ids.length > 0 || item.calculation_ids.length > 0;
    if (hasOwnEvidence) {
      return item;
    }

    const key = item.text.toLowerCase();
    const matchedByText = byText.get(key) || [];
    if (matchedByText.length) {
      const picked = matchedByText.shift();
      return {
        ...item,
        record_ids: picked.record_ids,
        calculation_ids: picked.calculation_ids,
      };
    }

    const fallback = previous[index];
    if (fallback) {
      return {
        ...item,
        record_ids: fallback.record_ids,
        calculation_ids: fallback.calculation_ids,
      };
    }

    return item;
  });
}

function mergeInterpretationWithEvidence(nextInterpretation, previousInterpretation) {
  const next = nextInterpretation || {};
  const previous = previousInterpretation || {};

  return {
    observations: mergeInterpretationGroupWithEvidence(next.observations, previous.observations),
    correlations: mergeInterpretationGroupWithEvidence(next.correlations, previous.correlations),
    hypotheses: mergeInterpretationGroupWithEvidence(next.hypotheses, previous.hypotheses),
  };
}

async function createProposals(req, res) {
  try {
    const { dataset_id, ai_options } = req.body || {};

    if (!dataset_id || !mongoose.Types.ObjectId.isValid(dataset_id)) {
      return res.status(400).json({ error: "dataset_id is required" });
    }

    const dataset = await Dataset.findOne({ _id: dataset_id, user_id: req.user._id });
    if (!dataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const profile = await DatasetProfile.findOne({ dataset_id: dataset._id }).sort({ generated_at: -1 });
    if (!profile) {
      return res.status(404).json({ error: "Dataset profile not found" });
    }

    await AnalysisProposal.deleteMany({ dataset_id: dataset._id, created_by: req.user._id, status: "proposed" });

    const proposals = (await generatePlannerProposals({
      dataset: dataset.toJSON(),
      profile: profile.toJSON(),
      aiOptions: ai_options,
    })).map((proposal) => ({
      dataset_id: dataset._id,
      created_by: req.user._id,
      ...proposal,
    }));

    const saved = await AnalysisProposal.insertMany(proposals);

    return res.status(201).json({
      data: {
        proposals: saved.map((proposal) => proposal.toJSON()),
        ai: {
          stage: "proposal_planning",
          ...getAiRuntimeInfo(ai_options),
        },
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to create analysis proposals" });
  }
}

async function listProposals(req, res) {
  try {
    const { datasetId } = req.params;

    const dataset = await Dataset.findOne({ _id: datasetId, user_id: req.user._id });
    if (!dataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const proposals = await AnalysisProposal.find({ dataset_id: dataset._id }).sort({ created_at: -1 });
    return res.status(200).json({ data: { proposals: proposals.map((proposal) => proposal.toJSON()) } });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to list proposals" });
  }
}

async function approveProposal(req, res) {
  try {
    const { proposalId } = req.params;

    const proposal = await AnalysisProposal.findOne({ _id: proposalId, created_by: req.user._id });
    if (!proposal) {
      return res.status(404).json({ error: "Proposal not found" });
    }

    proposal.status = "approved";
    proposal.approved_by = req.user._id;
    proposal.approved_at = new Date();
    await proposal.save();

    return res.status(200).json({ data: { proposal: proposal.toJSON() } });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to approve proposal" });
  }
}

async function rejectProposal(req, res) {
  try {
    const { proposalId } = req.params;
    const { reason } = req.body || {};

    const proposal = await AnalysisProposal.findOne({ _id: proposalId, created_by: req.user._id });
    if (!proposal) {
      return res.status(404).json({ error: "Proposal not found" });
    }

    proposal.status = "rejected";
    proposal.rejected_at = new Date();
    proposal.rejection_reason = reason || "Rejected by user";
    await proposal.save();

    return res.status(200).json({ data: { proposal: proposal.toJSON() } });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to reject proposal" });
  }
}

async function runApprovedAnalysis(req, res) {
  try {
    const { proposal_id, parameters, period_current, period_compare, ai_options } = req.body || {};

    if (!proposal_id) {
      return res.status(400).json({ error: "proposal_id is required" });
    }

    const proposal = await AnalysisProposal.findOne({ _id: proposal_id, created_by: req.user._id });
    if (!proposal) {
      return res.status(404).json({ error: "Proposal not found" });
    }

    if (proposal.status !== "approved") {
      return res.status(400).json({ error: "Proposal must be approved before execution" });
    }

    const dataset = await Dataset.findOne({ _id: proposal.dataset_id, user_id: req.user._id });
    if (!dataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const allDeals = await Deal.find({ dataset_id: dataset._id }).lean();

    const currentDeals = applyPeriodFilter(allDeals, period_current);
    const compareDeals = applyPeriodFilter(allDeals, period_compare);

    const currentResult = executeAnalysis(proposal.analysis_type, currentDeals);
    const previousResult = period_compare
      ? executeAnalysis(proposal.analysis_type, compareDeals)
      : null;

    const periodComparison = comparePeriods(currentResult, previousResult);
    const interpretation = await generateInterpretation({
      analysisType: proposal.analysis_type,
      result: currentResult,
      aiOptions: ai_options,
    });

    const evidenceRefs = (currentResult.evidence || []).map((row) => ({
      record_id: (row.record_ids || [])[0] || null,
      calculation_id: row.calculation_id || null,
      note: `${proposal.analysis_type} evidence`,
    }));

    const session = await AnalysisSession.create({
      dataset_id: dataset._id,
      proposal_id: proposal._id,
      created_by: req.user._id,
      calculation_type: proposal.analysis_type,
      parameters: parameters || {},
      deterministic_result: {
        current: currentResult,
        previous: previousResult,
        comparison: periodComparison,
      },
      evidence_refs: evidenceRefs,
      interpretation,
      status: "draft",
      stale_status: "fresh",
    });

    return res.status(201).json({
      data: {
        session: session.toJSON(),
        chart: currentResult.chart,
        evidence_table: currentResult.evidence,
        interpretation,
        period_comparison: periodComparison,
        ai: {
          stage: "insight_interpretation",
          ...getAiRuntimeInfo(ai_options),
        },
      },
    });
  } catch (error) {
    return res.status(500).json({ error: "Failed to run approved analysis" });
  }
}

async function saveSession(req, res) {
  try {
    const { sessionId } = req.params;

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id });
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    session.status = "saved";
    session.saved_at = new Date();
    await session.save();

    return res.status(200).json({ data: { session: session.toJSON() } });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to save session" });
  }
}

async function updateSessionInterpretation(req, res) {
  try {
    const { sessionId } = req.params;
    const {
      interpretation,
      final_user_notes,
      user_verdict,
      decision_confidence,
      decision_owner,
      decision_action,
    } = req.body || {};

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id });
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    if (interpretation) {
      session.interpretation = mergeInterpretationWithEvidence(interpretation, session.interpretation);
    }

    if (typeof final_user_notes === "string") {
      session.final_user_notes = final_user_notes;
    }

    if (user_verdict) {
      session.user_verdict = user_verdict;
      if (["accepted", "rejected"].includes(String(user_verdict).toLowerCase())) {
        session.finalized_at = new Date();
      }
    }

    if (decision_confidence !== undefined && decision_confidence !== null) {
      const parsedConfidence = Number(decision_confidence);
      if (Number.isFinite(parsedConfidence)) {
        session.decision_confidence = Math.max(0, Math.min(100, parsedConfidence));
      }
    }

    if (typeof decision_owner === "string") {
      session.decision_owner = decision_owner.trim() || null;
    }

    if (typeof decision_action === "string") {
      session.decision_action = decision_action.trim() || null;
    }

    await session.save();

    return res.status(200).json({ data: { session: session.toJSON() } });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to update session interpretation" });
  }
}

async function rerunSession(req, res) {
  try {
    const { sessionId } = req.params;
    const { ai_options } = req.body || {};

    const previousSession = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id });
    if (!previousSession) {
      return res.status(404).json({ error: "Session not found" });
    }

    const sourceDataset = await Dataset.findOne({ _id: previousSession.dataset_id, user_id: req.user._id });
    if (!sourceDataset) {
      return res.status(404).json({ error: "Dataset not found" });
    }

    const latestDataset = await Dataset.findOne({
      user_id: req.user._id,
      name: sourceDataset.name,
    }).sort({ version_number: -1, created_at: -1 });

    const dataset = latestDataset || sourceDataset;

    const allDeals = await Deal.find({ dataset_id: dataset._id }).lean();
    const currentResult = executeAnalysis(previousSession.calculation_type, allDeals);

    const interpretation = await generateInterpretation({
      analysisType: previousSession.calculation_type,
      result: currentResult,
      aiOptions: ai_options,
    });
    const previousResult = previousSession.deterministic_result?.current;

    const periodComparison = comparePeriods(currentResult, previousResult);

    const stalenessAssessment = assessStalenessStatus(previousSession.toJSON(), periodComparison);

    if (stalenessAssessment.status === "fresh") {
      const wasStale = ["stale", "contradicted"].includes(previousSession.stale_status);
      previousSession.stale_status = "fresh";
      if (["stale", "contradicted"].includes(previousSession.status)) {
        previousSession.status = previousSession.saved_at ? "saved" : "draft";
      }

      if (wasStale || previousSession.isModified("status")) {
        await previousSession.save();
      }
    } else {
      previousSession.stale_status = stalenessAssessment.status;
      if (previousSession.status === "saved") {
        previousSession.status = stalenessAssessment.status;
      }
      await previousSession.save();
    }

    const session = await AnalysisSession.create({
      dataset_id: previousSession.dataset_id,
      proposal_id: previousSession.proposal_id,
      created_by: req.user._id,
      calculation_type: previousSession.calculation_type,
      parameters: previousSession.parameters || {},
      deterministic_result: {
        current: currentResult,
        previous: previousResult,
        comparison: periodComparison,
      },
      evidence_refs: (currentResult.evidence || []).map((row) => ({
        record_id: (row.record_ids || [])[0] || null,
        calculation_id: row.calculation_id || null,
        note: "rerun evidence",
      })),
      interpretation,
      status: "draft",
      stale_status: "fresh",
    });

    return res.status(201).json({
      data: {
        session: session.toJSON(),
        rerun_dataset: {
          dataset_id: dataset._id.toString(),
          name: dataset.name,
          version_number: dataset.version_number,
          based_on_previous_session_dataset: String(dataset._id) === String(previousSession.dataset_id),
        },
        chart: currentResult.chart,
        evidence_table: currentResult.evidence,
        interpretation,
        staleness_assessment: stalenessAssessment,
        previous_session_updated: previousSession.toJSON(),
        ai: {
          stage: "insight_interpretation",
          ...getAiRuntimeInfo(ai_options),
        },
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to rerun analysis session" });
  }
}

async function listSessions(req, res) {
  try {
    const { status, dataset_id, limit, page, q } = req.query || {};
    const query = { created_by: req.user._id };

    if (status) {
      const normalizedStatus = String(status).trim().toLowerCase();
      if (normalizedStatus !== "all") {
        query.status = normalizedStatus;
      }
    }

    if (dataset_id && mongoose.Types.ObjectId.isValid(dataset_id)) {
      query.dataset_id = dataset_id;
    }

    const search = String(q || "").trim();
    if (search) {
      const matchingDatasets = await Dataset.find({
        user_id: req.user._id,
        name: { $regex: escapeRegex(search), $options: "i" },
      })
        .select("_id")
        .limit(500)
        .lean();

      const matchingIds = matchingDatasets.map((item) => item._id);
      if (!matchingIds.length) {
        return res.status(200).json({
          data: {
            sessions: [],
            pagination: {
              page: 1,
              limit: 0,
              total_count: 0,
              total_pages: 0,
              has_next: false,
              has_previous: false,
            },
          },
        });
      }

      query.dataset_id = query.dataset_id
        ? { $in: matchingIds.filter((id) => String(id) === String(query.dataset_id)) }
        : { $in: matchingIds };
    }

    const parsedLimit = Number(limit);
    const safeLimit = Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 100)
      : 10;

    const parsedPage = Number(page);
    const safePage = Number.isFinite(parsedPage) && parsedPage > 0
      ? Math.floor(parsedPage)
      : 1;

    const totalCount = await AnalysisSession.countDocuments(query);
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / safeLimit);
    const skip = (safePage - 1) * safeLimit;

    const sessions = await AnalysisSession.find(query)
      .populate("dataset_id", "name version_number")
      .sort({ saved_at: -1, created_at: -1 })
      .skip(skip)
      .limit(safeLimit);

    const items = sessions.map((session) => {
      const data = session.toJSON();
      const dataset = session.dataset_id;
      return {
        ...data,
        dataset: dataset
          ? {
              dataset_id: dataset._id?.toString() || data.dataset_id,
              name: dataset.name,
              version_number: dataset.version_number,
            }
          : null,
      };
    });

    return res.status(200).json({
      data: {
        sessions: items,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total_count: totalCount,
          total_pages: totalPages,
          has_next: totalPages > 0 && safePage < totalPages,
          has_previous: safePage > 1,
        },
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to list analysis sessions" });
  }
}

async function getSession(req, res) {
  try {
    const { sessionId } = req.params;

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id })
      .populate("dataset_id", "name version_number");

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const sessionData = session.toJSON();
    const dataset = session.dataset_id;
    const current = sessionData?.deterministic_result?.current || {};

    return res.status(200).json({
      data: {
        session: {
          ...sessionData,
          dataset: dataset
            ? {
                dataset_id: dataset._id?.toString() || sessionData.dataset_id,
                name: dataset.name,
                version_number: dataset.version_number,
              }
            : null,
        },
        chart: current.chart || null,
        evidence_table: Array.isArray(current.evidence) ? current.evidence : [],
        interpretation: sessionData.interpretation,
        period_comparison: sessionData?.deterministic_result?.comparison || null,
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to load analysis session" });
  }
}

async function exportSession(req, res) {
  try {
    const { sessionId } = req.params;
    const format = String(req.query?.format || "json").trim().toLowerCase();
    const finalizedOnly = String(req.query?.finalized_only || "false").toLowerCase() === "true";
    const allowedFormats = ["json", "csv", "report"];

    if (!allowedFormats.includes(format)) {
      return res.status(400).json({ error: "format must be one of json, csv, report" });
    }

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id })
      .populate("dataset_id", "name version_number");

    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const sessionData = session.toJSON();
    const dataset = session.dataset_id;
    const current = sessionData?.deterministic_result?.current || {};
    const evidenceRows = Array.isArray(current.evidence) ? current.evidence : [];

    if (finalizedOnly && !isFinalizedSession(sessionData)) {
      return res.status(400).json({ error: "Session is not finalized yet" });
    }

    const reportWatermark = isFinalizedSession(sessionData) ? "FINALIZED DECISION" : "DRAFT DECISION";
    const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    const fileBase = `analysis-session-${sessionData.session_id}-${timestamp}`;

    if (format === "csv") {
      const csv = rowsToCsv(evidenceRows);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${fileBase}-evidence.csv"`);
      return res.status(200).send(csv);
    }

    if (format === "report") {
      const reportPayload = {
        report_title: "Retrospective Analytics Decision Report",
        generated_at: new Date().toISOString(),
        watermark: reportWatermark,
        session: {
          session_id: sessionData.session_id,
          dataset: dataset
            ? {
                dataset_id: dataset._id?.toString() || sessionData.dataset_id,
                name: dataset.name,
                version_number: dataset.version_number,
              }
            : null,
          calculation_type: sessionData.calculation_type,
          status: sessionData.status,
          stale_status: sessionData.stale_status,
          saved_at: sessionData.saved_at,
          finalized_at: sessionData.finalized_at,
          user_verdict: sessionData.user_verdict,
          decision_confidence: sessionData.decision_confidence,
          decision_owner: sessionData.decision_owner,
          decision_action: sessionData.decision_action,
          final_user_notes: sessionData.final_user_notes,
        },
        analysis_summary: {
          metric: current.metric || null,
          chart_type: current?.chart?.type || null,
          chart_points: Array.isArray(current?.chart?.series) ? current.chart.series.length : 0,
          evidence_rows: evidenceRows.length,
        },
        interpretation: {
          observations: interpretationTextList(sessionData?.interpretation?.observations),
          correlations: interpretationTextList(sessionData?.interpretation?.correlations),
          hypotheses: interpretationTextList(sessionData?.interpretation?.hypotheses),
        },
      };

      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${fileBase}-report.json"`);
      return res.status(200).send(JSON.stringify(reportPayload, null, 2));
    }

    const jsonPayload = {
      exported_at: new Date().toISOString(),
      watermark: reportWatermark,
      session: sessionData,
      dataset: dataset
        ? {
            dataset_id: dataset._id?.toString() || sessionData.dataset_id,
            name: dataset.name,
            version_number: dataset.version_number,
          }
        : null,
      chart: current.chart || null,
      evidence_table: evidenceRows,
      interpretation: sessionData.interpretation,
    };

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${fileBase}.json"`);
    return res.status(200).send(JSON.stringify(jsonPayload, null, 2));
  } catch (_error) {
    return res.status(500).json({ error: "Failed to export analysis session" });
  }
}

async function exportComparedSessions(req, res) {
  try {
    const { session_ids } = req.query || {};
    const format = String(req.query?.format || "report").trim().toLowerCase();
    const finalizedOnly = String(req.query?.finalized_only || "false").toLowerCase() === "true";
    const allowedFormats = ["report", "json", "csv"];

    if (!allowedFormats.includes(format)) {
      return res.status(400).json({ error: "format must be one of report, json, csv" });
    }

    const ids = String(session_ids || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);

    if (ids.length !== 2 || !ids.every((id) => mongoose.Types.ObjectId.isValid(id))) {
      return res.status(400).json({ error: "Provide exactly two valid session_ids" });
    }

    const sessions = await AnalysisSession.find({
      _id: { $in: ids },
      created_by: req.user._id,
    }).populate("dataset_id", "name version_number");

    if (sessions.length !== 2) {
      return res.status(404).json({ error: "One or more sessions not found" });
    }

    const sessionById = new Map(sessions.map((item) => [String(item._id), item]));
    const orderedSessions = ids.map((id) => sessionById.get(id));

    const firstData = orderedSessions[0].toJSON();
    const secondData = orderedSessions[1].toJSON();
    const firstSummary = summarizeSessionForCompare(firstData, orderedSessions[0].dataset_id);
    const secondSummary = summarizeSessionForCompare(secondData, orderedSessions[1].dataset_id);

    if (finalizedOnly && (!isFinalizedSession(firstData) || !isFinalizedSession(secondData))) {
      return res.status(400).json({ error: "Both sessions must be finalized for finalized-only compare export" });
    }

    const deltaSummary = compareDeltaSummary(firstSummary, secondSummary);
    const compareWatermark =
      isFinalizedSession(firstData) && isFinalizedSession(secondData)
        ? "FINALIZED DECISION COMPARISON"
        : "DRAFT DECISION COMPARISON";

    const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    const fileBase = `analysis-compare-${firstSummary.session_id}-${secondSummary.session_id}-${timestamp}`;

    if (format === "csv") {
      const csvRows = [
        {
          session_id: firstSummary.session_id,
          dataset: firstSummary.dataset?.name,
          metric: firstSummary.metric,
          chart_points: firstSummary.chart_points,
          evidence_rows: firstSummary.evidence_rows,
          verdict: firstSummary.user_verdict,
          stale_status: firstSummary.stale_status,
        },
        {
          session_id: secondSummary.session_id,
          dataset: secondSummary.dataset?.name,
          metric: secondSummary.metric,
          chart_points: secondSummary.chart_points,
          evidence_rows: secondSummary.evidence_rows,
          verdict: secondSummary.user_verdict,
          stale_status: secondSummary.stale_status,
        },
      ];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${fileBase}.csv"`);
      return res.status(200).send(rowsToCsv(csvRows));
    }

    const comparePayload = {
      exported_at: new Date().toISOString(),
      watermark: compareWatermark,
      first_session: firstSummary,
      second_session: secondSummary,
      delta_summary: deltaSummary,
    };

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    const reportSuffix = format === "report" ? "-report.json" : ".json";
    res.setHeader("Content-Disposition", `attachment; filename="${fileBase}${reportSuffix}"`);
    return res.status(200).send(JSON.stringify(comparePayload, null, 2));
  } catch (_error) {
    return res.status(500).json({ error: "Failed to export compared sessions" });
  }
}

async function sessionCopilot(req, res) {
  try {
    const { sessionId } = req.params;
    const { question, ai_options } = req.body || {};

    const cleanQuestion = String(question || "").trim();
    if (!cleanQuestion) {
      return res.status(400).json({ error: "question is required" });
    }

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id });
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const data = session.toJSON();
    const current = data?.deterministic_result?.current || {};
    const interpretation = data?.interpretation || {};
    const sessionSummary = {
      session_id: data.session_id,
      calculation_type: data.calculation_type,
      metric: current.metric || null,
      chart_type: current?.chart?.type || null,
      chart_points: Array.isArray(current?.chart?.series) ? current.chart.series.length : 0,
      evidence_rows: Array.isArray(current?.evidence) ? current.evidence.length : 0,
      stale_status: data.stale_status,
      status: data.status,
      user_verdict: data.user_verdict,
      interpretation_counts: {
        observations: Array.isArray(interpretation?.observations) ? interpretation.observations.length : 0,
        correlations: Array.isArray(interpretation?.correlations) ? interpretation.correlations.length : 0,
        hypotheses: Array.isArray(interpretation?.hypotheses) ? interpretation.hypotheses.length : 0,
      },
      decision: {
        confidence: data.decision_confidence,
        owner: data.decision_owner,
        action: data.decision_action,
      },
    };

    const reply = await generateSessionCopilotReply({
      question: cleanQuestion,
      sessionSummary,
      aiOptions: ai_options,
    });

    return res.status(200).json({
      data: {
        session_id: data.session_id,
        question: cleanQuestion,
        copilot: reply,
        ai: {
          stage: "session_copilot",
          ...getAiRuntimeInfo(ai_options),
        },
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to generate copilot response" });
  }
}

async function sessionFinalizeAssist(req, res) {
  try {
    const { sessionId } = req.params;
    const { ai_options, draft_decision, assist_mode } = req.body || {};

    const session = await AnalysisSession.findOne({ _id: sessionId, created_by: req.user._id });
    if (!session) {
      return res.status(404).json({ error: "Session not found" });
    }

    const data = session.toJSON();
    const current = data?.deterministic_result?.current || {};
    const interpretation = data?.interpretation || {};
    const sessionSummary = {
      session_id: data.session_id,
      calculation_type: data.calculation_type,
      metric: current.metric || null,
      chart_type: current?.chart?.type || null,
      chart_points: Array.isArray(current?.chart?.series) ? current.chart.series.length : 0,
      evidence_rows: Array.isArray(current?.evidence) ? current.evidence.length : 0,
      stale_status: data.stale_status,
      status: data.status,
      user_verdict: data.user_verdict,
      interpretation_counts: {
        observations: Array.isArray(interpretation?.observations) ? interpretation.observations.length : 0,
        correlations: Array.isArray(interpretation?.correlations) ? interpretation.correlations.length : 0,
        hypotheses: Array.isArray(interpretation?.hypotheses) ? interpretation.hypotheses.length : 0,
      },
      decision: {
        confidence: data.decision_confidence,
        owner: data.decision_owner,
        action: data.decision_action,
      },
    };

    const suggestion = await generateFinalizeSuggestion({
      sessionSummary,
      draftDecision: draft_decision || {},
      aiOptions: ai_options,
      assistMode: assist_mode,
    });

    return res.status(200).json({
      data: {
        session_id: data.session_id,
        suggestion,
        ai: {
          stage: "finalize_assist",
          ...getAiRuntimeInfo(ai_options),
        },
      },
    });
  } catch (_error) {
    return res.status(500).json({ error: "Failed to generate finalize assistance" });
  }
}

module.exports = {
  createProposals,
  listProposals,
  approveProposal,
  rejectProposal,
  runApprovedAnalysis,
  saveSession,
  updateSessionInterpretation,
  rerunSession,
  listSessions,
  getSession,
  exportSession,
  exportComparedSessions,
  sessionCopilot,
  sessionFinalizeAssist,
};
