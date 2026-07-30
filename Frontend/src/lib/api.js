//const DEFAULT_BASE_URL = "http://localhost:5000/aggroso/api/v1";
const DEFAULT_BASE_URL = " https://sales-pipeline-analysis.onrender.com/aggroso/api/v1";

async function request(path, { method = "GET", token, body, baseUrl = DEFAULT_BASE_URL } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error || `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload?.data;
}

export async function getMe({ token, baseUrl }) {
  return request("/auth/me", { token, baseUrl });
}

export async function login({ baseUrl, body }) {
  return request("/auth/login", { method: "POST", baseUrl, body });
}

export async function register({ baseUrl, body }) {
  return request("/auth/register", { method: "POST", baseUrl, body });
}

export async function ingestDataset({ token, baseUrl, body }) {
  return request("/datasets/ingest", { method: "POST", token, baseUrl, body });
}

export async function reuploadDataset({ token, baseUrl, datasetId, body }) {
  return request(`/datasets/${datasetId}/reupload`, { method: "POST", token, baseUrl, body });
}

export async function getDatasetProfile({ token, baseUrl, datasetId }) {
  return request(`/datasets/${datasetId}/profile`, { token, baseUrl });
}

export async function getDatasetIssues({ token, baseUrl, datasetId, limit = 100 }) {
  return request(`/datasets/${datasetId}/issues?limit=${limit}`, { token, baseUrl });
}

export async function createProposals({ token, baseUrl, datasetId, aiOptions }) {
  return request("/analysis/proposals", {
    method: "POST",
    token,
    baseUrl,
    body: {
      dataset_id: datasetId,
      ai_options: aiOptions,
    },
  });
}

export async function listProposals({ token, baseUrl, datasetId }) {
  return request(`/analysis/proposals/${datasetId}`, { token, baseUrl });
}

export async function approveProposal({ token, baseUrl, proposalId }) {
  return request(`/analysis/proposals/${proposalId}/approve`, {
    method: "POST",
    token,
    baseUrl,
  });
}

export async function rejectProposal({ token, baseUrl, proposalId, reason }) {
  return request(`/analysis/proposals/${proposalId}/reject`, {
    method: "POST",
    token,
    baseUrl,
    body: { reason },
  });
}

export async function runAnalysis({ token, baseUrl, body }) {
  return request("/analysis/run", {
    method: "POST",
    token,
    baseUrl,
    body,
  });
}

export async function saveSession({ token, baseUrl, sessionId }) {
  return request(`/analysis/sessions/${sessionId}/save`, {
    method: "POST",
    token,
    baseUrl,
  });
}

export async function updateSessionInterpretation({ token, baseUrl, sessionId, body }) {
  return request(`/analysis/sessions/${sessionId}/interpretation`, {
    method: "PATCH",
    token,
    baseUrl,
    body,
  });
}

export async function rerunSession({ token, baseUrl, sessionId, body }) {
  return request(`/analysis/sessions/${sessionId}/rerun`, {
    method: "POST",
    token,
    baseUrl,
    body,
  });
}

export async function listSessions({
  token,
  baseUrl,
  status = "all",
  datasetId,
  limit = 10,
  page = 1,
  query,
}) {
  const params = new URLSearchParams();
  if (status) {
    params.set("status", status);
  }
  if (datasetId) {
    params.set("dataset_id", datasetId);
  }
  if (limit) {
    params.set("limit", String(limit));
  }
  if (page) {
    params.set("page", String(page));
  }
  if (query) {
    params.set("q", query);
  }

  return request(`/analysis/sessions?${params.toString()}`, { token, baseUrl });
}

export async function getSession({ token, baseUrl, sessionId }) {
  return request(`/analysis/sessions/${sessionId}`, { token, baseUrl });
}

export async function sessionCopilot({ token, baseUrl, sessionId, body }) {
  return request(`/analysis/sessions/${sessionId}/copilot`, {
    method: "POST",
    token,
    baseUrl,
    body,
  });
}

export async function sessionFinalizeAssist({ token, baseUrl, sessionId, body }) {
  return request(`/analysis/sessions/${sessionId}/finalize-assist`, {
    method: "POST",
    token,
    baseUrl,
    body,
  });
}

export { DEFAULT_BASE_URL };
