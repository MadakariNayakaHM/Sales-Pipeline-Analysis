const { buildInterpretation } = require("./interpretationService");

const ANALYSIS_CATALOG = {
  stage_conversion: {
    title: "Stage Conversion Funnel",
    reasoning:
      "This identifies where opportunities drop across pipeline stages and highlights bottleneck transitions.",
    required_fields: ["stage", "deal_id"],
  },
  win_rate_by_owner: {
    title: "Win Rate by Sales Owner",
    reasoning:
      "This compares owner-level conversion outcomes to surface high-performing and underperforming execution patterns.",
    required_fields: ["owner", "stage", "deal_id"],
  },
  win_rate_by_region: {
    title: "Win Rate by Region",
    reasoning:
      "This checks geographic performance distribution to identify region-specific conversion opportunities.",
    required_fields: ["region", "stage", "deal_id"],
  },
  average_cycle_time: {
    title: "Average Sales Cycle Time",
    reasoning:
      "This tracks closure speed and helps evaluate efficiency from creation to close across closed opportunities.",
    required_fields: ["created_at", "closed_at", "stage", "deal_id"],
  },
};

const ALLOWED_FIELDS = [
  "deal_id",
  "deal_name",
  "amount",
  "stage",
  "created_at",
  "closed_at",
  "owner",
  "region",
];

const DEFAULT_PROVIDER = "groq";
const SUPPORTED_PROVIDERS = ["groq", "openai", "anthropic", "custom"];

function normalizeAiOptions(aiOptions = {}) {
  if (!aiOptions || typeof aiOptions !== "object") {
    return {};
  }

  const normalized = {};

  if (typeof aiOptions.provider === "string") {
    const provider = aiOptions.provider.trim().toLowerCase();
    if (SUPPORTED_PROVIDERS.includes(provider)) {
      normalized.provider = provider;
    }
  }

  if (typeof aiOptions.model === "string" && aiOptions.model.trim()) {
    normalized.model = aiOptions.model.trim().slice(0, 120);
  }

  if (typeof aiOptions.base_url === "string" && aiOptions.base_url.trim()) {
    normalized.base_url = aiOptions.base_url.trim().slice(0, 500);
  }

  return normalized;
}

function parseJsonSafe(content) {
  try {
    return JSON.parse(content);
  } catch (_error) {
    return null;
  }
}

function parseJsonFromText(content) {
  if (!content || typeof content !== "string") {
    return null;
  }

  const direct = parseJsonSafe(content);
  if (direct) {
    return direct;
  }

  const fencedMatch = content.match(/```json\s*([\s\S]*?)```/i) || content.match(/```\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    const fenced = parseJsonSafe(fencedMatch[1].trim());
    if (fenced) {
      return fenced;
    }
  }

  const firstBrace = content.indexOf("{");
  const lastBrace = content.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return parseJsonSafe(content.slice(firstBrace, lastBrace + 1));
  }

  return null;
}

function resolveProvider(aiOptions = {}) {
  const options = normalizeAiOptions(aiOptions);
  const raw = String(options.provider || process.env.AI_PROVIDER || DEFAULT_PROVIDER)
    .trim()
    .toLowerCase();

  return SUPPORTED_PROVIDERS.includes(raw) ? raw : DEFAULT_PROVIDER;
}

function resolveProviderConfig(aiOptions = {}) {
  const options = normalizeAiOptions(aiOptions);
  const provider = resolveProvider(options);

  if (provider === "groq") {
    return {
      provider,
      apiKey: process.env.GROQ_API_KEY,
      model: options.model || process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      baseUrl: options.base_url || process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
    };
  }

  if (provider === "openai") {
    return {
      provider,
      apiKey: process.env.OPENAI_API_KEY,
      model: options.model || process.env.OPENAI_MODEL || "gpt-4o-mini",
      baseUrl: options.base_url || process.env.OPENAI_BASE_URL || "https://api.openai.com/v1",
    };
  }

  if (provider === "anthropic") {
    return {
      provider,
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: options.model || process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest",
      baseUrl: options.base_url || process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com/v1",
    };
  }

  return {
    provider: "custom",
    apiKey: process.env.AI_API_KEY,
    model: options.model || process.env.AI_MODEL || "gpt-4o-mini",
    baseUrl: options.base_url || process.env.AI_BASE_URL || "https://api.openai.com/v1",
  };
}

function getAiRuntimeInfo(aiOptions = {}) {
  const config = resolveProviderConfig(aiOptions);
  return {
    provider: config.provider,
    model: config.model,
    base_url: config.baseUrl,
    enabled: Boolean(config.apiKey),
  };
}

async function callOpenAICompatibleJson({ apiKey, baseUrl, model, systemPrompt, userPrompt }) {
  if (!apiKey || !baseUrl || !model) {
    return null;
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI-compatible request failed: ${response.status} ${detail}`);
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content || "";
  return parseJsonFromText(content);
}

async function callAnthropicJson({ apiKey, baseUrl, model, systemPrompt, userPrompt }) {
  if (!apiKey || !baseUrl || !model) {
    return null;
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1200,
      temperature: 0.2,
      system: `${systemPrompt} Return strict JSON only.`,
      messages: [
        {
          role: "user",
          content: userPrompt,
        },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Anthropic request failed: ${response.status} ${detail}`);
  }

  const payload = await response.json();
  const textParts = Array.isArray(payload?.content)
    ? payload.content
        .filter((part) => part?.type === "text" && typeof part?.text === "string")
        .map((part) => part.text)
    : [];

  return parseJsonFromText(textParts.join("\n"));
}

async function callModelJson({ systemPrompt, userPrompt, aiOptions }) {
  const config = resolveProviderConfig(aiOptions);

  if (config.provider === "anthropic") {
    return callAnthropicJson({
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      model: config.model,
      systemPrompt,
      userPrompt,
    });
  }

  return callOpenAICompatibleJson({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    model: config.model,
    systemPrompt,
    userPrompt,
  });
}

function defaultPlannerProposals(profile) {
  const templates = [
    "stage_conversion",
    "win_rate_by_owner",
    "win_rate_by_region",
    "average_cycle_time",
  ];

  let proposalTypes = templates;

  if ((profile?.coverage?.owner_count || 0) <= 1) {
    proposalTypes = proposalTypes.filter((type) => type !== "win_rate_by_owner");
  }

  if ((profile?.coverage?.region_count || 0) <= 1) {
    proposalTypes = proposalTypes.filter((type) => type !== "win_rate_by_region");
  }

  return proposalTypes.slice(0, 3).map((type) => ({
    analysis_type: type,
    title: ANALYSIS_CATALOG[type].title,
    reasoning: ANALYSIS_CATALOG[type].reasoning,
    required_fields: ANALYSIS_CATALOG[type].required_fields,
  }));
}

function sanitizeProposal(proposal) {
  if (!proposal || typeof proposal !== "object") {
    return null;
  }

  const analysisType = String(proposal.analysis_type || "").trim();
  const catalog = ANALYSIS_CATALOG[analysisType];

  if (!catalog) {
    return null;
  }

  const requiredFields = Array.isArray(proposal.required_fields)
    ? proposal.required_fields.filter((field) => ALLOWED_FIELDS.includes(field))
    : [];

  return {
    analysis_type: analysisType,
    title: String(proposal.title || catalog.title).trim().slice(0, 180),
    reasoning: String(proposal.reasoning || catalog.reasoning).trim().slice(0, 4000),
    required_fields: requiredFields.length
      ? [...new Set(requiredFields)]
      : catalog.required_fields,
  };
}

function extractEvidenceIds(result) {
  const evidence = Array.isArray(result?.evidence) ? result.evidence : [];
  const recordIds = new Set();
  const calculationIds = new Set();

  for (const row of evidence) {
    if (Array.isArray(row.record_ids)) {
      row.record_ids.forEach((id) => recordIds.add(String(id)));
    }

    if (row.calculation_id) {
      calculationIds.add(String(row.calculation_id));
    }
  }

  return {
    recordIds,
    calculationIds,
  };
}

function sanitizeInsightItems(items, allowedRecordIds, allowedCalculationIds) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .slice(0, 6)
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const text = String(item.text || "").trim();
      if (!text) {
        return null;
      }

      const recordIds = Array.isArray(item.record_ids)
        ? item.record_ids
            .map((id) => String(id))
            .filter((id) => allowedRecordIds.has(id))
        : [];

      const calculationIds = Array.isArray(item.calculation_ids)
        ? item.calculation_ids
            .map((id) => String(id))
            .filter((id) => allowedCalculationIds.has(id))
        : [];

      return {
        text: text.slice(0, 3000),
        record_ids: [...new Set(recordIds)],
        calculation_ids: [...new Set(calculationIds)],
      };
    })
    .filter(Boolean);
}

async function generatePlannerProposals({ dataset, profile, aiOptions }) {
  const fallback = defaultPlannerProposals(profile);

  try {
    const aiResponse = await callModelJson({
      systemPrompt:
        "You are a sales analytics planner. Return valid JSON only. Do not invent numeric calculations. Only propose analysis ideas that can be computed deterministically.",
      userPrompt: `Return JSON with key proposals: [{analysis_type,title,reasoning,required_fields}].\nAllowed analysis_type: ${Object.keys(
        ANALYSIS_CATALOG
      ).join(", ")}\nProfile JSON: ${JSON.stringify(profile)}\nDataset summary JSON: ${JSON.stringify({
        total_rows: dataset?.total_rows,
        valid_rows: dataset?.valid_rows,
        invalid_rows: dataset?.invalid_rows,
      })}`,
      aiOptions,
    });

    const proposals = Array.isArray(aiResponse?.proposals) ? aiResponse.proposals : [];
    const uniqueByType = new Map();

    for (const proposal of proposals) {
      const sanitizedProposal = sanitizeProposal(proposal);
      if (!sanitizedProposal) {
        continue;
      }

      if (!uniqueByType.has(sanitizedProposal.analysis_type)) {
        uniqueByType.set(sanitizedProposal.analysis_type, sanitizedProposal);
      }

      if (uniqueByType.size >= 3) {
        break;
      }
    }

    const sanitized = [...uniqueByType.values()];

    return sanitized.length ? sanitized : fallback;
  } catch (error) {
    console.error(`Planner agent fallback [provider=${resolveProvider(aiOptions)}]:`, error.message);
    return fallback;
  }
}

async function generateInterpretation({ analysisType, result, aiOptions }) {
  const fallback = buildInterpretation(analysisType, result);

  try {
    const evidenceRows = Array.isArray(result?.evidence) ? result.evidence.slice(0, 20) : [];
    const { recordIds, calculationIds } = extractEvidenceIds(result);

    const aiResponse = await callModelJson({
      systemPrompt:
        "You are a sales analytics insight assistant. Return JSON only. Never invent numbers. Use only provided evidence ids.",
      userPrompt: `Return JSON with keys observations, correlations, hypotheses. Each item must be {text,record_ids,calculation_ids}.\nAnalysis type: ${analysisType}\nResult summary: ${JSON.stringify(
        result?.chart || {}
      )}\nEvidence rows: ${JSON.stringify(evidenceRows)}\nAllowed calculation_ids: ${JSON.stringify(
        [...calculationIds]
      )}\nAllowed record_ids: ${JSON.stringify([...recordIds])}`,
      aiOptions,
    });

    const observations = sanitizeInsightItems(
      aiResponse?.observations,
      recordIds,
      calculationIds
    );
    const correlations = sanitizeInsightItems(
      aiResponse?.correlations,
      recordIds,
      calculationIds
    );
    const hypotheses = sanitizeInsightItems(
      aiResponse?.hypotheses,
      recordIds,
      calculationIds
    );

    if (!observations.length && !correlations.length && !hypotheses.length) {
      return fallback;
    }

    return {
      observations: observations.length ? observations : fallback.observations,
      correlations: correlations.length ? correlations : fallback.correlations,
      hypotheses: hypotheses.length ? hypotheses : fallback.hypotheses,
    };
  } catch (error) {
    console.error(`Insight agent fallback [provider=${resolveProvider(aiOptions)}]:`, error.message);
    return fallback;
  }
}

function defaultCopilotAnswer({ question, sessionSummary }) {
  const focus = sessionSummary?.metric || sessionSummary?.calculation_type || "current analysis";
  return {
    answer:
      `Direct answer for \"${question}\": review the ${focus} output first, then validate interpretation items against evidence rows before finalizing.` +
      " The recommendation is to confirm owner and action plan fields so the decision is audit-ready.",
    key_points: [
      "Validate claim-to-evidence alignment before accepting conclusions.",
      "Check stale status and rerun if underlying data changed.",
      "Finalize only after confidence and action ownership are explicit.",
    ],
    risk_flags: [
      "Interpretation can drift if evidence coverage is thin.",
    ],
  };
}

function defaultFinalizeSuggestion({ sessionSummary, draftDecision }) {
  const stale = String(sessionSummary?.stale_status || "").toLowerCase() === "stale";
  const hasEvidence = Number(sessionSummary?.evidence_rows || 0) > 0;
  const hasInterpretation = Number(sessionSummary?.interpretation_counts?.observations || 0)
    + Number(sessionSummary?.interpretation_counts?.correlations || 0)
    + Number(sessionSummary?.interpretation_counts?.hypotheses || 0) > 0;

  const verdict = stale || !hasEvidence ? "edited" : "accepted";
  const confidence = stale ? 55 : hasInterpretation ? 78 : 65;
  const owner = draftDecision?.decision_owner || sessionSummary?.decision?.owner || "";
  const action = stale
    ? "Rerun session against latest dataset and confirm deltas before final acceptance."
    : "Proceed with owner-aligned follow-up and monitor metric trend in next review cycle.";
  const notes = stale
    ? "AI suggestion: session marked stale; final acceptance should wait for rerun validation."
    : "AI suggestion: evidence and interpretation look sufficient for a governed decision.";

  return {
    user_verdict: verdict,
    decision_confidence: confidence,
    decision_owner: owner,
    decision_action: action,
    final_user_notes: notes,
    rationale: [
      "Suggestion is based on session stale status, evidence volume, and interpretation coverage.",
      "User remains the final decision authority; review all fields before saving.",
    ],
    risk_flags: stale
      ? ["Session is stale; outcome may not reflect latest source data."]
      : [],
  };
}

async function generateSessionCopilotReply({ question, sessionSummary, aiOptions }) {
  const safeQuestion = String(question || "").trim().slice(0, 1200);
  if (!safeQuestion) {
    return defaultCopilotAnswer({ question: "", sessionSummary });
  }

  const fallback = defaultCopilotAnswer({ question: safeQuestion, sessionSummary });

  try {
    const aiResponse = await callModelJson({
      systemPrompt:
        "You are an analytics copilot embedded in a governed decision workflow. Return JSON only with keys: answer, key_points, risk_flags. Never invent numbers. Use provided session summary only.",
      userPrompt: `Question: ${safeQuestion}\nSession summary JSON: ${JSON.stringify(sessionSummary)}`,
      aiOptions,
    });

    const answer = String(aiResponse?.answer || "").trim();
    const keyPoints = Array.isArray(aiResponse?.key_points)
      ? aiResponse.key_points.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
      : [];
    const riskFlags = Array.isArray(aiResponse?.risk_flags)
      ? aiResponse.risk_flags.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
      : [];

    if (!answer) {
      return fallback;
    }

    return {
      answer: answer.slice(0, 6000),
      key_points: keyPoints.length ? keyPoints : fallback.key_points,
      risk_flags: riskFlags,
    };
  } catch (error) {
    console.error(`Copilot fallback [provider=${resolveProvider(aiOptions)}]:`, error.message);
    return fallback;
  }
}

async function generateFinalizeSuggestion({ sessionSummary, draftDecision, aiOptions, assistMode }) {
  const fallback = defaultFinalizeSuggestion({ sessionSummary, draftDecision });
  const mode = String(assistMode || "full").trim().toLowerCase();
  const lockVerdict = mode === "non_verdict";

  try {
    const aiResponse = await callModelJson({
      systemPrompt:
        lockVerdict
          ? "You are an analytics finalization assistant in a governed workflow. Return JSON only with keys: decision_confidence, decision_action, rationale, risk_flags. Do not return or change user_verdict. Never invent numeric calculations."
          : "You are an analytics finalization assistant in a governed workflow. Return JSON only with keys: user_verdict, decision_confidence, decision_owner, decision_action, final_user_notes, rationale, risk_flags. Never invent numeric calculations.",
      userPrompt: `Assist mode: ${mode}\nSession summary JSON: ${JSON.stringify(sessionSummary)}\nDraft decision JSON: ${JSON.stringify(draftDecision || {})}`,
      aiOptions,
    });

    const verdictRaw = String(aiResponse?.user_verdict || "").trim().toLowerCase();
    const allowedVerdicts = new Set(["pending", "accepted", "edited", "rejected"]);
    const userVerdict = lockVerdict
      ? String(draftDecision?.user_verdict || sessionSummary?.user_verdict || "pending").toLowerCase()
      : (allowedVerdicts.has(verdictRaw) ? verdictRaw : fallback.user_verdict);

    const parsedConfidence = Number(aiResponse?.decision_confidence);
    const decisionConfidence = Number.isFinite(parsedConfidence)
      ? Math.max(0, Math.min(100, parsedConfidence))
      : fallback.decision_confidence;

    const decisionOwner = lockVerdict
      ? String(draftDecision?.decision_owner || sessionSummary?.decision?.owner || "").trim().slice(0, 200)
      : String(aiResponse?.decision_owner || fallback.decision_owner || "").trim().slice(0, 200);
    const decisionAction = String(aiResponse?.decision_action || fallback.decision_action || "")
      .trim()
      .slice(0, 3000);
    const finalUserNotes = lockVerdict
      ? String(draftDecision?.final_user_notes || "").trim().slice(0, 5000)
      : String(aiResponse?.final_user_notes || fallback.final_user_notes || "").trim().slice(0, 5000);

    const rationale = Array.isArray(aiResponse?.rationale)
      ? aiResponse.rationale.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
      : [];

    const riskFlags = Array.isArray(aiResponse?.risk_flags)
      ? aiResponse.risk_flags.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
      : [];

    return {
      user_verdict: userVerdict,
      decision_confidence: decisionConfidence,
      decision_owner: decisionOwner,
      decision_action: decisionAction,
      final_user_notes: finalUserNotes,
      rationale: rationale.length ? rationale : fallback.rationale,
      risk_flags: riskFlags,
    };
  } catch (error) {
    console.error(`Finalize assist fallback [provider=${resolveProvider(aiOptions)}]:`, error.message);
    return fallback;
  }
}

module.exports = {
  generatePlannerProposals,
  generateInterpretation,
  generateSessionCopilotReply,
  generateFinalizeSuggestion,
  getAiRuntimeInfo,
};
